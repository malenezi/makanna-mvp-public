import { Inject } from '@nestjs/common';
import { type RequestContext, primaryRole } from '../../../common/auth/request-context';
import { conflict, notFound, validationFailed } from '../../../common/errors';
import { addToOutbox } from '../../../common/outbox/outbox';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter, InvalidAuditEventError } from '../../audit';
import { EstablishmentService } from '../../establishments';
import { ReferenceService } from '../../reference-data';
import {
  CONFIRMATION_SENSITIVE,
  EDITABLE_VACANCY_STATUSES,
  VACANCY_STATUSES,
  type VacancyAction,
  type VacancyFields,
  type VacancySettings,
  type VacancySkillInput,
  type VacancyStatus,
  deriveLevel,
  findVacancyTransition,
  missingForPublication,
  readinessGaps,
  validateSkills,
  validateVacancyPatch,
} from '../domain/vacancy';
import {
  type Scope,
  type VacancyRecord,
  VacancyRepository,
} from '../infrastructure/vacancy.repository';
import { extractedEvidence } from '../domain/vacancy-suggestions';
import { VacancyExtractionService } from './vacancy-extraction.service';

export const VACANCY_SETTINGS = Symbol('VACANCY_SETTINGS');

const VERB: Record<VacancyAction, string> = {
  publish: 'published',
  pause: 'paused',
  resume: 'resumed',
  close: 'closed',
};

/**
 * M04 commands and queries (T-04-10, T-04-11). Tenant isolation comes from row-level security; the HR
 * officer's scope (OD-15) narrows it further; the transition table and the database trigger decide what
 * may happen next. Every change is audited; lifecycle changes and readiness are announced on the outbox.
 */
