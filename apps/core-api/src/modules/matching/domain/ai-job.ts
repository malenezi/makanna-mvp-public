/**
 * AI jobs between core-api and the AI service (T-05-01). Pure rules, no framework. Core owns the job: it
 * creates the id, dispatches with that id as the Idempotency-Key and accepts exactly one result.
 */
export const AI_JOB_TYPES = [
  'process_cv',
  'extract_vacancy',
  'embed_profile',
  'embed_vacancy',
  'embed_skills',
  'match_vacancy',
] as const;
export type AiJobType = (typeof AI_JOB_TYPES)[number];
export const isAiJobType = (t: unknown): t is AiJobType =>
  (AI_JOB_TYPES as readonly unknown[]).includes(t);

export type AiJobStatus = 'queued' | 'dispatched' | 'succeeded' | 'failed' | 'cancelled';

export interface AiJobResult {
  jobId: string;
  type: AiJobType;
  status: 'succeeded' | 'failed';
  /** Structured output only: never CV text, never identifiers. */
  result?: Record<string, unknown>;
  errorCode?: string;
  /** Model, extractor, prompt and scoring versions that produced the result (BR-08, AI-06). */
  versions: Record<string, string>;
}

const CODE = /^[A-Z][A-Z0-9_]{1,40}$/;

/**
 * Codes with which the AI service's gateway stops a model call for cost (privacy gap 6): the monthly or
 * per-request cap is reached, or the durable meter cannot be trusted. The job fails closed and is not
 * retried automatically; core records an operator alert. What happens next (wait for the next month,
 * re-request after a reviewed cap change, notify a reviewer) is an open decision, not built here.
 */
export const COST_LIMIT_CODES: readonly string[] = ['COST_CAP_REACHED', 'METER_UNAVAILABLE'];
export const isCostLimit = (code: string | null | undefined): boolean =>
  typeof code === 'string' && COST_LIMIT_CODES.includes(code);
// camelCase and dotted keys as the AI service sends them (`scanTrust`, `modelCalls`, `model.extraction`).
const VERSION_KEY = /^[a-zA-Z][a-zA-Z0-9_.]{0,59}$/;
const MAX_VERSION_KEYS = 40;

/** Validates a result body before anything is stored. Returns the problems, empty when valid. */
export function validateResult(jobId: string, body: unknown): string[] {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return ['body must be an object'];
  const b = body as Partial<AiJobResult>;
  const out: string[] = [];
  if (b.jobId !== jobId) out.push('jobId must match the path');
  if (!isAiJobType(b.type)) out.push('type is invalid');
  if (b.status !== 'succeeded' && b.status !== 'failed')
    out.push('status must be succeeded or failed');
  if (
    b.status === 'succeeded' &&
    (!b.result || typeof b.result !== 'object' || Array.isArray(b.result))
  )
    out.push('a succeeded job needs a result object');
  if (b.status === 'failed' && (typeof b.errorCode !== 'string' || !CODE.test(b.errorCode)))
    out.push('a failed job needs an errorCode');
  if (!b.versions || typeof b.versions !== 'object' || Array.isArray(b.versions))
    out.push('versions must be an object');
  else if (Object.keys(b.versions).length > MAX_VERSION_KEYS)
    out.push('versions has too many keys');
  else
    for (const [k, v] of Object.entries(b.versions))
      if (!VERSION_KEY.test(k) || typeof v !== 'string' || v.length === 0 || v.length > 120)
        out.push(`versions.${k} is invalid`);
  return out;
}

/** A result is accepted only for a job that was dispatched; a repeat of the same body is acknowledged. */
export function acceptance(
  status: AiJobStatus,
  storedHash: string | null,
  incomingHash: string,
): 'accept' | 'repeat' | 'conflict' {
  if (status === 'dispatched') return 'accept';
  if ((status === 'succeeded' || status === 'failed') && storedHash === incomingHash)
    return 'repeat';
  return 'conflict';
}
