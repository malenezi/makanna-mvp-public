import { describe, expect, it } from 'vitest';
import { slaMetric, slaSummary } from '../src/modules/candidates/domain/cv-processing';

const at = (s: number) => new Date(Date.UTC(2026, 11, 12, 9, 0, s));

describe('CV processing SLA metric (T-06-02, C2.4)', () => {
  it('measures upload to final outcome against the target, durations only', () => {
    expect(slaMetric(at(0), at(42), 'parsed', 60)).toEqual({
      metric: 'cv_processing_sla',
      outcome: 'parsed',
      elapsedMs: 42_000,
      withinSla: true,
    });
    expect(slaMetric(at(0), at(60), 'unreadable', 60).withinSla).toBe(true);
    expect(slaMetric(at(0), at(61), 'parsed', 60).withinSla).toBe(false);
  });
  it('a stopped document never counts as within the target, and clocks never go negative', () => {
    expect(slaMetric(at(0), at(5), 'stopped', 60).withinSla).toBe(false);
    expect(slaMetric(at(10), at(5), 'parsed', 60).elapsedMs).toBe(0);
  });
  it('summarises the share within target and the nearest-rank p95', () => {
    const samples = Array.from({ length: 20 }, (_, i) => slaMetric(at(0), at(i * 5), 'parsed', 60));
    expect(slaSummary(samples)).toEqual({ count: 20, withinShare: 13 / 20, p95Ms: 90_000 });
    expect(slaSummary([])).toEqual({ count: 0, withinShare: 0, p95Ms: null });
  });
});