export class VacancyService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(VacancyRepository) private readonly repo: VacancyRepository,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
    @Inject(EstablishmentService) private readonly establishments: EstablishmentService,
    @Inject(VACANCY_SETTINGS) private readonly settings: VacancySettings,
    @Inject(VacancyExtractionService) private readonly extraction: VacancyExtractionService,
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

  /** HR officers see assigned vacancies only unless the establishment scope is `all` (doc 19 §10). */
  private scope(ctx: RequestContext): Scope {
    const hrOnly =
      ctx.roles.includes('employer_hr') &&
      !ctx.roles.includes('employer_delegate') &&
      !ctx.roles.includes('platform_admin');
    return hrOnly && this.settings.hrScope === 'assigned' && ctx.userId
      ? { userId: ctx.userId }
      : null;
  }

  private async load(tx: Tx, ctx: RequestContext, id: string, forUpdate = false) {
    const v = await this.repo.find(tx, id, this.scope(ctx), forUpdate);
    if (!v) throw notFound();
    return v;
  }

  private writeAudit(
    tx: Tx,
    ctx: RequestContext,
    v: VacancyRecord,
    action: string,
    payload: Record<string, unknown>,
  ) {
    return this.audit.write(tx, {
      actor: this.actor(ctx),
      action,
      entity: { type: 'vacancy', id: v.id },
      establishmentId: v.establishmentId,
      payload,
    });
  }

  settingsView() {
    const { hrScope: _hidden, ...rest } = this.settings;
    void _hidden;
    return rest;
  }

  async create(ctx: RequestContext, body: Record<string, unknown>) {
    if (!ctx.establishmentId || !ctx.userId) throw notFound();
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw validationFailed('Body must be an object');
    const problems = validateVacancyPatch(body, this.settings);
    if (!('title' in body)) problems.push('title is required');
    if (problems.length) throw validationFailed(problems.join('; '));
    // An HR officer's own vacancy is assigned to them; the delegate sees every vacancy anyway.
    const assignedTo = ctx.roles.includes('employer_hr') ? ctx.userId : null;
    return this.run(ctx, async (tx) => {
      const v = await this.repo.create(
        tx,
        ctx.establishmentId!,
        ctx.userId!,
        assignedTo,
        body as Partial<VacancyFields>,
      );
      await this.repo.addHistory(tx, v, null, 'draft', null, this.actor(ctx));
      await this.writeAudit(tx, ctx, v, 'vacancy.created', { status: 'draft' });
      return this.file(tx, v);
    });
  }

  async list(ctx: RequestContext, status?: string) {
    if (status !== undefined && !(VACANCY_STATUSES as readonly string[]).includes(status))
      throw validationFailed('status is not a known vacancy status');
    return this.run(ctx, async (tx) => {
      const rows = await this.repo.list(tx, this.scope(ctx), status as VacancyStatus | undefined);
      const occupations = await this.reference.byCodes(tx, 'occupations', [
        ...new Set(rows.map((r) => r.occupationCode).filter((c): c is string => !!c)),
      ]);
      const name = new Map(occupations.map((o) => [o.code, o]));
      return {
        items: rows.map((r) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          occupation: r.occupationCode
            ? (name.get(r.occupationCode) ?? { code: r.occupationCode })
            : null,
          confirmed: r.confirmedAt !== null,
          readyForMatching: r.status === 'published' && r.confirmedAt !== null,
          updatedAt: r.updatedAt,
        })),
      };
    });
  }

  /** Titles for M06 read views; runs in the caller's transaction and context (RLS applies). */
  async titles(tx: Tx, ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await tx<{ id: string; title: string }[]>`
      SELECT id, title FROM core.vacancies WHERE id = ANY(${ids})`;
    return new Map(rows.map((r) => [r.id, r.title]));
  }

  async get(ctx: RequestContext, id: string) {
    return this.run(ctx, async (tx) => this.file(tx, await this.load(tx, ctx, id)));
  }

  /** EM-05 fields (autosave). Changing the title or description withdraws the confirmation (C3.5). */
  async update(ctx: RequestContext, id: string, patch: Record<string, unknown>) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch))
      throw validationFailed('Body must be an object');
    const problems = validateVacancyPatch(patch, this.settings);
    if (Object.keys(patch).length === 0) problems.push('nothing to change');
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx) => {
      const v = await this.load(tx, ctx, id, true);
      if (!EDITABLE_VACANCY_STATUSES.includes(v.status))
        throw conflict('A closed vacancy cannot change');
      const merged = { ...v, ...patch } as VacancyFields;
      if (
        merged.experienceMin !== null &&
        merged.experienceMax !== null &&
        merged.experienceMin > merged.experienceMax
      )
        throw validationFailed('experienceMin must not exceed experienceMax');
      const sensitive = CONFIRMATION_SENSITIVE.some(
        (k) => k in patch && String(patch[k]).trim() !== String(v[k]).trim(),
      );
      const clear = sensitive && v.confirmedAt !== null;
      const updated = await this.repo.update(tx, id, patch as Partial<VacancyFields>, clear);
      await this.writeAudit(tx, ctx, v, 'vacancy.updated', {
        fields: Object.keys(patch).sort(),
        confirmationCleared: clear,
      });
      if (clear) await this.reconfirmationRequired(tx, updated);
      return this.file(tx, updated);
    });
  }

  /** EM-06: the employer chooses the occupation; the job family follows from it (C3.6). */
  async setClassification(ctx: RequestContext, id: string, body: { occupationCode?: unknown }) {
    const code = body?.occupationCode;
    if (typeof code !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(code))
      throw validationFailed('occupationCode is required');
    return this.run(ctx, async (tx) => {
      const v = await this.load(tx, ctx, id, true);
      if (!EDITABLE_VACANCY_STATUSES.includes(v.status))
        throw conflict('A closed vacancy cannot change');
      const occupation = await this.reference.occupation(tx, code);
      if (!occupation)
        throw validationFailed('occupationCode is not in the published reference data');
      const version = await this.reference.currentVersion(tx);
      await this.repo.setClassification(tx, v, code, occupation.familyCode!, version!.code);
      if (v.confirmedAt) await this.repo.clearConfirmation(tx, id);
      await this.writeAudit(tx, ctx, v, 'vacancy.classified', {
        occupationCode: code,
        jobFamilyCode: occupation.familyCode,
        taxonomyVersion: version!.code,
        confirmationCleared: v.confirmedAt !== null,
      });
      const after = (await this.repo.find(tx, id, null))!;
      if (v.confirmedAt) await this.reconfirmationRequired(tx, after);
      return this.file(tx, after);
    });
  }

  /** EM-06 skills table: replaces the list; only skills from the published reference data. */
  async setSkills(ctx: RequestContext, id: string, body: { skills?: unknown }) {
    const problems = validateSkills(body?.skills);
    if (problems.length) throw validationFailed(problems.join('; '));
    const skills = body.skills as VacancySkillInput[];
    return this.run(ctx, async (tx) => {
      const v = await this.load(tx, ctx, id, true);
      if (!EDITABLE_VACANCY_STATUSES.includes(v.status))
        throw conflict('A closed vacancy cannot change');
      const known = await this.reference.byCodes(
        tx,
        'skills',
        skills.map((s) => s.code),
      );
      const knownCodes = new Set(known.map((k) => k.code));
      const unknown = skills.filter((s) => !knownCodes.has(s.code)).map((s) => s.code);
      if (unknown.length)
        throw validationFailed(`Not in the published reference data: ${unknown.join(', ')}`);
      // C3.5 provenance: a skill saved as `extracted` must come from the current suggestions, and its
      // evidence is the suggestion's masked context, never text sent by the client.
      const current = skills.some((s) => s.source === 'extracted')
        ? await this.extraction.currentSuggestions(tx, v)
        : null;
      const notExtracted: string[] = [];
      for (const s of skills) {
        if (s.source !== 'extracted') continue;
        const evidence = extractedEvidence(current, s.code);
        if (evidence === null) notExtracted.push(s.code);
        else s.evidence = evidence;
      }
      if (notExtracted.length)
        throw validationFailed(
          `Not among the current extraction suggestions (save them as added): ${notExtracted.join(', ')}`,
        );
      await this.repo.replaceSkills(tx, v, skills);
      if (v.confirmedAt) await this.repo.clearConfirmation(tx, id);
      await this.writeAudit(tx, ctx, v, 'vacancy.skills_changed', {
        required: skills.filter((s) => s.importance === 'required').map((s) => s.code),
        preferred: skills.filter((s) => s.importance === 'preferred').map((s) => s.code),
        extracted: skills.filter((s) => s.source === 'extracted').map((s) => s.code),
        confirmationCleared: v.confirmedAt !== null,
      });
      const after = (await this.repo.find(tx, id, null))!;
      if (v.confirmedAt) await this.reconfirmationRequired(tx, after);
      return this.file(tx, after);
    });
  }

  /** T-05-06: asks the AI service for skill and occupation suggestions from the title and description. */
  async requestExtraction(ctx: RequestContext, id: string) {
    const v = await this.run(ctx, (tx) => this.load(tx, ctx, id));
    if (!EDITABLE_VACANCY_STATUSES.includes(v.status))
      throw conflict('A closed vacancy cannot change');
    return this.extraction.request(v.id, this.actor(ctx) as { id: string; role: string });
  }

  /** T-05-06: the suggestions for the employer to review (C3.5, C3.6), with reference names. */
  async getExtraction(ctx: RequestContext, id: string) {
    return this.run(ctx, async (tx) => {
      const v = await this.load(tx, ctx, id);
      const view = await this.extraction.view(tx, v);
      if (!('suggestions' in view) || !view.suggestions) return view;
      const s = view.suggestions;
      const [skillNames, occNames, current] = await Promise.all([
        this.reference.byCodes(
          tx,
          'skills',
          s.skills.map((x) => x.skill),
        ),
        this.reference.byCodes(
          tx,
          'occupations',
          s.occupations.map((x) => x.occupation),
        ),
        this.repo.skills(tx, v.id),
      ]);
      const sk = new Map(skillNames.map((x) => [x.code, x]));
      const oc = new Map(occNames.map((x) => [x.code, x]));
      const saved = new Map(current.map((x) => [x.code, x]));
      return {
        ...view,
        suggestions: {
          ...s,
          skills: s.skills.map((x) => ({
            ...x,
            nameAr: sk.get(x.skill)?.nameAr ?? null,
            nameEn: sk.get(x.skill)?.nameEn ?? null,
            saved: saved.has(x.skill)
              ? { importance: saved.get(x.skill)!.importance, source: saved.get(x.skill)!.source }
              : null,
          })),
          occupations: s.occupations.map((o) => ({
            ...o,
            nameAr: oc.get(o.occupation)?.nameAr ?? null,
            nameEn: oc.get(o.occupation)?.nameEn ?? null,
          })),
        },
      };
    });
  }

  /** «تأكيد التصنيف والمهارات» (C3.5, C3.6): needs an occupation and at least one required skill. */
  async confirm(ctx: RequestContext, id: string) {
    return this.run(ctx, async (tx) => {
      const v = await this.load(tx, ctx, id, true);
      if (!EDITABLE_VACANCY_STATUSES.includes(v.status))
        throw conflict('A closed vacancy cannot change');
      if (v.confirmedAt) throw conflict('Already confirmed');
      const c = await this.repo.classification(tx, id);
      const skills = await this.repo.skills(tx, id);
      const missing: string[] = [];
      if (!c?.occupationCode) missing.push('occupation');
      if (!skills.some((s) => s.importance === 'required')) missing.push('required skill');
      if (missing.length)
        throw validationFailed(`Missing before confirmation: ${missing.join(', ')}`);
      const updated = await this.repo.confirm(tx, id, ctx.userId);
      await this.writeAudit(tx, ctx, v, 'vacancy.confirmed', {
        occupationCode: c!.occupationCode,
        skills: skills.length,
        taxonomyVersion: c!.taxonomyVersion,
      });
      if (updated.status === 'published') await this.readyForMatching(tx, updated);
      return this.file(tx, updated);
    });
  }

  async transition(
    ctx: RequestContext,
    id: string,
    action: VacancyAction,
    body: { reason?: unknown } | undefined,
  ) {
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    return this.run(ctx, async (tx) => {
      const v = await this.load(tx, ctx, id, true);
      const t = findVacancyTransition(v.status, action);
      if (!t) throw conflict(`Cannot ${action} a vacancy that is ${v.status}`);
      if (t.reasonRequired && (reason.length < 3 || reason.length > 500))
        throw validationFailed('A reason of 3 to 500 characters is required');
      if (t.guarded) {
        // BR-06 / C3.2 and C3.5: the explicit reason, before the database guard would refuse it.
        const est = await this.establishments.statusIn(tx, v.establishmentId);
        if (est !== 'active') throw conflict('Cannot publish: the establishment is not active');
        const missing = missingForPublication(v, this.settings);
        if (missing.length)
          throw validationFailed(`Missing before publication: ${missing.join(', ')}`);
        if (!v.confirmedAt)
          throw conflict('Cannot publish: classification and skills are not confirmed');
      }
      const updated = await this.repo.setStatus(tx, id, t.to, t.reasonRequired ? reason : null);
      await this.repo.addHistory(
        tx,
        v,
        v.status,
        t.to,
        t.reasonRequired ? reason : null,
        this.actor(ctx),
      );
      try {
        await this.writeAudit(tx, ctx, v, `vacancy.${VERB[action]}`, {
          from: v.status,
          to: t.to,
          ...(t.reasonRequired ? { reason } : {}),
        });
      } catch (err) {
        if (err instanceof InvalidAuditEventError)
          throw validationFailed('The reason must not contain personal data');
        throw err;
      }
      await addToOutbox(tx, {
        topic: `vacancy.${VERB[action]}`,
        payload: { vacancyId: id, from: v.status, to: t.to },
        establishmentId: v.establishmentId,
      });
      if (t.to === 'published') await this.readyForMatching(tx, updated);
      return this.file(tx, updated);
    });
  }

  /** M06 starts (or restarts) matching from this event; it carries no vacancy text. */
  private async readyForMatching(tx: Tx, v: VacancyRecord) {
    const c = await this.repo.classification(tx, v.id);
    await addToOutbox(tx, {
      topic: 'vacancy.ready_for_matching',
      payload: { vacancyId: v.id, occupationCode: c?.occupationCode, version: v.version },
      establishmentId: v.establishmentId,
    });
  }

  private async reconfirmationRequired(tx: Tx, v: VacancyRecord) {
    if (v.status !== 'published' && v.status !== 'paused') return;
    await addToOutbox(tx, {
      topic: 'vacancy.reconfirmation_required',
      payload: { vacancyId: v.id },
      establishmentId: v.establishmentId,
    });
  }

  /** The vacancy file (EM-07 overview): fields, classification card, skills, readiness, timeline. */
  private async file(tx: Tx, v: VacancyRecord) {
    const [c, skills, history, est] = await Promise.all([
      this.repo.classification(tx, v.id),
      this.repo.skills(tx, v.id),
      this.repo.history(tx, v.id),
      this.establishments.statusIn(tx, v.establishmentId),
    ]);
    const occupation = c?.occupationCode
      ? await this.reference.occupation(tx, c.occupationCode)
      : null;
    // C3.6: the system's suggestion stays separate from the employer's choice.
    const suggested = c?.suggestedOccupationCode
      ? await this.reference.occupation(tx, c.suggestedOccupationCode)
      : null;
    const names = new Map(
      (
        await this.reference.byCodes(
          tx,
          'skills',
          skills.map((s) => s.code),
        )
      ).map((s) => [s.code, s]),
    );
    const fieldsMissing = missingForPublication(v, this.settings);
    const gaps = readinessGaps({
      establishmentActive: est === 'active',
      fieldsMissing,
      occupationCode: c?.occupationCode ?? null,
      requiredSkills: skills.filter((s) => s.importance === 'required').length,
      confirmed: v.confirmedAt !== null,
      status: v.status,
    });
    return {
      id: v.id,
      status: v.status,
      title: v.title,
      description: v.description,
      city: v.city,
      contractType: v.contractType,
      experienceMin: v.experienceMin,
      experienceMax: v.experienceMax,
      qualificationLevel: v.qualificationLevel,
      qualificationField: v.qualificationField,
      languages: v.languages,
      closeReason: v.closeReason,
      confirmedAt: v.confirmedAt,
      publishedAt: v.publishedAt,
      closedAt: v.closedAt,
      version: v.version,
      updatedAt: v.updatedAt,
      classification: {
        occupation: occupation
          ? { code: occupation.code, nameAr: occupation.nameAr, nameEn: occupation.nameEn }
          : c?.occupationCode
            ? { code: c.occupationCode, nameAr: null, nameEn: null }
            : null,
        jobFamily: occupation
          ? {
              code: occupation.familyCode,
              nameAr: occupation.familyNameAr,
              nameEn: occupation.familyNameEn,
            }
          : null,
        suggestedOccupation: suggested
          ? { code: suggested.code, nameAr: suggested.nameAr, nameEn: suggested.nameEn }
          : null,
        level: deriveLevel(v.experienceMin, this.settings),
        taxonomyVersion: c?.taxonomyVersion ?? null,
        // C3.7: guidance with source and date, never a filter or a score input (BR-07).
        localization: occupation?.localization ?? null,
      },
      skills: skills.map((s) => ({
        ...s,
        nameAr: names.get(s.code)?.nameAr ?? null,
        nameEn: names.get(s.code)?.nameEn ?? null,
      })),
      readiness: {
        readyForMatching: gaps.length === 0,
        establishmentStatus: est,
        fieldsMissing,
        gaps,
      },
      history,
    };
  }
}
