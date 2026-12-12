import { Inject } from '@nestjs/common';
import { type RequestContext, primaryRole } from '../../../common/auth/request-context';
import { conflict, notFound, validationFailed } from '../../../common/errors';
import { addToOutbox } from '../../../common/outbox/outbox';
import { SQL, type Queryable, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import {
  type ConsentAction,
  type ConsentDecision,
  type ConsentState,
  type PurposeTextInput,
  WITHDRAWAL_SLA_HOURS,
  allows,
  nextAction,
  validateDecisions,
  validatePurposeText,
} from '../domain/consent';

interface VersionRow {
  purpose_code: string;
  version: number;
  title_ar: string;
  title_en: string;
  allows_ar: string;
  allows_en: string;
  without_ar: string;
  without_en: string;
  body_ar: string;
  body_en: string;
  provisional: boolean;
  published_at: Date;
}

const text = (r: VersionRow) => ({
  version: r.version,
  provisional: r.provisional,
  publishedAt: r.published_at,
  title: { ar: r.title_ar, en: r.title_en },
  allows: { ar: r.allows_ar, en: r.allows_en },
  without: { ar: r.without_ar, en: r.without_en },
  body: { ar: r.body_ar, en: r.body_en },
});

/**
 * M09 consent (T-04-06). The person sees each purpose with its current text, grants or declines it, and
 * can withdraw at any time; every change is recorded with the version shown, audited and announced.
 * Other modules ask `isGranted` inside their own transaction before any processing (BR-05, C2.7).
 * What happens to open nominations after a withdrawal is OD-27 (open): this module records and announces
 * the withdrawal and nothing more.
 */
/** Called after a withdrawal has committed (for example CV erasure, T-04-08 follow-up). */
export type WithdrawalListener = (userId: string, purpose: string) => Promise<void>;

export class ConsentService {
  private readonly withdrawalListeners: WithdrawalListener[] = [];

  /**
   * Other modules register follow-up work for a withdrawal. Listeners run after the commit; a failing
   * listener never undoes the withdrawal (its own durable state and retry path must cover it).
   */
  onWithdrawn(listener: WithdrawalListener): void {
    this.withdrawalListeners.push(listener);
  }

  private async notifyWithdrawn(userId: string, purposes: string[]): Promise<void> {
    for (const purpose of purposes)
      for (const l of this.withdrawalListeners) {
        try {
          await l(userId, purpose);
        } catch {
          // The listener's durable state (for example `erasure_pending`) and its sweep retry cover this.
        }
      }
  }

  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
  ) {}

  private run<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(
      this.sql,
      { userId: ctx.userId, role: primaryRole(ctx), establishmentId: ctx.establishmentId },
      fn,
    );
  }

  private async current(
    tx: Queryable,
    userId: string,
  ): Promise<Map<string, ConsentState & { at: Date; effectiveBy: Date | null }>> {
    const rows = await tx<
      {
        purpose_code: string;
        version: number;
        action: ConsentAction;
        occurred_at: Date;
        effective_by: Date | null;
      }[]
    >`SELECT purpose_code, version, action, occurred_at, effective_by FROM core.consent_state
      WHERE user_id = ${userId}`;
    return new Map(
      rows.map((r) => [
        r.purpose_code,
        { action: r.action, version: r.version, at: r.occurred_at, effectiveBy: r.effective_by },
      ]),
    );
  }

  /** The consent guard (BR-05): true only while the user's latest record for the purpose is a grant. */
  async isGranted(tx: Queryable, userId: string, purpose: string): Promise<boolean> {
    const [r] = await tx<{ action: ConsentAction; version: number }[]>`
      SELECT action, version FROM core.consent_state WHERE user_id = ${userId} AND purpose_code = ${purpose}`;
    return allows(r ?? null);
  }

  /** SK-01 / SK-12: every active purpose with its current text and the person's state. */
  async mine(ctx: RequestContext) {
    if (!ctx.userId) throw notFound();
    return this.run(ctx, async (tx) => {
      const versions = await tx<(VersionRow & { sort: number })[]>`
        SELECT v.*, p.sort FROM core.consent_purposes p
        JOIN core.consent_purpose_versions v ON v.purpose_code = p.code AND v.status = 'published'
        WHERE p.active ORDER BY p.sort`;
      const state = await this.current(tx, ctx.userId!);
      return {
        purposes: versions.map((v) => {
          const s = state.get(v.purpose_code);
          return {
            purpose: v.purpose_code,
            current: text(v),
            state: s?.action ?? 'none',
            stateVersion: s?.version ?? null,
            stateAt: s?.at ?? null,
            withdrawalEffectiveBy: s?.action === 'withdrawn' ? s.effectiveBy : null,
            // A grant on an older text stays valid (AD-08); the person can read and re-grant the new one.
            newerTextAvailable: s?.action === 'granted' && s.version < v.version,
          };
        }),
        firstRunComplete: versions.every((v) => state.has(v.purpose_code)),
      };
    });
  }

  /** Records the person's decisions. The version must be the current text, so what was shown is what is stored. */
  async decide(ctx: RequestContext, body: { decisions?: unknown }) {
    if (!ctx.userId) throw notFound();
    const problems = validateDecisions(body?.decisions);
    if (problems.length) throw validationFailed(problems.join('; '));
    const decisions = body.decisions as ConsentDecision[];
    const withdrawn: string[] = [];
    await this.run(ctx, async (tx) => {
      const currentVersions = new Map(
        (
          await tx<{ purpose_code: string; version: number }[]>`
            SELECT v.purpose_code, v.version FROM core.consent_purpose_versions v
            JOIN core.consent_purposes p ON p.code = v.purpose_code AND p.active
            WHERE v.status = 'published'`
        ).map((r) => [r.purpose_code, r.version]),
      );
      for (const d of decisions) {
        const v = currentVersions.get(d.purpose);
        if (v === undefined) throw validationFailed(`Unknown purpose ${d.purpose}`);
        if (v !== d.version)
          throw conflict(`The text of ${d.purpose} changed; reload and review it`);
      }
      // Serialize concurrent decisions for one person so the trail stays a clean sequence.
      await tx`SELECT pg_advisory_xact_lock(hashtext(${`consent:${ctx.userId}`}))`;
      const state = await this.current(tx, ctx.userId!);
      for (const d of decisions) {
        const action = nextAction(state.get(d.purpose) ?? null, d);
        if (action) await this.record(tx, ctx, d.purpose, d.version, action);
        if (action === 'withdrawn') withdrawn.push(d.purpose);
      }
    });
    await this.notifyWithdrawn(ctx.userId, withdrawn);
    return this.mine(ctx);
  }

  /** SK-12 withdraw: always the person's own consent, effective within 24 hours (C7.2). */
  async withdraw(ctx: RequestContext, purpose: string) {
    if (!ctx.userId) throw notFound();
    await this.run(ctx, async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(hashtext(${`consent:${ctx.userId}`}))`;
      const s = (await this.current(tx, ctx.userId!)).get(purpose);
      if (!s) throw notFound();
      if (s.action !== 'granted') throw conflict('Nothing to withdraw');
      await this.record(tx, ctx, purpose, s.version, 'withdrawn');
    });
    await this.notifyWithdrawn(ctx.userId, [purpose]);
    return this.mine(ctx);
  }

  /** The dated trail the person can read (J-SK-4 traceability). */
  async history(ctx: RequestContext) {
    if (!ctx.userId) throw notFound();
    return this.run(ctx, async (tx) => {
      const rows = await tx<
        {
          purpose_code: string;
          version: number;
          action: ConsentAction;
          occurred_at: Date;
          effective_by: Date | null;
        }[]
      >`SELECT purpose_code, version, action, occurred_at, effective_by FROM core.consent_records
        WHERE user_id = ${ctx.userId} ORDER BY id DESC LIMIT 200`;
      return {
        items: rows.map((r) => ({
          purpose: r.purpose_code,
          version: r.version,
          action: r.action,
          occurredAt: r.occurred_at,
          effectiveBy: r.effective_by,
        })),
      };
    });
  }

  private async record(
    tx: Tx,
    ctx: RequestContext,
    purpose: string,
    version: number,
    action: ConsentAction,
  ) {
    const [r] = await tx<{ id: string; effective_by: Date | null }[]>`
      INSERT INTO core.consent_records (user_id, purpose_code, version, action, effective_by)
      VALUES (${ctx.userId}, ${purpose}, ${version}, ${action},
        ${action === 'withdrawn' ? tx`now() + make_interval(hours => ${WITHDRAWAL_SLA_HOURS})` : null})
      RETURNING id, effective_by`;
    await this.audit.write(tx, {
      actor: { id: ctx.userId, role: primaryRole(ctx) },
      action: `consent.${action}`,
      entity: { type: 'consent_record', id: String(r!.id) },
      payload: { purpose, version },
    });
    if (action !== 'declined')
      await addToOutbox(tx, {
        topic: `consent.${action}`,
        payload: {
          userId: ctx.userId,
          purpose,
          version,
          ...(r!.effective_by ? { effectiveBy: r!.effective_by.toISOString() } : {}),
        },
      });
  }

  // ---- AD-08: purposes and texts (administrator) ----

  async purposes(ctx: RequestContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx<(VersionRow & { status: string; reason: string; active: boolean })[]>`
        SELECT v.*, p.active FROM core.consent_purposes p
        JOIN core.consent_purpose_versions v ON v.purpose_code = p.code
        ORDER BY p.sort, v.version DESC`;
      const by = new Map<string, { purpose: string; active: boolean; versions: unknown[] }>();
      for (const r of rows) {
        if (!by.has(r.purpose_code))
          by.set(r.purpose_code, { purpose: r.purpose_code, active: r.active, versions: [] });
        by.get(r.purpose_code)!.versions.push({ ...text(r), status: r.status, reason: r.reason });
      }
      return { items: [...by.values()] };
    });
  }

  /** Publishes a new text version; earlier grants keep the version they saw (AD-08). */
  async publishVersion(ctx: RequestContext, purpose: string, body: Partial<PurposeTextInput>) {
    const problems = validatePurposeText(body);
    if (problems.length) throw validationFailed(problems.join('; '));
    const t = body as PurposeTextInput;
    return this.run(ctx, async (tx) => {
      const [cur] = await tx<{ version: number }[]>`
        SELECT version FROM core.consent_purpose_versions
        WHERE purpose_code = ${purpose} AND status = 'published' FOR UPDATE`;
      if (!cur) throw notFound();
      await tx`UPDATE core.consent_purpose_versions SET status = 'retired'
        WHERE purpose_code = ${purpose} AND status = 'published'`;
      const version = cur.version + 1;
      await tx`INSERT INTO core.consent_purpose_versions
          (purpose_code, version, title_ar, title_en, allows_ar, allows_en, without_ar, without_en,
           body_ar, body_en, provisional, reason, published_by)
        VALUES (${purpose}, ${version}, ${t.titleAr.trim()}, ${t.titleEn.trim()}, ${t.allowsAr.trim()},
          ${t.allowsEn.trim()}, ${t.withoutAr.trim()}, ${t.withoutEn.trim()}, ${t.bodyAr.trim()},
          ${t.bodyEn.trim()}, ${t.provisional}, ${t.reason.trim()}, ${ctx.userId})`;
      await this.audit.write(tx, {
        actor: { id: ctx.userId, role: primaryRole(ctx) },
        action: 'consent_purpose.version_published',
        entity: { type: 'consent_purpose', id: purpose },
        payload: {
          purpose,
          version,
          previous: cur.version,
          provisional: t.provisional,
          reason: t.reason.trim(),
        },
      });
      return { purpose, version };
    });
  }
}
