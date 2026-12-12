import { Inject } from '@nestjs/common';
import { type RequestContext, primaryRole } from '../../../common/auth/request-context';
import { conflict, notFound, validationFailed } from '../../../common/errors';
import { addToOutbox } from '../../../common/outbox/outbox';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter, InvalidAuditEventError } from '../../audit';
import { ReferenceService } from '../../reference-data';
import {
  ESTABLISHMENT_STATUSES,
  EDITABLE_STATUSES,
  type Establishment,
  type EstablishmentAction,
  type EstablishmentStatus,
  type RegistrationData,
  findTransition,
  missingForSubmission,
  validateRegistrationPatch,
} from '../domain/establishment';
import { EstablishmentRepository } from '../infrastructure/establishment.repository';

export const ESTABLISHMENT_SETTINGS = Symbol('ESTABLISHMENT_SETTINGS');
export interface EstablishmentSettings {
  sizeBands: string[];
}

/** What the administrator sees in addition (AD-02): other establishments registered with the same CR. */
export interface EstablishmentAdminView extends Establishment {
  duplicateCrCount: number;
}

/**
 * M02 commands and queries (T-04-05). Row-level security scopes every query; the permission keys decide
 * who may call what; the transition table decides what may happen next. Every change is audited and
 * every status change is announced on the outbox (notifications follow in T-10-03).
 */
