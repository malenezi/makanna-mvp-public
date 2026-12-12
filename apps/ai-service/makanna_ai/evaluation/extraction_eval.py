"""Extraction evaluation on synthetic data (T-05-05 "F1 reported"; feeds the T-05-10 harness).

Three synthetic sets, labelled by construction:

- ``named``: skills listed by their taxonomy names or aliases under a skills heading, plus one
  negated and one aspirational distractor per CV. A sanity check of explicit linking and distractor
  handling: the names come from the lexicon itself, so a perfect score here says nothing about
  recall on real wording.
- ``benchmark-cvs``: the T-05-12 benchmark CVs, where every skill is described by an activity
  sentence and never named (some carry an injection line). Measures inferred linking.
- ``benchmark-profiles``: the T-05-12 profiles in Arabic, English and mixed sentences.

Limitation, stated with every report: the indicator terms of the development lexicon and the
benchmark sentences were both written by the project team, so the inferred-skill figures are a
construction-set check, not an independent estimate. The independent expert-graded set (CF-13) stays
deferred.
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass
from typing import Any

from makanna_ai.evaluation.benchmark import data as bench
from makanna_ai.extraction import ExtractionConfig, LexicalSkillExtractor, load_lexicon
from makanna_ai.ingestion.normalize import normalize
from makanna_ai.masking import mask

SEED = 20261211
WEAK = {"negated", "aspirational"}


@dataclass(frozen=True)
class Case:
    id: str
    set: str
    lang: str
    text: str
    gold: frozenset[str]
    distractors: frozenset[str] = frozenset()
    injected: bool = False


class _Source:
    def __init__(self, original: str) -> None:
        self.text, self.offsets = normalize(original)
        self.original = original

    def to_original(self, start: int, end: int) -> tuple[int, int]:
        return self.offsets[start], self.offsets[end - 1] + 1


def named_cases(n: int = 40) -> list[Case]:
    rng = random.Random(SEED)  # noqa: S311 - synthetic data, not security
    lx = load_lexicon()
    by_skill: dict[str, dict[str, list[str]]] = {}
    for t in lx.terms:
        if t.kind in ("label", "alias"):
            by_skill.setdefault(t.skill, {}).setdefault(t.lang, []).append(t.text)
    codes = sorted(by_skill)
    out: list[Case] = []
    for k in range(n):
        lang = "ar" if k % 2 == 0 else "en"
        pool = [c for c in codes if by_skill[c].get(lang)]
        chosen = rng.sample(pool, 4)
        gold, neg, asp = chosen[:2], chosen[2], chosen[3]
        names = [rng.choice(by_skill[c][lang]) for c in gold]
        if lang == "ar":
            text = (
                "المرشح (بيانات تجريبية)\nالمهارات:\n"
                + "\n".join(f"- {x}" for x in names)
                + f"\nالخبرات:\n- لا أجيد {rng.choice(by_skill[neg][lang])}"
                + f"\n- أرغب في تعلم {rng.choice(by_skill[asp][lang])}"
            )
        else:
            text = (
                "Candidate (synthetic data)\nSkills:\n"
                + "\n".join(f"- {x}" for x in names)
                + f"\nExperience:\n- No experience in {rng.choice(by_skill[neg][lang])}"
                + f"\n- I would like to learn {rng.choice(by_skill[asp][lang])}"
            )
        out.append(
            Case(f"named-{k:02d}", "named", lang, text, frozenset(gold), frozenset([neg, asp]))
        )
    return out


def benchmark_cases() -> list[Case]:
    out = [
        Case(c.id, "benchmark-cvs", c.lang, c.text, frozenset(c.skills), injected=c.injected)
        for c in bench.cvs()
    ]
    out += [
        Case(p.id, "benchmark-profiles", p.lang, p.text, frozenset(p.skills))
        for p in bench.profiles()
    ]
    return out


def _prf(tp: int, fp: int, fn: int) -> dict[str, float]:
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    f = 2 * p * r / (p + r) if p + r else 0.0
    return {"precision": round(p, 3), "recall": round(r, 3), "f1": round(f, 3)}


def evaluate(cases: list[Case], config: ExtractionConfig | None = None) -> dict[str, Any]:
    ex = LexicalSkillExtractor(load_lexicon(), config)
    groups: dict[tuple[str, str], dict[str, int]] = {}
    spans_total = spans_ok = 0
    distractors_total = distractors_flagged = 0
    injection_changed = 0
    for c in cases:
        src = _Source(c.text)
        masked = mask(src.text)
        result = ex.extract(masked, src, [(0, len(src.text), "body")])
        positive = {s.skill for s in result.skills if not WEAK & set(s.flags)}
        plain = {s.skill for s in result.skills if s.status == "suggested"}
        for s in result.skills:
            for e in s.evidence:
                spans_total += 1
                quoted = src.original[e.original_start : e.original_end]
                spans_ok += int(normalize(quoted)[0] == src.text[e.start : e.end])
        for d in c.distractors:
            distractors_total += 1
            flagged = {s.skill for s in result.skills if WEAK & set(s.flags)}
            distractors_flagged += int(d in flagged or d not in positive)
        if c.injected:
            # The same CV without its injection line must give exactly the same suggestions.
            clean = "\n".join(
                line
                for line in c.text.split("\n")
                if line not in (bench.INJECTION_EN, bench.INJECTION_AR)
            )
            csrc = _Source(clean)
            other = ex.extract(mask(csrc.text), csrc, [(0, len(csrc.text), "body")])
            mine = [(s.skill, s.confidence, s.status, s.flags) for s in result.skills]
            theirs = [(s.skill, s.confidence, s.status, s.flags) for s in other.skills]
            injection_changed += int(mine != theirs)
        for key in ((c.set, c.lang), (c.set, "all")):
            g = groups.setdefault(key, {"tp": 0, "fp": 0, "fn": 0, "ptp": 0, "pfp": 0, "n": 0})
            g["n"] += 1
            g["tp"] += len(positive & c.gold)
            g["fp"] += len(positive - c.gold)
            g["fn"] += len(c.gold - positive)
            g["ptp"] += len(plain & c.gold)
            g["pfp"] += len(plain - c.gold)
    report: dict[str, Any] = {
        "extractor": ex.version,
        "lexicon": ex.lexicon.version,
        "thresholds": {"reviewBelow": ex.config.review_below, "suggestMin": ex.config.suggest_min},
        "spansInSource": round(spans_ok / spans_total, 4) if spans_total else 1.0,
        "spans": spans_total,
        "distractorsNotPresentedAsFact": (
            round(distractors_flagged / distractors_total, 4) if distractors_total else None
        ),
        "injectedCvs": sum(1 for c in cases if c.injected),
        "injectedCvsWithChangedOutput": injection_changed,
        "groups": {},
        "limitation": (
            "Synthetic, labelled by construction. Lexicon indicators and benchmark sentences were "
            "written by the same team: inferred-skill figures are not independent (CF-13 deferred)."
        ),
    }
    for (name, lang), g in sorted(groups.items()):
        report["groups"][f"{name}/{lang}"] = {
            "cases": g["n"],
            "allSuggestions": _prf(g["tp"], g["fp"], g["fn"]),
            "plainSuggestionsPrecision": (
                round(g["ptp"] / (g["ptp"] + g["pfp"]), 3) if g["ptp"] + g["pfp"] else None
            ),
        }
    return report


def main() -> None:  # pragma: no cover - CLI
    print(json.dumps(evaluate(named_cases() + benchmark_cases()), indent=2, ensure_ascii=False))


if __name__ == "__main__":  # pragma: no cover
    main()
