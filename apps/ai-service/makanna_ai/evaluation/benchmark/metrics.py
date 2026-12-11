"""Metric functions for the benchmark. Pure, deterministic, unit-tested."""

from __future__ import annotations

import math
from collections.abc import Sequence


def cosine(a: Sequence[float], b: Sequence[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


def rank_of(target: str, ranked: Sequence[str]) -> int:
    """1-based rank of target in ranked ids; len+1 when absent."""
    return ranked.index(target) + 1 if target in ranked else len(ranked) + 1


def mrr(ranks: Sequence[int]) -> float:
    return sum(1.0 / r for r in ranks) / len(ranks) if ranks else 0.0


def recall_at_k(ranked: Sequence[str], relevant: set[str], k: int) -> float:
    if not relevant:
        return 0.0
    return len(set(ranked[:k]) & relevant) / len(relevant)


def ndcg_at_k(ranked: Sequence[str], grades: dict[str, int], k: int) -> float:
    def dcg(ids: Sequence[str]) -> float:
        return sum(
            (float(2 ** grades.get(i, 0)) - 1) / math.log2(n + 2) for n, i in enumerate(ids[:k])
        )

    ideal = sorted(grades, key=lambda i: -grades[i])
    best = dcg(ideal)
    return dcg(ranked) / best if best else 0.0


def prf(predicted: set[str], gold: set[str]) -> tuple[float, float, float]:
    tp = len(predicted & gold)
    p = tp / len(predicted) if predicted else (1.0 if not gold else 0.0)
    r = tp / len(gold) if gold else 1.0
    f = 2 * p * r / (p + r) if p + r else 0.0
    return p, r, f


def percentile(values: Sequence[float], q: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = min(len(s) - 1, max(0, math.ceil(q / 100 * len(s)) - 1))
    return s[idx]
