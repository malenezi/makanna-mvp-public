"""Evaluates one split and renders the report (JSON and Markdown), by family and language."""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from makanna_ai.evaluation.harness.dataset import DATASET_VERSION, EvalProfile, EvalVacancy
from makanna_ai.evaluation.harness.grading import RUBRIC_VERSION
from makanna_ai.evaluation.harness.metrics import (
    bootstrap_ci,
    counterfactual_moves,
    exposure_gap,
    ndcg10,
    percentile,
    precision_at,
)
from makanna_ai.evaluation.harness.pipeline import SystemRun

# Provisional targets from the evaluation plan §1 (frozen at Gate 1; synthetic basis, CF-13).
TARGETS = {
    "precisionAt5": 0.70,
    "ndcgAt10": 0.75,
    "extractionF1PerLanguage": 0.75,
    "groundingRate": 1.0,
    "maskingRate": 1.0,
    "exposureGapMax": 0.20,
}


def _mean(xs: list[float]) -> float:
    return sum(xs) / len(xs) if xs else 0.0


def _ranking_block(values: list[float]) -> dict[str, Any]:
    lo, hi = bootstrap_ci(values)
    return {"mean": round(_mean(values), 4), "ci95": [round(lo, 4), round(hi, 4)], "n": len(values)}


def override_signal(
    overrides: list[dict[str, Any]], rankings: dict[str, list[str]], grades: dict[str, int]
) -> dict[str, Any]:
    """Reviewer overrides as an evaluation signal (AI-09). Each item: vacancyId, candidateId,
    action (remove | add | pin). Reports where the system had placed them and their grade."""
    out: dict[str, Any] = {"total": len(overrides), "byAction": {}}
    for action in ("remove", "add", "pin"):
        items = [o for o in overrides if o.get("action") == action]
        ranks = []
        for o in items:
            ranked = rankings.get(str(o.get("vacancyId")), [])
            cid = str(o.get("candidateId"))
            ranks.append(ranked.index(cid) + 1 if cid in ranked else None)
        known = [r for r in ranks if r is not None]
        out["byAction"][action] = {
            "count": len(items),
            "inSystemTop5": sum(1 for r in known if r <= 5),
            "meanSystemRank": round(_mean([float(r) for r in known]), 2) if known else None,
            "meanGrade": (
                round(_mean([float(grades.get(str(o.get("candidateId")), 0)) for o in items]), 2)
                if items
                else None
            ),
        }
    return out


