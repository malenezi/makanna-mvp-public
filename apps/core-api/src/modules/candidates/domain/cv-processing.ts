/**
 * CV processing between core and the AI service (T-06-02 slice A, C2.4, BR-05). Pure rules, no framework.
 *
 * The AI service scans, extracts and masks a document and reports one of three things: the file is
 * infected, the text was extracted, or the file could not be read (with a stable reason). A failed job
 * means nothing was decided about the file (scanner down, input refused, service error): the document
 * stays `scan_pending` and is retried a limited number of times, or stops when retrying cannot help.
 * Everything that reaches the database is filtered to known keys with primitive values, so no CV text or
 * identifier can be stored through a result.
 */

import { createHmac } from 'node:crypto';
import { type SkillSuggestions, validateSuggestions } from './skill-suggestions';

export const CODE = /^[A-Z][A-Z0-9_]{1,40}$/;

/** Failed-job codes worth retrying: the next attempt can succeed without anyone changing anything. */
export const RETRYABLE_CODES: readonly string[] = [
  'SCAN_UNAVAILABLE',
  'INGEST_BUSY',
  'INPUT_UNAVAILABLE',
  'ARTIFACTS_UNAVAILABLE',
  'INTERNAL_ERROR',
  'NO_HANDLER',
  'DISPATCH_FAILED',
];

const QUALITY_KEYS = [
  'pages',
  'scannedPages',
  'chars',
  'letters',
  'arabicShare',
  'replacementChars',
  'languages',
  'ocr',
] as const;
const PROVENANCE_KEYS = [
  'inputSha256',
  'bytes',
  'format',
  'extractor',
  'normalization',
  'ingestion',
  'ingestedAt',
  'scanner',
  'scanVerdict',
  'scanTrust',
  'scannerEngine',
  'signaturesVersion',
  'signaturesDate',
  'isolation',
] as const;
const EXTRACTION_KEYS = [
  'extractor',
  'lexicon',
  'taxonomyVersion',
  'skills',
  'suggested',
  'needsReview',
  'explicit',
  'inferred',
] as const;
const ENTITY = /^[A-Z][A-Z_]{1,20}$/;

export type Facts = Record<string, string | number | boolean | string[]>;

export type ProcessingOutcome =
  | { kind: 'infected'; provenance: Facts }
  | {
      kind: 'parsed';
      quality: Facts;
      provenance: Facts;
      maskedEntities: Record<string, number>;
      extraction: Facts;
    }
  | { kind: 'unreadable'; reason: string; quality: Facts; provenance: Facts }
  | { kind: 'retry'; code: string }
  | { kind: 'stop'; code: string };

export interface FinishedJob {
  status: 'succeeded' | 'failed';
  result: unknown;
  errorCode: string | null;
}

/** Keeps only the allowed keys whose values are short strings, finite numbers, booleans or string lists. */
export function pick(value: unknown, keys: readonly string[]): Facts {
  const out: Facts = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const k of keys) {
    const v = (value as Record<string, unknown>)[k];
    if (typeof v === 'string' && v.length <= 120) out[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (
      Array.isArray(v) &&
      v.length <= 10 &&
      v.every((x) => typeof x === 'string' && x.length <= 20)
    )
      out[k] = v as string[];
  }
  return out;
}

function entities(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>))
    if (ENTITY.test(k) && typeof v === 'number' && Number.isInteger(v) && v >= 0) out[k] = v;
  return out;
}

/**
 * Turns a finished `process_cv` job into what happens to the document. `requireProductionScan` (set in
 * production) refuses a clean verdict from anything but a production-grade scanner: a development
 * stand-in never counts as a security scan.
 */
