import { HttpStatus, Inject, Logger } from '@nestjs/common';
import { AppError, conflict, notFound, validationFailed } from '../../../common/errors';
import type { FieldCipher } from '../../../common/crypto/field-cipher';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { loadConfig } from '../../../config';
import { AuditWriter } from '../../audit';
import { OBJECT_STORAGE_PORT, type ObjectStoragePort } from '../../integration-ports';
import { AiJobsService } from '../../matching';
import { ConsentService } from '../../privacy';
import { derivedArtifactKeys } from '../domain/cv';
import { randomBytes } from 'node:crypto';
import {
  type Artifacts,
  type Fingerprint,
  fingerprint,
  nameFingerprints,
  interpretProcessing,
  slaMetric,
  type SlaOutcome,
  shouldRetry,
  validateArtifacts,
} from '../domain/cv-processing';
import {
  type SkillSuggestions,
  type StoredSuggestions,
  cleanSuggestions,
  suggestionCounts,
} from '../domain/skill-suggestions';
import { ReferenceService } from '../../reference-data';
import { FIELD_CIPHER } from './profile.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEM = { userId: null, role: 'system', establishmentId: null } as const;
/** States in which the AI service may still read a document or deliver its artifacts. */
const PROCESSABLE = ['scan_pending'];

interface DocRow {
  id: string;
  user_id: string;
  object_key: string;
  content_type: string;
  status: string;
  processing_job_id: string | null;
  processing_attempts: number;
  processing_error: string | null;
  updated_at: Date;
}

interface JobRow {
  id: string;
  type: string;
  status: 'queued' | 'dispatched' | 'succeeded' | 'failed' | 'cancelled';
  subject_type: string;
  subject_id: string;
  user_id: string | null;
  result: unknown;
  error_code: string | null;
}

/** Stable, content-free refusal for the AI service: it must stop and report the job as failed. */
const inputRefused = () =>
  new AppError(
    'PROCESSING_NOT_ALLOWED',
    HttpStatus.CONFLICT,
    'This document may not be processed now',
  );

/**
 * M03 side of CV processing (T-06-02 slice A, C2.4, BR-05, BR-08). Every step re-checks consent and the
 * document's state inside a locked transaction and fails closed:
 *
 * 1. `requestProcessing` (on `cv.uploaded`): creates the `process_cv` job for a document still waiting for
 *    its scan, only while `cv_processing` is granted.
 * 2. `releaseInput` (signed GET from the AI service): the file and keyed fingerprints of the person's own
 *    name and email (never the values, doc 04 §8), which the masking step uses to find them in the text.
 *    Refused (409) unless the job is the document's current job, the document still waits for processing
 *    and consent is still granted.
 * 3. `storeArtifacts` (signed PUT): the extracted text, its offset map and the masked text, written to
 *    `derived/cv/<id>/` under the same checks. CV erasure removes them.
 * 4. `applyResult` (on `ai_job.completed`): moves the document to `infected`, `parsed` or `unreadable`,
 *    or leaves it `scan_pending` for a limited retry. A result for a document that moved on (replaced,
 *    deleted, erasure after a withdrawal) changes nothing.
 *
 * Jobs act as `system` with the owner's id, so the person policy keeps every write on the owner's rows.
 * Audit entries carry ids, codes, counts and versions only.
 */