export class EstablishmentService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(EstablishmentRepository) private readonly repo: EstablishmentRepository,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
    @Inject(ESTABLISHMENT_SETTINGS) private readonly settings: EstablishmentSettings,
  ) {}

  private run<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(
      this.sql,
      { userId: ctx.userId, role: primaryRole(ctx), establishmentId: ctx.establishmentId },
      fn,
    );
  }

  private actor(ctx: RequestContext) {
    return { id: ctx.userId, role: primaryRole(ctx) };
  }

  private isAdmin(ctx: RequestContext) {
    return ctx.roles.includes('platform_admin');
  }

  private async view(tx: Tx, ctx: RequestContext, e: Establishment) {
    if (!this.isAdmin(ctx)) return e;
    const duplicateCrCount = await this.repo.duplicateCrCount(tx, e.id, e.crNumber);
    return { ...e, duplicateCrCount } satisfies EstablishmentAdminView;
  }

  /**
   * For other modules inside their own transaction (BR-06 publish guard in M04). Row-level security still
   * applies, so a caller only learns the status of an establishment it may see.
   */
  async statusIn(tx: Tx, establishmentId: string): Promise<EstablishmentStatus | null> {
    return (await this.repo.findById(tx, establishmentId))?.status ?? null;
  }

  settingsView(): { sizeBands: string[] } {
    return { sizeBands: [...this.settings.sizeBands] };
  }

  /** J-EM-1 step 1: the administrator creates the establishment, then invites its delegate. */
  async create(ctx: RequestContext, body: { nameAr?: unknown; nameEn?: unknown }) {
    const problems = validateRegistrationPatch(
      { nameAr: body?.nameAr, ...(body?.nameEn != null ? { nameEn: body.nameEn } : {}) },
      this.settings.sizeBands,
    );
    if (body?.nameAr === undefined) problems.push('nameAr is required');
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx) => {
      const e = await this.repo.create(
        tx,
        String(body.nameAr).trim(),
        typeof body.nameEn === 'string' ? body.nameEn.trim() : null,
        ctx.userId,
      );
      await this.audit.write(tx, {
        actor: this.actor(ctx),
        action: 'establishment.created',
        entity: { type: 'establishment', id: e.id },
        establishmentId: e.id,
        payload: { status: e.status },
      });
      return this.view(tx, ctx, e);
    });
  }

  async list(ctx: RequestContext, status?: string) {
    if (status !== undefined && !(ESTABLISHMENT_STATUSES as readonly string[]).includes(status))
      throw validationFailed('status is not a known establishment status');
    return this.run(ctx, async (tx) => {
      const items = await this.repo.list(tx, status as EstablishmentStatus | undefined);
      return { items: await Promise.all(items.map((e) => this.view(tx, ctx, e))) };
    });
  }

  async get(ctx: RequestContext, id: string) {
    return this.run(ctx, async (tx) => {
      const e = await this.repo.findById(tx, id);
      if (!e) throw notFound();
      return this.view(tx, ctx, e);
    });
  }

  /** EM-01 / EM-13: the delegate completes or edits registration data (format checks only). */
  async update(ctx: RequestContext, id: string, patch: Record<string, unknown>) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch))
      throw validationFailed('Body must be an object');
    // Arabic keyboards type Arabic-Indic digits; the CR number is stored in Latin digits (OD-20).
    if (typeof patch.crNumber === 'string')
      patch = {
        ...patch,
        crNumber: patch.crNumber
          .trim()
          .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
          .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)),
      };
    const problems = validateRegistrationPatch(patch, this.settings.sizeBands);
    if ('nameAr' in patch && patch.nameAr === null) problems.push('nameAr is required');
    if (Object.keys(patch).length === 0) problems.push('nothing to change');
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx) => {
      const e = await this.repo.findById(tx, id, true);
      if (!e) throw notFound();
      if (!EDITABLE_STATUSES.includes(e.status))
        throw conflict(`Registration data cannot change while ${e.status}`);
      const code = patch.economicActivityCode;
      if (
        typeof code === 'string' &&
        !(await this.reference.exists(tx, 'economic_activities', code))
      )
        throw validationFailed('economicActivityCode is not in the published reference data');
      const updated = await this.repo.update(tx, id, patch as Partial<RegistrationData>);
      // Field names only: contact details never enter the audit trail.
      await this.audit.write(tx, {
        actor: this.actor(ctx),
        action: 'establishment.updated',
        entity: { type: 'establishment', id },
        establishmentId: id,
        payload: { fields: Object.keys(patch).sort(), status: updated.status },
      });
      return this.view(tx, ctx, updated);
    });
  }

  /** Lifecycle step from the transition table; reasons are required for reject and suspend. */
  async transition(
    ctx: RequestContext,
    id: string,
    action: EstablishmentAction,
    body: { reason?: unknown } | undefined,
  ) {
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    return this.run(ctx, async (tx) => {
      const e = await this.repo.findById(tx, id, true);
      if (!e) throw notFound();
      const t = findTransition(e.status, action);
      if (!t) throw conflict(`Cannot ${action} an establishment that is ${e.status}`);
      if (t.by === 'admin' && !this.isAdmin(ctx)) throw notFound();
      if (t.reasonRequired && (reason.length < 3 || reason.length > 500))
        throw validationFailed('A reason of 3 to 500 characters is required');
      if (action === 'submit') {
        const missing = missingForSubmission(e);
        if (missing.length)
          throw validationFailed(`Missing before submission: ${missing.join(', ')}`);
      }
      const updated = await this.repo.setStatus(tx, id, t.to, t.reasonRequired ? reason : null);
      const verb = {
        submit: 'submitted',
        activate: 'activated',
        reject: 'rejected',
        suspend: 'suspended',
        reinstate: 'reinstated',
      }[action];
      try {
        await this.audit.write(tx, {
          actor: this.actor(ctx),
          action: `establishment.${verb}`,
          entity: { type: 'establishment', id },
          establishmentId: id,
          payload: { from: e.status, to: t.to, ...(t.reasonRequired ? { reason } : {}) },
        });
      } catch (err) {
        if (err instanceof InvalidAuditEventError)
          throw validationFailed('The reason must not contain personal data');
        throw err;
      }
      await addToOutbox(tx, {
        topic: `establishment.${verb}`,
        payload: { establishmentId: id, from: e.status, to: t.to },
        establishmentId: id,
      });
      return this.view(tx, ctx, updated);
    });
  }
}
