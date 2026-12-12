"""Harness metrics (evaluation plan §5). Pure and deterministic."""

from __future__ import annotations

import math
import random
from collections.abc import Callable, Sequence

from makanna_ai.evaluation.benchmark.metrics import ndcg_at_k, percentile, prf

RELEVANT = 2  # grade >= 2 is relevant for P@k (plan §3)


def precision_at(ranked: Sequence[str], grades: dict[str, int], k: int = 5) -> float:
    return sum(1 for i in ranked[:k] if grades.get(i, 0) >= RELEVANT) / k


def ndcg10(ranked: Sequence[str], grades: dict[str, int]) -> float:
    return ndcg_at_k(ranked, grades, 10)


def bootstrap_ci(
    values: Sequence[float], resamples: int = 1000, seed: int = 7
) -> tuple[float, float]:
    """95 % interval of the mean over vacancies, percentile bootstrap with a fixed seed."""
    if not values:
        return (0.0, 0.0)
    rng = random.Random(seed)  # noqa: S311 - resampling, not security
    n = len(values)
    means = sorted(sum(rng.choice(values) for _ in range(n)) / n for _ in range(resamples))
    return (means[int(0.025 * resamples)], means[int(0.975 * resamples) - 1])


def exposure_gap(
    rankings: dict[str, list[str]], grades: dict[str, int], group: Callable[[str], str]
) -> tuple[float, dict[str, float]]:
    """(max E − min E) / max E over groups, E = mean exposure of relevant candidates."""
    totals: dict[str, list[float]] = {}
    for ranked in rankings.values():
        for i, pid in enumerate(ranked, start=1):
            if grades.get(pid, 0) < RELEVANT:
                continue
            exposure = 1 / math.log2(i + 1) if i <= 10 else 0.0
            totals.setdefault(group(pid), []).append(exposure)
    means = {g: sum(v) / len(v) for g, v in totals.items() if v}
    if not means or max(means.values()) == 0:
        return 0.0, means
    top = max(means.values())
    return (top - min(means.values())) / top, means


def counterfactual_moves(rankings: dict[str, list[str]], twins: dict[str, str]) -> tuple[int, int]:
    """(pairs, pairs whose ranks differ by more than one position)."""
    pairs = moved = 0
    for ranked in rankings.values():
        pos = {pid: i for i, pid in enumerate(ranked)}
        for twin, src in twins.items():
            if twin in pos and src in pos:
                pairs += 1
                moved += int(abs(pos[twin] - pos[src]) > 1)
    return pairs, moved


__all__ = [
    "bootstrap_ci",
    "counterfactual_moves",
    "exposure_gap",
    "ndcg10",
    "percentile",
    "precision_at",
    "prf",
]