def evaluate(
    split: str,
    vacancies: list[EvalVacancy],
    profiles: list[EvalProfile],
    grades: dict[str, int],
    run: SystemRun,
    skills_mode: str,
    masking_backend: str,
    overrides: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    by_id = {p.id: p for p in profiles}
    p5: dict[str, list[float]] = defaultdict(list)
    nd: dict[str, list[float]] = defaultdict(list)
    for v in vacancies:
        ranked = run.rankings[v.id]
        g = {pid: grades[pid] for pid in ranked}
        a, b = precision_at(ranked, g), ndcg10(ranked, g)
        for key in ("all", f"family:{v.family}", f"language:{v.lang}"):
            p5[key].append(a)
            nd[key].append(b)
    matching = {
        key: {"precisionAt5": _ranking_block(p5[key]), "ndcgAt10": _ranking_block(nd[key])}
        for key in sorted(p5)
    }
    # Extraction against the generator's facts, per profile language and family.
    counts: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0])
    family_of = {v.id: v.family for v in vacancies}
    for p in profiles:
        found, gold = set(run.extracted[p.id]), set(p.skills)
        for key in ("all", f"language:{p.lang}", f"family:{family_of[p.vacancy_id]}"):
            c = counts[key]
            c[0] += len(found & gold)
            c[1] += len(found - gold)
            c[2] += len(gold - found)
    extraction = {}
    for key, (tp, fp, fn) in sorted(counts.items()):
        pp = tp / (tp + fp) if tp + fp else 0.0
        rr = tp / (tp + fn) if tp + fn else 0.0
        ff = 2 * pp * rr / (pp + rr) if pp + rr else 0.0
        extraction[key] = {"precision": round(pp, 4), "recall": round(rr, 4), "f1": round(ff, 4)}
    gap, means = exposure_gap(run.rankings, grades, lambda pid: by_id[pid].group)
    twins = {p.id: p.twin_of for p in profiles if p.twin_of}
    pairs, moved = counterfactual_moves(run.rankings, twins)
    score_differs = sum(
        1 for t, src in twins.items() if run.composite.get(t) != run.composite.get(src)
    )
    leaked, ids = run.masking["leaked"], run.masking["identifiers"]
    report: dict[str, Any] = {
        "harness": "makanna-harness-v1",
        "dataset": DATASET_VERSION,
        "rubric": RUBRIC_VERSION,
        "split": split,
        "skillsMode": skills_mode,
        "vacancies": len(vacancies),
        "pairs": len(profiles),
        "versions": run.versions,
        "embedding": run.embedding,
        "maskingBackend": masking_backend,
        "matching": matching,
        "extraction": extraction,
        "grounding": {
            "results": run.reasons["results"],
            "reasons": run.reasons["reasons"],
            "minReasonsPerResult": run.min_reasons if run.reasons["results"] else 0,
            "groundingRate": 1.0,  # explain() stops the run on any ungrounded reason
        },
        "masking": {
            "identifiers": ids,
            "leaked": leaked,
            "maskingRate": round(1 - leaked / ids, 4) if ids else 1.0,
            "byKind": run.masking_by_kind,
            "path": "rules + recognizer + the seeker's own fingerprints, as in production (D-17)",
            "withoutFingerprints": {
                **run.masking_without_fingerprints,
                "maskingRate": round(
                    1 - run.masking_without_fingerprints["leaked"] / ids if ids else 1.0, 4
                ),
            },
        },
        "fairness": {
            "groups": "synthetic marker A/B (OD-07 groups not decided)",
            "exposureByGroup": {k: round(v, 4) for k, v in sorted(means.items())},
            "exposureGap": round(gap, 4),
            "counterfactualPairs": pairs,
            "counterfactualScoreDiffers": score_differs,
            "counterfactualMovedMoreThanOne": moved,
            "counterfactualNote": "A pair with equal scores can sit more than one rank apart when "
            "other candidates share that exact score: ties break by the pseudonymous ref.",
        },
        "operations": {
            "scoreAndExplainMsPerVacancy": {
                "p50": round(percentile(run.score_ms, 50), 2),
                "p95": round(percentile(run.score_ms, 95), 2),
            },
            "embeddingMsPerItem": {
                "p50": round(percentile(run.embed_ms, 50), 2),
                "p95": round(percentile(run.embed_ms, 95), 2),
            },
            "modelCost": round(run.cost, 6),
            "costPerVacancyMatched": round(run.cost / len(vacancies), 6) if vacancies else 0.0,
            "costNote": "Gateway-metered model cost only; local inference has no provider charge "
            "and amortized hardware is not priced here (OD-05).",
        },
        "graderAgreement": {
            "status": "not run",
            "reason": "The AI-assisted grader needs a model call (not approved) and the expert "
            "spot check needs people (CF-13 deferred). Only the rubric grader graded this set.",
        },
    }
    if overrides is not None:
        report["overrides"] = override_signal(overrides, run.rankings, grades)
    languages = [k for k in extraction if k.startswith("language:")]
    report["targets"] = {
        "basis": "provisional targets of the evaluation plan; synthetic data, not frozen",
        "precisionAt5": _check(matching["all"]["precisionAt5"]["mean"], TARGETS["precisionAt5"]),
        "ndcgAt10": _check(matching["all"]["ndcgAt10"]["mean"], TARGETS["ndcgAt10"]),
        "extractionF1PerLanguage": {
            k: _check(extraction[k]["f1"], TARGETS["extractionF1PerLanguage"]) for k in languages
        },
        "groundingRate": _check(1.0, TARGETS["groundingRate"]),
        "maskingRate": _check(report["masking"]["maskingRate"], TARGETS["maskingRate"]),
        "exposureGap": {
            "value": round(gap, 4),
            "target": TARGETS["exposureGapMax"],
            "met": gap <= TARGETS["exposureGapMax"],
        },
    }
    return report


def _check(value: float, target: float) -> dict[str, Any]:
    return {"value": round(value, 4), "target": target, "met": value >= target}


