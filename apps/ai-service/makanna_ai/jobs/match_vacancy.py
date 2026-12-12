"""The ``match_vacancy`` stage (A05, T-05-08, C4.1).

Core evaluates and logs the eligibility filters, recalls the nearest profiles with the HNSW
index and releases, on a signed call, a pseudonymous candidate list with allow-listed features
only. This stage scores and ranks it with the deterministic composite scorer, explains every result
with at least three grounded reasons from the bilingual templates (A06, T-05-09) and returns the
result with the input hash and the scorer, scoring configuration and template versions. No model
ranks (BR-03); optional phrasing is off unless a gateway phraser is passed in.
"""

from __future__ import annotations

from typing import Any

from makanna_ai.explanations.grounding import validate
from makanna_ai.explanations.phrasing import Phraser, apply_phrasing
from makanna_ai.explanations.reasons import Context, build_reasons
from makanna_ai.explanations.templates import TEMPLATE_VERSION
from makanna_ai.jobs.core_client import CoreRefusedError, CoreUnavailableError, MatchCoreClient
from makanna_ai.jobs.runner import Handler, HandlerOutput, StageError, current_job_id
from makanna_ai.matching.features import FeatureNotAllowedError
from makanna_ai.matching.scorer import SCORER_VERSION, score

INPUT_FORMAT = "match-input-v1"
MAX_LABEL = 200


def _labels(raw: Any) -> dict[str, dict[str, str]]:
    if raw is None:
        return {}
    if not isinstance(raw, dict) or len(raw) > 2000:
        raise FeatureNotAllowedError("INPUT_INVALID")
    out: dict[str, dict[str, str]] = {}
    for code, names in raw.items():
        if not isinstance(names, dict) or set(names) - {"ar", "en"}:
            raise FeatureNotAllowedError("INPUT_INVALID")
        if not all(isinstance(v, str) and 0 < len(v) <= MAX_LABEL for v in names.values()):
            raise FeatureNotAllowedError("INPUT_INVALID")
        out[str(code)] = dict(names)
    return out


def context(match_input: dict[str, Any]) -> Context:
    vacancy = match_input["vacancy"]
    labels = match_input.get("labels") or {}
    if not isinstance(labels, dict) or set(labels) - {"skills", "languages"}:
        raise FeatureNotAllowedError("INPUT_INVALID")
    return Context(
        required=frozenset(vacancy["required"]),
        preferred=frozenset(vacancy.get("preferred") or []),
        experience_min=vacancy.get("experienceMin") or None,
        qualification_rank=vacancy.get("qualificationRank"),
        languages={str(x["code"]): int(x["rank"]) for x in (vacancy.get("languages") or [])},
        similarity={
            str(k): {str(s): float(x) for s, x in v.items()}
            for k, v in (match_input.get("skillSimilarity") or {}).items()
        },
        related_threshold=float(match_input["config"]["relatedSkillThreshold"]),
        skill_labels=_labels(labels.get("skills")),
        language_labels=_labels(labels.get("languages")),
    )


def explain(
    match_input: dict[str, Any], out: dict[str, Any], phraser: Phraser | None = None
) -> int:
    """Adds grounded reasons to every result. Returns the number of refused phrasings."""
    ctx = context(match_input)
    by_ref = {c["ref"]: c for c in match_input["candidates"]}
    refused = 0
    for row in out["results"]:
        candidate = by_ref[row["ref"]]
        reasons = build_reasons(candidate, row, ctx)
        if validate(reasons, candidate, row, ctx):
            raise StageError("EXPLANATION_UNGROUNDED")
        reasons, n = apply_phrasing(reasons, phraser, ctx)
        refused += n
        if validate(reasons, candidate, row, ctx):
            raise StageError("EXPLANATION_UNGROUNDED")
        row["reasons"] = reasons
    out["explanations"] = TEMPLATE_VERSION
    return refused


def build_match_vacancy(core: MatchCoreClient, phraser: Phraser | None = None) -> Handler:
    def handle(payload: dict[str, Any]) -> HandlerOutput:
        job_id = current_job_id.get()
        if job_id is None:
            raise StageError("NO_JOB")
        try:
            match_input = core.match_input(job_id)
        except CoreRefusedError:
            raise StageError("MATCHING_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("INPUT_UNAVAILABLE") from None
        if match_input.get("inputFormat") != INPUT_FORMAT:
            raise StageError("INPUT_FORMAT_UNSUPPORTED")
        if match_input.get("vacancyId") != payload.get("subjectId"):
            raise StageError("MATCHING_NOT_ALLOWED")
        try:
            out = score(match_input)
            refused = explain(match_input, out, phraser)
        except FeatureNotAllowedError as e:
            raise StageError(e.code) from None
        except (KeyError, TypeError, ValueError, AttributeError):
            raise StageError("INPUT_INVALID") from None
        try:
            core.put_match_results(job_id, out)
        except CoreRefusedError:
            raise StageError("MATCHING_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("RESULTS_UNAVAILABLE") from None
        results = out["results"]
        versions = {
            "service": "makanna-ai-0.0.0",
            "scorer": SCORER_VERSION,
            "scoringConfig": out["configVersion"],
            "inputFormat": INPUT_FORMAT,
            "explanations": TEMPLATE_VERSION,
            "embeddingModel": str(match_input.get("embedding", {}).get("model", "")),
            "embeddingModelVersion": str(match_input.get("embedding", {}).get("modelVersion", "")),
        }
        result = {
            "outcome": "scored",
            "candidates": len(results),
            "belowThreshold": sum(1 for r in results if r["belowThreshold"]),
            "inputHash": out["inputHash"],
            "phrasingRefused": refused,
        }
        return HandlerOutput(result, versions)

    return handle
