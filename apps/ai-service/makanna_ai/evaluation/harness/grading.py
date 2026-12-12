"""Rubric grader G-R (annotation guidelines §1, v0.1) and agreement statistics.

The grade reads only the generator's facts about the pair (skills, years, languages,
qualification) and never a name, group marker or contact detail (tie-breaker 4).
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from makanna_ai.evaluation.harness.dataset import EvalProfile, EvalVacancy

RUBRIC_VERSION = "rubric-v0.1"


def grade(v: EvalVacancy, p: EvalProfile) -> int:
    held = set(p.skills)
    missing = [s for s in v.required if s not in held]
    langs = dict(p.languages)
    languages_met = all(langs.get(code, -1) >= rank for code, rank in v.languages)
    qualification_met = v.qualification_rank is None or p.qualification_rank >= v.qualification_rank
    if not languages_met or not qualification_met or len(missing) >= 2:
        return 0
    if len(missing) == 1:
        return 1
    short = v.experience_min - p.experience_years
    preferred = (len(held & set(v.preferred)) / len(v.preferred)) if v.preferred else 1.0
    if short <= 0 and preferred >= 0.5:
        return 3
    if short <= 1:
        return 2
    return 1


def weighted_kappa(a: Sequence[int], b: Sequence[int], categories: int = 4) -> float:
    """Linear-weighted Cohen's kappa between two graders on the same items."""
    if len(a) != len(b) or not a:
        raise ValueError("KAPPA_INPUT")
    n = len(a)
    k = categories
    observed = [[0.0] * k for _ in range(k)]
    for x, y in zip(a, b, strict=True):
        observed[x][y] += 1 / n
    row = [sum(observed[i]) for i in range(k)]
    col = [sum(observed[i][j] for i in range(k)) for j in range(k)]
    weight = [[abs(i - j) / (k - 1) for j in range(k)] for i in range(k)]
    disagree = sum(weight[i][j] * observed[i][j] for i in range(k) for j in range(k))
    chance = sum(weight[i][j] * row[i] * col[j] for i in range(k) for j in range(k))
    return 1.0 - disagree / chance if chance else 1.0
