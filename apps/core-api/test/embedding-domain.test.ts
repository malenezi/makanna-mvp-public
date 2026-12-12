import { describe, expect, it } from 'vitest';
import {
  EMBEDDING_DIMENSIONS,
  type EmbeddingSegment,
  embeddingInputHash,
  validateEmbedding,
  vectorLiteral,
} from '../src/modules/matching';

const segs: EmbeddingSegment[] = [
  { kind: 'skill', ar: 'التسويات البنكية', en: 'Bank reconciliation' },
  { kind: 'skill', ar: 'دفتر الأستاذ العام', en: 'General ledger' },
  { kind: 'occupation', ar: 'محاسب', en: 'Accountant' },
];
const unit = (i = 0) => {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  v[i] = 1;
  return v;
};
const body = (over: Record<string, unknown> = {}) => ({
  inputHash: embeddingInputHash(segs),
  model: 'BAAI/bge-m3',
  modelVersion: '5617a9f61b028005a4858fdac845db406aefb181',
  provider: 'local-onnx',
  inputFormat: 'embedding-input-v1',
  maskingVersion: 'rules-v2',
  dimensions: 1024,
  vector: unit(),
  ...over,
});

describe('embedding contract (T-05-07, A04)', () => {
  it('hashes the input independently of order, and changes with any label', () => {
    const h = embeddingInputHash(segs);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(embeddingInputHash([...segs].reverse())).toBe(h);
    expect(embeddingInputHash(segs.slice(1))).not.toBe(h);
    expect(embeddingInputHash([{ ...segs[0]!, kind: 'title' }, ...segs.slice(1)])).not.toBe(h);
  });

  it('accepts a unit vector of 1024 numbers made from the current input', () => {
    expect(validateEmbedding(body(), embeddingInputHash(segs))).toEqual([]);
  });

  it('refuses a vector made from another input, without echoing values', () => {
    const p = validateEmbedding(body({ inputHash: 'a'.repeat(64) }), embeddingInputHash(segs));
    expect(p).toEqual(['inputHash: does not match the current input']);
  });

  it('refuses wrong sizes, non-finite numbers, non-unit vectors and odd names', () => {
    const h = embeddingInputHash(segs);
    expect(validateEmbedding(body({ dimensions: 768 }), h)).toContain('dimensions: 1024');
    expect(validateEmbedding(body({ vector: unit().slice(1) }), h)).toContain(
      'vector: 1024 numbers',
    );
    const nan = unit();
    nan[3] = Number.NaN;
    expect(validateEmbedding(body({ vector: nan }), h)).toContain('vector: finite numbers');
    expect(validateEmbedding(body({ vector: unit().map((x) => x * 2) }), h)).toContain(
      'vector: unit length',
    );
    expect(validateEmbedding(body({ model: 'bad model; drop' }), h)).toContain('model: name');
    expect(validateEmbedding(null, h)).toEqual(['body: object']);
    expect(validateEmbedding([], h)).toEqual(['body: object']);
  });

  it('writes the pgvector text form', () => {
    expect(vectorLiteral([0.5, -0.25, 1e-7])).toBe('[0.5,-0.25,1e-7]');
  });
});
