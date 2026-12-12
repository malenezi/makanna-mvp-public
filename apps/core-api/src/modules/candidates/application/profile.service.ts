import { Inject } from '@nestjs/common';
import { type RequestContext, primaryRole } from '../../../common/auth/request-context';
import type { FieldCipher } from '../../../common/crypto/field-cipher';
import { conflict, notFound, validationFailed } from '../../../common/errors';
import { addToOutbox } from '../../../common/outbox/outbox';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { ConsentService } from '../../privacy';
import { ReferenceService } from '../../reference-data';
import {
  type ExperienceInput,
  type ProfileSettings,
  type QualificationInput,
  profileGaps,
  validateExperience,
  validateProfilePatch,
  validateQualification,
  validateSkillCodes,
} from '../domain/profile';

export const PROFILE_SETTINGS = Symbol('PROFILE_SETTINGS');
export const FIELD_CIPHER = Symbol('FIELD_CIPHER');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const monthToDate = (m: string | null | undefined) => (m ? `${m}-01` : null);
const dateToMonth = (d: string | null) => (d ? d.slice(0, 7) : null);

/**
 * M03 seeker profile and skills (T-04-07, T-04-09). Everything is the caller's own: row-level security
 * keys every table by user. Name and email are sealed before they reach the database and never enter the
 * audit trail, the outbox or a log. Editing a profile needs no consent (manual entry is always open);
 * match eligibility needs confirmed skills and the `matching` consent.
 */