export function interpretProcessing(
  job: FinishedJob,
  opts: { requireProductionScan: boolean },
): ProcessingOutcome {
  if (job.status === 'failed') {
    const code = job.errorCode && CODE.test(job.errorCode) ? job.errorCode : 'INTERNAL_ERROR';
    return RETRYABLE_CODES.includes(code) ? { kind: 'retry', code } : { kind: 'stop', code };
  }
  const r = job.result as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') return { kind: 'stop', code: 'INVALID_RESULT' };
  const provenance = pick(r.provenance, PROVENANCE_KEYS);
  if (r.scan === 'infected') return { kind: 'infected', provenance };
  if (r.scan !== 'clean') return { kind: 'stop', code: 'INVALID_RESULT' };
  if (opts.requireProductionScan && provenance.scanTrust !== 'production')
    return { kind: 'stop', code: 'SCAN_NOT_TRUSTED' };
  const quality = pick(r.quality, QUALITY_KEYS);
  if (r.outcome === 'extracted') {
    const masking = r.masking as Record<string, unknown> | undefined;
    return {
      kind: 'parsed',
      quality,
      provenance,
      maskedEntities: entities(masking?.entities),
      extraction: pick(r.extraction, EXTRACTION_KEYS),
    };
  }
  if (r.outcome === 'unsupported_scanned')
    return { kind: 'unreadable', reason: 'scanned_unsupported', quality, provenance };
  if (r.outcome === 'refused' && typeof r.code === 'string' && CODE.test(r.code))
    return { kind: 'unreadable', reason: r.code.toLowerCase(), quality, provenance };
  return { kind: 'stop', code: 'INVALID_RESULT' };
}

/** Whether a document whose last attempt failed should be tried again now. */
export function shouldRetry(
  attempts: number,
  maxAttempts: number,
  lastError: string | null,
  lastAttemptAt: Date,
  now: Date,
  retryAfterSeconds: number,
): boolean {
  if (attempts >= maxAttempts) return false;
  if (lastError === null || !RETRYABLE_CODES.includes(lastError)) return false;
  return now.getTime() - lastAttemptAt.getTime() >= retryAfterSeconds * 1000;
}

export const MAX_TEXT_CHARS = 200_000;

export interface Artifacts {
  text: string;
  offsets: number[];
  masked: string;
  maskingVersion: string;
  maskedEntities: Record<string, number>;
  /** Skill suggestions with evidence spans (T-05-05); absent when the job ran without an extractor. */
  skills?: SkillSuggestions;
}

/** Validates the derived artifacts the AI service sends back. Returns the problems, empty when valid. */
export function validateArtifacts(body: unknown): string[] {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return ['body must be an object'];
  const b = body as Partial<Artifacts>;
  const out: string[] = [];
  if (typeof b.text !== 'string' || b.text.length > MAX_TEXT_CHARS) out.push('text is invalid');
  if (
    !Array.isArray(b.offsets) ||
    (typeof b.text === 'string' && b.offsets.length !== b.text.length) ||
    !b.offsets.every((o, i, a) => Number.isInteger(o) && o >= 0 && (i === 0 || o >= a[i - 1]!))
  )
    out.push('offsets must be one non-decreasing index per character');
  if (typeof b.masked !== 'string' || b.masked.length > 2 * MAX_TEXT_CHARS)
    out.push('masked is invalid');
  if (typeof b.maskingVersion !== 'string' || !/^[a-z0-9.-]{1,40}$/.test(b.maskingVersion))
    out.push('maskingVersion is invalid');
  if (
    !b.maskedEntities ||
    typeof b.maskedEntities !== 'object' ||
    Object.keys(entities(b.maskedEntities)).length !== Object.keys(b.maskedEntities).length
  )
    out.push('maskedEntities must map entity types to counts');
  if (b.skills !== undefined && typeof b.text === 'string' && Array.isArray(b.offsets)) {
    const originalLength = b.offsets.length ? (b.offsets[b.offsets.length - 1] as number) + 1 : 0;
    out.push(...validateSuggestions(b.skills, b.text.length, originalLength));
  }
  return out;
}