export class CvProcessingService {
  private readonly log = new Logger(CvProcessingService.name);

  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(ConsentService) private readonly consents: ConsentService,
    @Inject(OBJECT_STORAGE_PORT) private readonly storage: ObjectStoragePort,
    @Inject(AiJobsService) private readonly jobs: AiJobsService,
    @Inject(FIELD_CIPHER) private readonly cipher: FieldCipher,
    @Inject(ReferenceService) private readonly reference: ReferenceService,
  ) {}

  private asOwner<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withContext(this.sql, { userId, role: 'system', establishmentId: null }, fn);
  }

  private write(tx: Tx, id: string, action: string, payload: Record<string, unknown>) {
    return this.audit.write(tx, {
      actor: { id: null, role: 'system' },
      action,
      entity: { type: 'cv_document', id },
      payload,
    });
  }

  private lockDoc(tx: Tx, id: string) {
    return tx<DocRow[]>`SELECT id, user_id, object_key, content_type, status, processing_job_id,
        processing_attempts, processing_error, updated_at
      FROM core.cv_documents WHERE id = ${id} FOR UPDATE`;
  }

  private async job(jobId: string): Promise<JobRow | undefined> {
    if (!UUID.test(jobId)) return undefined;
    const [j] = await withContext(
      this.sql,
      SYSTEM,
      (tx) => tx<
        JobRow[]
      >`SELECT id, type, status, subject_type, subject_id, user_id, result, error_code
        FROM core.ai_jobs WHERE id = ${jobId}`,
    );
    return j && j.type === 'process_cv' && j.subject_type === 'cv_document' ? j : undefined;
  }

  /** Step 1. Returns the new job id, or null when nothing may be processed. Idempotent per document state. */
  async requestProcessing(documentId: string, userId: string): Promise<string | null> {
    return this.asOwner(userId, async (tx) => {
      const [d] = await this.lockDoc(tx, documentId);
      if (!d || d.user_id !== userId || !PROCESSABLE.includes(d.status)) return null;
      if (d.processing_job_id) {
        const [open] = await tx`SELECT 1 FROM core.ai_jobs WHERE id = ${d.processing_job_id}
          AND status IN ('queued', 'dispatched')`;
        if (open) return null; // already in progress
      }
      if (!(await this.consents.isGranted(tx, userId, 'cv_processing'))) {
        await this.write(tx, documentId, 'cv.processing_skipped', { reason: 'consent_missing' });
        return null;
      }
      const jobId = await this.jobs.create(tx, {
        type: 'process_cv',
        subjectType: 'cv_document',
        subjectId: documentId,
        userId,
      });
      await tx`UPDATE core.cv_documents SET processing_job_id = ${jobId},
          processing_attempts = processing_attempts + 1, processing_error = NULL, status_reason = NULL
        WHERE id = ${documentId}`;
      await this.write(tx, documentId, 'cv.processing_requested', {
        jobId,
        attempt: d.processing_attempts + 1,
      });
      return jobId;
    });
  }

  /** Locks the job's document and checks it may still be processed under this job; throws otherwise. */
  private async guarded<T>(jobId: string, fn: (tx: Tx, d: DocRow) => Promise<T>): Promise<T> {
    const j = await this.job(jobId);
    if (!j || !j.user_id) throw notFound();
    if (j.status !== 'dispatched' && j.status !== 'queued') throw inputRefused();
    return this.asOwner(j.user_id, async (tx) => {
      const [d] = await this.lockDoc(tx, j.subject_id);
      if (!d || d.processing_job_id !== jobId || !PROCESSABLE.includes(d.status))
        throw inputRefused();
      if (!(await this.consents.isGranted(tx, d.user_id, 'cv_processing'))) throw inputRefused();
      return fn(tx, d);
    });
  }

  /** Step 2. */
  async releaseInput(jobId: string) {
    return this.guarded(jobId, async (tx, d) => {
      const bytes = await this.storage.get(d.object_key);
      if (!bytes) throw conflict('The file is not available');
      const [ident] = await tx<{ full_name_enc: Buffer | null; email_enc: Buffer | null }[]>`
        SELECT full_name_enc, email_enc FROM core.person_identity WHERE user_id = ${d.user_id}`;
      const open = (b: Buffer | null | undefined, col: string) =>
        b ? this.cipher.open(b, `person_identity:${col}:${d.user_id}`) : null;
      let name: string | null;
      let email: string | null;
      try {
        name = open(ident?.full_name_enc, 'full_name');
        email = open(ident?.email_enc, 'email');
      } catch {
        // Without the owner's identifiers masking could miss them: refuse for now (retryable), never
        // release the file without them.
        this.log.warn({ msg: 'cv input refused: identifiers not readable', jobId });
        throw new AppError('INTERNAL', HttpStatus.SERVICE_UNAVAILABLE, 'Not available now');
      }
      // Only keyed fingerprints leave core, never the values; the key is fresh for every release.
      const key = randomBytes(32);
      const items: Fingerprint[] = [];
      if (name) items.push(...nameFingerprints(key, name));
      if (email) items.push(fingerprint(key, 'EMAIL', email));
      // The AI service matches windows of at most eight words (the contract's limit).
      const usable = items.filter((f) => f.words <= 8);
      await this.write(tx, d.id, 'cv.processing_input_released', {
        jobId,
        knownIdentifiers: usable.length,
      });
      return {
        documentId: d.id,
        contentType: d.content_type,
        content: Buffer.from(bytes).toString('base64'),
        fingerprints: { key: key.toString('base64'), items: usable },
      };
    });
  }

  /** Step 3. */
  async storeArtifacts(jobId: string, body: unknown) {
    const problems = validateArtifacts(body);
    if (problems.length) throw validationFailed(problems.join('; '));
    const a = body as Artifacts;
    return this.guarded(jobId, async (tx, d) => {
      const [text, offsets, masked, report, suggestionsKey] = derivedArtifactKeys(d.id);
      const enc = (s: string) => new TextEncoder().encode(s);
      // Suggestions for skills outside the published taxonomy are dropped (and counted), never stored.
      let suggestions: SkillSuggestions | null = a.skills ? cleanSuggestions(a.skills) : null;
      let unknownSkills = 0;
      let taxonomyMismatch = false;
      if (
        suggestions &&
        suggestions.taxonomyVersion !== (await this.reference.currentVersion(tx))?.code
      ) {
        // A lexicon for another taxonomy version: its codes cannot be trusted to mean the same skills.
        taxonomyMismatch = true;
        unknownSkills = suggestions.skills.length;
        suggestions = { ...suggestions, skills: [] };
      }
      if (suggestions && !taxonomyMismatch) {
        const codes = suggestions.skills.map((s) => s.skill);
        const known = new Set(
          (await this.reference.byCodes(tx, 'skills', codes)).map((k) => k.code),
        );
        unknownSkills = codes.filter((c) => !known.has(c)).length;
        suggestions = {
          ...suggestions,
          skills: suggestions.skills.filter((s) => known.has(s.skill)),
        };
      }
      await this.storage.put(text!, enc(a.text), 'text/plain; charset=utf-8');
      await this.storage.put(offsets!, enc(JSON.stringify(a.offsets)), 'application/json');
      await this.storage.put(masked!, enc(a.masked), 'text/plain; charset=utf-8');
      await this.storage.put(
        report!,
        enc(JSON.stringify({ version: a.maskingVersion, entities: a.maskedEntities })),
        'application/json',
      );
      if (suggestions) {
        const stored: StoredSuggestions = { ...suggestions, documentId: d.id, decisions: {} };
        await this.storage.put(suggestionsKey!, enc(JSON.stringify(stored)), 'application/json');
      } else await this.storage.delete(suggestionsKey!);
      await this.write(tx, d.id, 'cv.artifacts_stored', {
        jobId,
        chars: a.text.length,
        maskingVersion: a.maskingVersion,
        maskedEntities: a.maskedEntities,
        ...(suggestions
          ? {
              skillExtractor: suggestions.extractor,
              lexicon: suggestions.lexicon,
              taxonomyVersion: suggestions.taxonomyVersion,
              suggestionCounts: suggestionCounts(suggestions),
              unknownSkills,
              taxonomyMismatch,
            }
          : {}),
      });
      return { stored: true };
    });
  }

  /** Step 4, on `ai_job.completed`. Safe to call any number of times. */
  async applyResult(jobId: string): Promise<void> {
    const j = await this.job(jobId);
    if (!j || !j.user_id || (j.status !== 'succeeded' && j.status !== 'failed')) return;
    const requireProductionScan = loadConfig().production;
    await this.asOwner(j.user_id, async (tx) => {
      const [d] = await this.lockDoc(tx, j.subject_id);
      if (!d || d.processing_job_id !== jobId || d.status !== 'scan_pending') return;
      const outcome = interpretProcessing(
        { status: j.status as 'succeeded' | 'failed', result: j.result, errorCode: j.error_code },
        { requireProductionScan },
      );
      const keys = derivedArtifactKeys(d.id);
      // Parsing is processing (BR-05): without a standing consent nothing moves past the scan, and the
      // derived text is removed. (A withdrawal normally moves the document to erasure first.)
      if (
        (outcome.kind === 'parsed' || outcome.kind === 'unreadable') &&
        !(await this.consents.isGranted(tx, d.user_id, 'cv_processing'))
      ) {
        for (const k of keys) await this.storage.delete(k);
        await tx`UPDATE core.cv_documents SET processing_error = 'CONSENT_WITHDRAWN' WHERE id = ${d.id}`;
        await this.write(tx, d.id, 'cv.processing_failed', {
          jobId,
          errorCode: 'CONSENT_WITHDRAWN',
          willRetry: false,
        });
        return;
      }
      switch (outcome.kind) {
        case 'retry':
        case 'stop': {
          // No further attempt: the seeker sees that processing stopped (statusReason), not an endless scan.
          const willRetry =
            outcome.kind === 'retry' && d.processing_attempts < loadConfig().ai.cvMaxAttempts;
          await tx`UPDATE core.cv_documents SET processing_error = ${outcome.code},
              status_reason = ${willRetry ? null : 'processing_stopped'}
            WHERE id = ${d.id}`;
          await this.write(tx, d.id, 'cv.processing_failed', {
            jobId,
            errorCode: outcome.code,
            willRetry,
          });
          if (!willRetry) await this.recordSla(tx, d.id, 'stopped');
          return;
        }
        case 'infected':
          // An infected file is removed at once; only the record and the verdict stay.
          await this.storage.delete(d.object_key);
          for (const k of keys) await this.storage.delete(k);
          await tx`UPDATE core.cv_documents SET status = 'infected', status_reason = 'malware_detected',
              extraction_provenance = ${tx.json(outcome.provenance)}, processed_at = now()
            WHERE id = ${d.id}`;
          await this.write(tx, d.id, 'cv.infected', { jobId, scanner: outcome.provenance.scanner });
          await this.recordSla(tx, d.id, 'infected');
          return;
        case 'parsed': {
          // The text must have arrived before the result: no artifacts, no `parsed` (fail closed).
          if (!(await this.storage.stat(keys[0]!)) || !(await this.storage.stat(keys[2]!))) {
            await tx`UPDATE core.cv_documents SET processing_error = 'ARTIFACTS_UNAVAILABLE'
              WHERE id = ${d.id}`;
            await this.write(tx, d.id, 'cv.processing_failed', {
              jobId,
              errorCode: 'ARTIFACTS_UNAVAILABLE',
              willRetry: true,
            });
            return;
          }
          await this.toClean(tx, d.id, jobId, outcome.provenance);
          await tx`UPDATE core.cv_documents SET status = 'parsed', status_reason = NULL,
              extraction_quality = ${tx.json(outcome.quality)},
              extraction_provenance = ${tx.json(outcome.provenance)}, processed_at = now(),
              processing_error = NULL
            WHERE id = ${d.id}`;
          await this.write(tx, d.id, 'cv.parsed', {
            jobId,
            quality: outcome.quality,
            maskedEntities: outcome.maskedEntities,
            extraction: outcome.extraction,
          });
          await this.recordSla(tx, d.id, 'parsed');
          return;
        }
        case 'unreadable':
          for (const k of keys) await this.storage.delete(k);
          await this.toClean(tx, d.id, jobId, outcome.provenance);
          await tx`UPDATE core.cv_documents SET status = 'unreadable', status_reason = ${outcome.reason},
              extraction_quality = ${tx.json(outcome.quality)},
              extraction_provenance = ${tx.json(outcome.provenance)}, processed_at = now()
            WHERE id = ${d.id}`;
          await this.write(tx, d.id, 'cv.unreadable', { jobId, reason: outcome.reason });
          await this.recordSla(tx, d.id, 'unreadable');
          return;
      }
    });
  }

  /**
   * T-06-02 (C2.4): stores the time from upload to the final outcome and emits it as a structured
   * metric line (`cv_processing_sla`) that the log pipeline aggregates (p95, share within target).
   * Durations only; the document id stays out of the metric.
   */
  private async recordSla(tx: Tx, id: string, outcome: SlaOutcome) {
    const [r] = await tx<{ uploaded_at: Date | null; created_at: Date; now: Date }[]>`
      SELECT uploaded_at, created_at, now() AS now FROM core.cv_documents WHERE id = ${id}`;
    if (!r) return;
    const m = slaMetric(
      r.uploaded_at ?? r.created_at,
      r.now,
      outcome,
      loadConfig().ai.cvSlaSeconds,
    );
    await tx`UPDATE core.cv_documents SET processing_ms = ${m.elapsedMs} WHERE id = ${id}`;
    this.log.log(m);
  }

  /** The scan passed: `scan_pending` → `clean` → `parsing`, each step audited. */
  private async toClean(tx: Tx, id: string, jobId: string, provenance: Record<string, unknown>) {
    await tx`UPDATE core.cv_documents SET status = 'clean' WHERE id = ${id}`;
    await this.write(tx, id, 'cv.scanned', {
      jobId,
      scanner: provenance.scanner ?? null,
      scanTrust: provenance.scanTrust ?? null,
    });
    await tx`UPDATE core.cv_documents SET status = 'parsing' WHERE id = ${id}`;
  }

  /** Cancels open processing jobs of a document that was replaced or deleted (worker, idempotent). */
  async invalidate(
    documentId: string,
    userId: string,
    reason: 'DOCUMENT_REPLACED' | 'DOCUMENT_DELETED',
  ) {
    return this.asOwner(userId, async (tx) => {
      const n = await this.jobs.cancelForSubject(tx, 'cv_document', documentId, reason);
      if (n) await this.write(tx, documentId, 'cv.processing_cancelled', { reason, jobs: n });
      return n;
    });
  }

  /** Retries documents whose last attempt failed for a retryable reason (worker schedule). */
  async retryStalled(now: Date = new Date()): Promise<number> {
    const cfg = loadConfig().ai;
    const rows = await withContext(
      this.sql,
      SYSTEM,
      (tx) => tx<DocRow[]>`SELECT id, user_id, object_key, content_type, status, processing_job_id,
          processing_attempts, processing_error, updated_at
        FROM core.cv_documents
        WHERE status = 'scan_pending' AND processing_error IS NOT NULL
          AND processing_attempts < ${cfg.cvMaxAttempts}
        ORDER BY updated_at LIMIT 50`,
    );
    let n = 0;
    for (const d of rows) {
      if (
        !shouldRetry(
          d.processing_attempts,
          cfg.cvMaxAttempts,
          d.processing_error,
          d.updated_at,
          now,
          cfg.cvRetryAfterSeconds,
        )
      )
        continue;
      if (await this.requestProcessing(d.id, d.user_id)) n += 1;
    }
    if (n) this.log.log({ msg: 'cv processing retried', count: n });
    return n;
  }
}
