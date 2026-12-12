import { HttpStatus, Inject } from '@nestjs/common';
import { type RequestContext, primaryRole } from '../../../common/auth/request-context';
import { AppError, consentRequired, notFound, validationFailed } from '../../../common/errors';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { OBJECT_STORAGE_PORT, type ObjectStoragePort } from '../../integration-ports';
import { ConsentService } from '../../privacy';
import { ReferenceService } from '../../reference-data';
import { derivedArtifactKeys } from '../domain/cv';
import {
  SKILL_CODE,
  type StoredSuggestions,
  type SuggestionDecision,
  spanReference,
} from '../domain/skill-suggestions';

const SUGGESTIONS = 4; // index of the suggestions key in derivedArtifactKeys

const outdated = () =>
  new AppError(
    'SUGGESTION_OUTDATED',
    HttpStatus.CONFLICT,
    'This suggestion no longer applies to the current CV',
  );

/**
 * Skill suggestions from the seeker's current CV (T-05-05, SK-05, C2.5). The seeker sees each suggestion
 * with its evidence (the masked context around the span), whether it is stated or inferred, its rule
 * confidence, review flags and the extraction limitations, then accepts or dismisses it. Accepting adds the
 * skill as `extracted` with the confidence and context, and withdraws the skill-list confirmation: the
 * matchable set changes only when the seeker confirms the list again. Nothing is accepted automatically.
 *
 * Reading and deciding are processing of CV-derived data, so both need the `cv_processing` consent.
 * Suggestions live with the CV's derived artifacts and go with them on replacement, deletion or erasure.
 */
export class SkillSuggestionsService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(ConsentService) private readonly consents: ConsentService,
    @Inject(OBJECT_STORAGE_PORT) private readonly storage: ObjectStoragePort,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
  ) {}

  private run<T>(ctx: RequestContext, fn: (tx: Tx, userId: string) => Promise<T>): Promise<T> {
    if (!ctx.userId) throw notFound();
    return withContext(
      this.sql,
      { userId: ctx.userId, role: primaryRole(ctx), establishmentId: null },
      async (tx) => {
        if (!(await this.consents.isGranted(tx, ctx.userId!, 'cv_processing')))
          throw consentRequired('cv_processing');
        return fn(tx, ctx.userId!);
      },
    );
  }

  /** The current parsed CV (locked when deciding) and its stored suggestions, if any. */
  private async load(
    tx: Tx,
    userId: string,
    lock: boolean,
  ): Promise<{ documentId: string; stored: StoredSuggestions | null } | null> {
    const rows = lock
      ? await tx<{ id: string }[]>`SELECT id FROM core.cv_documents
          WHERE user_id = ${userId} AND status = 'parsed' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`
      : await tx<{ id: string }[]>`SELECT id FROM core.cv_documents
          WHERE user_id = ${userId} AND status = 'parsed' ORDER BY created_at DESC LIMIT 1`;
    const d = rows[0];
    if (!d) return null;
    const raw = await this.storage.get(derivedArtifactKeys(d.id)[SUGGESTIONS]!);
    if (!raw) return { documentId: d.id, stored: null };
    const stored = JSON.parse(new TextDecoder().decode(raw)) as StoredSuggestions;
    // A suggestions object that names another document is never shown (fail closed).
    return { documentId: d.id, stored: stored.documentId === d.id ? stored : null };
  }

  async list(ctx: RequestContext) {
    return this.run(ctx, async (tx, userId) => {
      const found = await this.load(tx, userId, false);
      if (!found?.stored)
        return {
          documentId: found?.documentId ?? null,
          extractor: null,
          lexicon: null,
          taxonomyVersion: null,
          thresholds: null,
          limitations: [],
          items: [],
        };
      const s = found.stored;
      const names = new Map(
        (
          await this.reference.byCodes(
            tx,
            'skills',
            s.skills.map((k) => k.skill),
          )
        ).map((r) => [r.code, r]),
      );
      return {
        documentId: found.documentId,
        extractor: s.extractor,
        lexicon: s.lexicon,
        taxonomyVersion: s.taxonomyVersion,
        thresholds: s.thresholds,
        limitations: s.limitations,
        items: s.skills.map((k) => ({
          skill: k.skill,
          nameAr: names.get(k.skill)?.nameAr ?? null,
          nameEn: names.get(k.skill)?.nameEn ?? null,
          mode: k.mode,
          confidence: k.confidence,
          status: k.status,
          flags: k.flags,
          decision: (s.decisions[k.skill]?.decision ?? 'pending') as SuggestionDecision,
          evidence: k.evidence.map((e) => ({
            mode: e.mode,
            kind: e.kind,
            term: e.term,
            start: e.start,
            end: e.end,
            source: e.source,
            section: e.section,
            context: e.context,
            flags: e.flags,
          })),
        })),
      };
    });
  }

  async decide(ctx: RequestContext, skill: string, decision: 'accepted' | 'dismissed') {
    if (!SKILL_CODE.test(skill)) throw validationFailed('skill is invalid');
    return this.run(ctx, async (tx, userId) => {
      const found = await this.load(tx, userId, true);
      const s = found?.stored;
      const item = s?.skills.find((k) => k.skill === skill);
      if (!found || !s || !item) throw notFound();
      if (s.decisions[skill]?.decision === decision) return { skill, decision, repeated: true };
      const [published] = await this.reference.byCodes(tx, 'skills', [skill]);
      if (decision === 'accepted') {
        if (!published) throw outdated();
        const version = (await this.reference.currentVersion(tx))?.code;
        if (version !== s.taxonomyVersion) throw outdated();
        const best = item.evidence[0]!;
        await tx`INSERT INTO core.candidate_skills ${tx({
          user_id: userId,
          skill_code: skill,
          source: 'extracted',
          source_span: best.context,
          confidence: item.confidence,
          taxonomy_version: version,
        })} ON CONFLICT (user_id, skill_code) DO UPDATE SET source = 'extracted',
            source_span = EXCLUDED.source_span, confidence = EXCLUDED.confidence,
            taxonomy_version = EXCLUDED.taxonomy_version
          WHERE core.candidate_skills.source = 'extracted'`;
      } else if (s.decisions[skill]?.decision === 'accepted') {
        // Dismissing an accepted suggestion removes the skill it added (only if it is still the extracted one).
        await tx`DELETE FROM core.candidate_skills
          WHERE user_id = ${userId} AND skill_code = ${skill} AND source = 'extracted'`;
      }
      await tx`UPDATE core.candidate_profiles SET skills_confirmed_at = NULL, updated_at = now()
        WHERE user_id = ${userId}`;
      const next: StoredSuggestions = {
        ...s,
        decisions: { ...s.decisions, [skill]: { decision, at: new Date().toISOString() } },
      };
      await this.storage.put(
        derivedArtifactKeys(found.documentId)[SUGGESTIONS]!,
        new TextEncoder().encode(JSON.stringify(next)),
        'application/json',
      );
      await this.audit.write(tx, {
        actor: { id: ctx.userId, role: primaryRole(ctx) },
        action:
          decision === 'accepted'
            ? 'cv.skill_suggestion_accepted'
            : 'cv.skill_suggestion_dismissed',
        entity: { type: 'cv_document', id: found.documentId },
        payload: {
          skill,
          mode: item.mode,
          confidence: item.confidence,
          status: item.status,
          flags: item.flags,
          evidence: spanReference(found.documentId, item.evidence[0]!),
          extractor: s.extractor,
          lexicon: s.lexicon,
        },
      });
      return { skill, decision, repeated: false };
    });
  }
}