/**
 * Keyed fingerprint of one of the person's own identifiers (doc 04 §8: identifiers are never joined into
 * AI payloads). Core sends a fresh random key per release and these digests with their word counts; the
 * AI service fingerprints word windows of the CV text with the same key and masks the matches, without
 * ever receiving the name or email. Normalization is shared with `makanna_ai/masking/fingerprints.py`
 * (NFKC, lower case, words joined by one space); both test suites check one vector.
 */
export function normalizeIdentifier(value: string): string {
  return value.normalize('NFKC').toLowerCase().trim().split(/\s+/u).filter(Boolean).join(' ');
}

export interface Fingerprint {
  type: 'PERSON' | 'EMAIL';
  words: number;
  digest: string;
}

export function fingerprint(key: Buffer, type: Fingerprint['type'], value: string): Fingerprint {
  const norm = normalizeIdentifier(value);
  return {
    type,
    words: norm.split(' ').length,
    digest: createHmac('sha256', key).update(norm, 'utf8').digest('hex'),
  };
}

/**
 * Name particles that are not identifying on their own (D-23): a part fingerprint is never sent for them.
 * Shared with `makanna_ai/masking/fingerprints.py` (`NAME_PARTICLES`).
 */
export const NAME_PARTICLES: readonly string[] = [
  'bin',
  'bint',
  'ibn',
  'abu',
  'abd',
  'abdul',
  'بن',
  'بنت',
  'ابن',
  'أبو',
  'ابو',
  'آل',
  'عبد',
];

/**
 * The parts of a full name that get their own fingerprint (D-23, 12 Dec 2026): each distinct word with at
 * least three letters that is not a particle, when the name has more than one word. A misread first name
 * (OCR) then no longer leaves the surname unmasked. Shared rule with
 * `makanna_ai/masking/fingerprints.py` (`name_parts`); both test suites check one vector.
 */
export function nameParts(value: string): string[] {
  const words = normalizeIdentifier(value).split(' ').filter(Boolean);
  if (words.length < 2) return [];
  const out: string[] = [];
  for (const w of words) {
    const letters = (w.match(/\p{L}/gu) ?? []).length;
    if (letters >= 3 && !NAME_PARTICLES.includes(w) && !out.includes(w)) out.push(w);
  }
  return out;
}

/** Fingerprints core sends for the person's own name: the full name, then each part (D-17, D-23). */
export function nameFingerprints(key: Buffer, name: string): Fingerprint[] {
  return [
    fingerprint(key, 'PERSON', name),
    ...nameParts(name).map((w) => fingerprint(key, 'PERSON', w)),
  ];
}

/** Final outcomes the SLA metric is recorded for (T-06-02, C2.4). */
export type SlaOutcome = 'parsed' | 'unreadable' | 'infected' | 'stopped';

/**
 * The SLA metric of one document: milliseconds from upload to its final outcome and whether that met
 * the target. Durations and outcome only, never content or identifiers.
 */
export function slaMetric(
  uploadedAt: Date,
  finishedAt: Date,
  outcome: SlaOutcome,
  slaSeconds: number,
): { metric: 'cv_processing_sla'; outcome: SlaOutcome; elapsedMs: number; withinSla: boolean } {
  const elapsedMs = Math.max(0, finishedAt.getTime() - uploadedAt.getTime());
  return {
    metric: 'cv_processing_sla',
    outcome,
    elapsedMs,
    withinSla: outcome !== 'stopped' && elapsedMs <= slaSeconds * 1000,
  };
}

/** Share within the target and the 95th percentile (nearest rank) of a set of measurements. */
export function slaSummary(samples: readonly { elapsedMs: number; withinSla: boolean }[]): {
  count: number;
  withinShare: number;
  p95Ms: number | null;
} {
  if (samples.length === 0) return { count: 0, withinShare: 0, p95Ms: null };
  const sorted = samples.map((s) => s.elapsedMs).sort((a, b) => a - b);
  const rank = Math.ceil(0.95 * sorted.length) - 1;
  return {
    count: samples.length,
    withinShare: samples.filter((s) => s.withinSla).length / samples.length,
    p95Ms: sorted[rank]!,
  };
}