export class ProfileService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
    @Inject(ConsentService) private readonly consents: ConsentService,
    @Inject(PROFILE_SETTINGS) private readonly settings: ProfileSettings,
    @Inject(FIELD_CIPHER) private readonly cipher: FieldCipher,
  ) {}

  private run<T>(ctx: RequestContext, fn: (tx: Tx, userId: string) => Promise<T>): Promise<T> {
    if (!ctx.userId) throw notFound();
    return withContext(
      this.sql,
      { userId: ctx.userId, role: primaryRole(ctx), establishmentId: null },
      async (tx) => {
        await tx`INSERT INTO core.candidate_profiles (user_id) VALUES (${ctx.userId}) ON CONFLICT DO NOTHING`;
        return fn(tx, ctx.userId!);
      },
    );
  }

  private auditWrite(
    tx: Tx,
    ctx: RequestContext,
    action: string,
    payload: Record<string, unknown>,
  ) {
    return this.audit.write(tx, {
      actor: { id: ctx.userId, role: primaryRole(ctx) },
      action,
      entity: { type: 'candidate_profile', id: ctx.userId! },
      payload,
    });
  }

  private aad = (userId: string, column: string) => `person_identity:${column}:${userId}`;

  settingsView(): ProfileSettings {
    return {
      contractTypes: [...this.settings.contractTypes],
      qualificationLevels: [...this.settings.qualificationLevels],
      languageLevels: [...this.settings.languageLevels],
    };
  }

  async get(ctx: RequestContext) {
    return this.run(ctx, (tx, userId) => this.view(tx, userId));
  }

  /** SK-03 contact and preferences (autosave). */
  async update(ctx: RequestContext, patch: Record<string, unknown>) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch))
      throw validationFailed('Body must be an object');
    const problems = validateProfilePatch(patch, this.settings);
    if (Object.keys(patch).length === 0) problems.push('nothing to change');
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx, userId) => {
      if ('fullName' in patch || 'email' in patch) {
        const seal = (v: unknown, col: string) =>
          typeof v === 'string' && v.trim()
            ? this.cipher.seal(v.trim(), this.aad(userId, col))
            : null;
        await tx`INSERT INTO core.person_identity (user_id) VALUES (${userId}) ON CONFLICT DO NOTHING`;
        if ('fullName' in patch)
          await tx`UPDATE core.person_identity SET full_name_enc = ${seal(patch.fullName, 'full_name')},
            updated_at = now() WHERE user_id = ${userId}`;
        if ('email' in patch)
          await tx`UPDATE core.person_identity SET email_enc = ${seal(patch.email, 'email')},
            updated_at = now() WHERE user_id = ${userId}`;
      }
      const profile: Record<string, unknown> = {};
      if ('city' in patch) profile.city = typeof patch.city === 'string' ? patch.city.trim() : null;
      if ('preferredCities' in patch) profile.preferred_cities = patch.preferredCities;
      if ('preferredContractTypes' in patch)
        profile.preferred_contract_types = patch.preferredContractTypes;
      if ('languages' in patch) profile.languages = tx.json(patch.languages as never);
      if (Object.keys(profile).length)
        await tx`UPDATE core.candidate_profiles SET ${tx(profile)}, updated_at = now() WHERE user_id = ${userId}`;
      await this.auditWrite(tx, ctx, 'candidate.profile_updated', {
        fields: Object.keys(patch).sort(),
      });
      return this.view(tx, userId);
    });
  }

  async addExperience(ctx: RequestContext, body: Partial<ExperienceInput>) {
    const problems = validateExperience(body);
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx, userId) => {
      const [{ n }] =
        (await tx`SELECT count(*)::int AS n FROM core.candidate_experiences WHERE user_id = ${userId}`) as unknown as [
          { n: number },
        ];
      if (n >= 30) throw conflict('At most 30 experiences');
      const e = body as ExperienceInput;
      const [r] = await tx<{ id: string }[]>`INSERT INTO core.candidate_experiences
          (user_id, title, employer_name, start_month, end_month, is_current, description)
        VALUES (${userId}, ${e.title.trim()}, ${e.employerName?.trim() || null}, ${monthToDate(e.start)},
          ${monthToDate(e.end)}, ${e.current ?? false}, ${e.description?.trim() || null}) RETURNING id`;
      await this.auditWrite(tx, ctx, 'candidate.experience_added', { experienceId: r!.id });
      return this.view(tx, userId);
    });
  }

  async updateExperience(ctx: RequestContext, id: string, body: Partial<ExperienceInput>) {
    if (!UUID.test(id)) throw notFound();
    const problems = validateExperience(body);
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx, userId) => {
      const e = body as ExperienceInput;
      const rows = await tx`UPDATE core.candidate_experiences SET title = ${e.title.trim()},
          employer_name = ${e.employerName?.trim() || null}, start_month = ${monthToDate(e.start)},
          end_month = ${monthToDate(e.end)}, is_current = ${e.current ?? false},
          description = ${e.description?.trim() || null}
        WHERE id = ${id} AND user_id = ${userId} RETURNING id`;
      if (rows.length === 0) throw notFound();
      await this.auditWrite(tx, ctx, 'candidate.experience_updated', { experienceId: id });
      return this.view(tx, userId);
    });
  }

  async removeExperience(ctx: RequestContext, id: string) {
    if (!UUID.test(id)) throw notFound();
    return this.run(ctx, async (tx, userId) => {
      const rows =
        await tx`DELETE FROM core.candidate_experiences WHERE id = ${id} AND user_id = ${userId} RETURNING id`;
      if (rows.length === 0) throw notFound();
      await this.auditWrite(tx, ctx, 'candidate.experience_removed', { experienceId: id });
      return this.view(tx, userId);
    });
  }

  async addQualification(ctx: RequestContext, body: Partial<QualificationInput>) {
    const problems = validateQualification(body, this.settings);
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx, userId) => {
      const [{ n }] =
        (await tx`SELECT count(*)::int AS n FROM core.candidate_qualifications WHERE user_id = ${userId}`) as unknown as [
          { n: number },
        ];
      if (n >= 20) throw conflict('At most 20 qualifications');
      const q = body as QualificationInput;
      const [r] = await tx<{ id: string }[]>`INSERT INTO core.candidate_qualifications
          (user_id, level, field, institution, year)
        VALUES (${userId}, ${q.level}, ${q.field?.trim() || null}, ${q.institution?.trim() || null},
          ${q.year ?? null}) RETURNING id`;
      await this.auditWrite(tx, ctx, 'candidate.qualification_added', { qualificationId: r!.id });
      return this.view(tx, userId);
    });
  }

  async removeQualification(ctx: RequestContext, id: string) {
    if (!UUID.test(id)) throw notFound();
    return this.run(ctx, async (tx, userId) => {
      const rows =
        await tx`DELETE FROM core.candidate_qualifications WHERE id = ${id} AND user_id = ${userId} RETURNING id`;
      if (rows.length === 0) throw notFound();
      await this.auditWrite(tx, ctx, 'candidate.qualification_removed', { qualificationId: id });
      return this.view(tx, userId);
    });
  }

  /**
   * SK-05: the seeker's list of skills. Skills already present keep their provenance (an extracted skill
   * stays `extracted` with its span); new codes are `self_added`. Any change withdraws the confirmation.
   */
  async setSkills(ctx: RequestContext, body: { skills?: unknown }) {
    const problems = validateSkillCodes(body?.skills);
    if (problems.length) throw validationFailed(problems.join('; '));
    const codes = body.skills as string[];
    return this.run(ctx, async (tx, userId) => {
      const known = new Set((await this.reference.byCodes(tx, 'skills', codes)).map((k) => k.code));
      const unknown = codes.filter((c) => !known.has(c));
      if (unknown.length)
        throw validationFailed(`Not in the published reference data: ${unknown.join(', ')}`);
      const existing = new Set(
        (
          await tx<
            { skill_code: string }[]
          >`SELECT skill_code FROM core.candidate_skills WHERE user_id = ${userId}`
        ).map((r) => r.skill_code),
      );
      const added = codes.filter((c) => !existing.has(c));
      const removed = [...existing].filter((c) => !codes.includes(c));
      if (added.length === 0 && removed.length === 0) return this.view(tx, userId);
      const version = (await this.reference.currentVersion(tx))!.code;
      if (removed.length)
        await tx`DELETE FROM core.candidate_skills WHERE user_id = ${userId} AND skill_code = ANY(${removed})`;
      if (added.length)
        await tx`INSERT INTO core.candidate_skills ${tx(
          added.map((c) => ({
            user_id: userId,
            skill_code: c,
            source: 'self_added',
            taxonomy_version: version,
          })),
        )}`;
      await tx`UPDATE core.candidate_profiles SET skills_confirmed_at = NULL, updated_at = now() WHERE user_id = ${userId}`;
      await this.auditWrite(tx, ctx, 'candidate.skills_edited', { added, removed });
      return this.view(tx, userId);
    });
  }

  /** «تأكيد المهارات» (J-SK-1 step 8): the matchable skill set changes; M06 re-matches from the event. */
  async confirmSkills(ctx: RequestContext) {
    return this.run(ctx, async (tx, userId) => {
      const skills = await tx<
        { skill_code: string }[]
      >`SELECT skill_code FROM core.candidate_skills WHERE user_id = ${userId}`;
      if (skills.length === 0) throw validationFailed('Add at least one skill before confirming');
      const [p] = await tx<{ skills_confirmed_at: Date | null }[]>`
        SELECT skills_confirmed_at FROM core.candidate_profiles WHERE user_id = ${userId} FOR UPDATE`;
      if (p!.skills_confirmed_at) throw conflict('Already confirmed');
      await tx`UPDATE core.candidate_profiles SET skills_confirmed_at = now(), updated_at = now() WHERE user_id = ${userId}`;
      await this.auditWrite(tx, ctx, 'candidate.skills_confirmed', { skills: skills.length });
      await addToOutbox(tx, {
        topic: 'candidate.skills_changed',
        payload: { userId, skills: skills.map((s) => s.skill_code).sort() },
      });
      return this.view(tx, userId);
    });
  }

  private async view(tx: Tx, userId: string) {
    const [[p], [ident], experiences, qualifications, skills, matchingConsent] = await Promise.all([
      tx<
        {
          city: string | null;
          preferred_cities: string[];
          preferred_contract_types: string[];
          languages: Array<{ code: string; level: string }>;
          skills_confirmed_at: Date | null;
          updated_at: Date;
        }[]
      >`SELECT city, preferred_cities, preferred_contract_types, languages, skills_confirmed_at, updated_at
        FROM core.candidate_profiles WHERE user_id = ${userId}`,
      tx<{ full_name_enc: Buffer | null; email_enc: Buffer | null }[]>`
        SELECT full_name_enc, email_enc FROM core.person_identity WHERE user_id = ${userId}`,
      tx<
        {
          id: string;
          title: string;
          employer_name: string | null;
          start_month: string;
          end_month: string | null;
          is_current: boolean;
          description: string | null;
        }[]
      >`SELECT id, title, employer_name, start_month::text, end_month::text, is_current, description
        FROM core.candidate_experiences WHERE user_id = ${userId} ORDER BY start_month DESC`,
      tx<
        {
          id: string;
          level: string;
          field: string | null;
          institution: string | null;
          year: number | null;
        }[]
      >`
        SELECT id, level, field, institution, year FROM core.candidate_qualifications
        WHERE user_id = ${userId} ORDER BY year DESC NULLS LAST`,
      tx<
        {
          skill_code: string;
          source: string;
          source_span: string | null;
          confidence: string | null;
          taxonomy_version: string;
        }[]
      >`SELECT skill_code, source, source_span, confidence, taxonomy_version FROM core.candidate_skills
        WHERE user_id = ${userId} ORDER BY source, skill_code`,
      this.consents.isGranted(tx, userId, 'matching'),
    ]);
    const names = new Map(
      (
        await this.reference.byCodes(
          tx,
          'skills',
          skills.map((s) => s.skill_code),
        )
      ).map((s) => [s.code, s]),
    );
    const open = (b: Buffer | null | undefined, col: string) =>
      b ? this.cipher.open(b, this.aad(userId, col)) : null;
    const readiness = profileGaps({
      skills: skills.length,
      skillsConfirmed: p!.skills_confirmed_at !== null,
      matchingConsent,
      experiences: experiences.length,
      qualifications: qualifications.length,
    });
    return {
      fullName: open(ident?.full_name_enc, 'full_name'),
      email: open(ident?.email_enc, 'email'),
      city: p!.city,
      preferredCities: p!.preferred_cities,
      preferredContractTypes: p!.preferred_contract_types,
      languages: p!.languages,
      experiences: experiences.map((e) => ({
        id: e.id,
        title: e.title,
        employerName: e.employer_name,
        start: dateToMonth(e.start_month),
        end: dateToMonth(e.end_month),
        current: e.is_current,
        description: e.description,
      })),
      qualifications,
      skills: skills.map((s) => ({
        code: s.skill_code,
        nameAr: names.get(s.skill_code)?.nameAr ?? null,
        nameEn: names.get(s.skill_code)?.nameEn ?? null,
        source: s.source,
        evidence: s.source_span,
        confidence: s.confidence === null ? null : Number(s.confidence),
        taxonomyVersion: s.taxonomy_version,
      })),
      skillsConfirmedAt: p!.skills_confirmed_at,
      readiness: { matchEligible: readiness.eligible, gaps: readiness.gaps },
      updatedAt: p!.updated_at,
    };
  }
}