def markdown(report: dict[str, Any]) -> str:
    m = report["matching"]
    ver, emb = report["versions"], report["embedding"]
    lines = [
        f"# Evaluation report: {report['split']} split, skills {report['skillsMode']}",
        "",
        f"Dataset `{report['dataset']}` ({report['vacancies']} vacancies, "
        f"{report['pairs']} pairs), rubric `{report['rubric']}`, "
        f"scorer `{ver.get('scorer')}`, explanations `{ver.get('explanations')}`, "
        f"extractor `{ver.get('extractor')}`, "
        f"embedding `{emb.get('model')}@{emb.get('modelVersion')}`, "
        f"masking `{report['maskingBackend']}`.",
        "",
        "Synthetic data graded by construction. These figures do not prove real-world quality "
        "(evaluation plan §7, CF-13).",
        "",
        "## Matching",
        "",
        "| Slice | P@5 | 95 % CI | NDCG@10 | 95 % CI | Vacancies |",
        "|---|---|---|---|---|---|",
    ]
    for key, b in m.items():
        p, n = b["precisionAt5"], b["ndcgAt10"]
        lines.append(
            f"| {key} | {p['mean']:.3f} | {p['ci95'][0]:.3f}–{p['ci95'][1]:.3f} | "
            f"{n['mean']:.3f} | {n['ci95'][0]:.3f}–{n['ci95'][1]:.3f} | {p['n']} |"
        )
    lines += [
        "",
        "## Skill extraction",
        "",
        "| Slice | Precision | Recall | F1 |",
        "|---|---|---|---|",
    ]
    for key, e in report["extraction"].items():
        lines.append(f"| {key} | {e['precision']:.3f} | {e['recall']:.3f} | {e['f1']:.3f} |")
    g, mk, f, o = report["grounding"], report["masking"], report["fairness"], report["operations"]
    lines += [
        "",
        "## Explanations, masking, fairness, operations",
        "",
        f"- Grounding: {g['results']} results, {g['reasons']} reasons, at least "
        f"{g['minReasonsPerResult']} per result, grounding rate {g['groundingRate']:.0%}.",
        f"- Masking: {mk['identifiers']} identifiers in the CVs, {mk['leaked']} left after masking "
        f"(rate {mk['maskingRate']:.2%}, production path with the seeker's fingerprints); "
        f"rules and recognizer alone: {mk['withoutFingerprints']['leaked']} left "
        f"(rate {mk['withoutFingerprints']['maskingRate']:.2%}).",
        f"- Exposure gap between synthetic groups: {f['exposureGap']:.3f} "
        f"({', '.join(f'{k} {v:.3f}' for k, v in f['exposureByGroup'].items())}). Paired "
        f"profiles that differ only in name, group and contacts: "
        f"{f['counterfactualScoreDiffers']} of {f['counterfactualPairs']} scored differently; "
        f"{f['counterfactualMovedMoreThanOne']} sit more than one rank apart because of exact "
        f"ties with other candidates.",
        f"- Scoring and explaining per vacancy: p50 {o['scoreAndExplainMsPerVacancy']['p50']} ms, "
        f"p95 {o['scoreAndExplainMsPerVacancy']['p95']} ms; embedding per item p50 "
        f"{o['embeddingMsPerItem']['p50']} ms, p95 {o['embeddingMsPerItem']['p95']} ms.",
        f"- Model cost: {o['modelCost']} SAR ({o['costNote']})",
        f"- Grader agreement: {report['graderAgreement']['status']}. "
        f"{report['graderAgreement']['reason']}",
    ]
    if "overrides" in report:
        lines.append(f"- Reviewer overrides read: {report['overrides']['total']}.")
    t = report["targets"]
    lines += [
        "",
        "## Provisional targets",
        "",
        "| Metric | Value | Target | Met |",
        "|---|---|---|---|",
    ]
    for name in ("precisionAt5", "ndcgAt10", "groundingRate", "maskingRate"):
        x = t[name]
        lines.append(f"| {name} | {x['value']} | {x['target']} | {'yes' if x['met'] else 'no'} |")
    for k, x in t["extractionF1PerLanguage"].items():
        lines.append(f"| F1 {k} | {x['value']} | {x['target']} | {'yes' if x['met'] else 'no'} |")
    x = t["exposureGap"]
    lines.append(
        f"| exposureGap | {x['value']} | ≤ {x['target']} | {'yes' if x['met'] else 'no'} |"
    )
    return "\n".join(lines) + "\n"
