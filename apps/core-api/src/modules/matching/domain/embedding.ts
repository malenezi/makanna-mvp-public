import { createHash } from 'node:crypto';

/**
 * T-05-07 (A04): the embedding contract between core and the AI service, shared by the modules that
 * own a subject (candidates, vacancies). Core releases labels, never free text it did not mask itself;
 * the AI service returns one unit vector with the model that made it and the hash of the input it was
 * given, so a vector made from an older input is refused.
 */

/** Size of the vector columns (migration 0017): both Gate 1 candidates and the stand-in. */
export const EMBEDDING_DIMENSIONS = 1024;

export type EmbeddingSegmentKind = 'skill' | 'occupation' | 'title';

export interface EmbeddingSegment {
  kind: EmbeddingSegmentKind;
  ar: string;
  en: string;
}

export interface EmbeddingInput {
  subjectType: 'candidate' | 'vacancy';
  subjectId: string;
  inputHash: string;
  segments: EmbeddingSegment[];
}

export interface EmbeddingBody {
  inputHash: string;
  model: string;
  modelVersion: string;
  provider: string;
  inputFormat: string;
  maskingVersion: string;
  dimensions: number;
  vector: number[];
}

/** Order-independent: the same labels in any order give the same hash (and the same vector). */
export function embeddingInputHash(segments: EmbeddingSegment[]): string {
  const canonical = segments
    .map((s) => [s.kind, s.ar, s.en] as const)
    .sort((a, b) => (a.join('\u001f') < b.join('\u001f') ? -1 : 1));
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9._/@+-]{0,199}$/;

/** Problems with a returned embedding (empty when valid). Values are never echoed back. */
export function validateEmbedding(body: unknown, expectedHash: string): string[] {
  const problems: string[] = [];
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return ['body: object'];
  const b = body as Record<string, unknown>;
  if (b.inputHash !== expectedHash) problems.push('inputHash: does not match the current input');
  for (const k of ['model', 'modelVersion', 'provider', 'inputFormat', 'maskingVersion'])
    if (typeof b[k] !== 'string' || !NAME.test(b[k] as string)) problems.push(`${k}: name`);
  if (b.dimensions !== EMBEDDING_DIMENSIONS) problems.push('dimensions: 1024');
  const v = b.vector;
  if (!Array.isArray(v) || v.length !== EMBEDDING_DIMENSIONS) problems.push('vector: 1024 numbers');
  else if (!v.every((x) => typeof x === 'number' && Number.isFinite(x)))
    problems.push('vector: finite numbers');
  else {
    const norm = Math.sqrt(v.reduce((s: number, x: number) => s + x * x, 0));
    if (Math.abs(norm - 1) > 0.01) problems.push('vector: unit length');
  }
  return problems;
}

/** pgvector text form. */
export function vectorLiteral(v: number[]): string {
  return `[${v.join(',')}]`;
}
