"""The ``embed_profile``, ``embed_vacancy`` and ``embed_skills`` stages (A04, T-05-07, C4.1).

Core releases, on a signed call, only reference-data labels and the vacancy title: a seeker's
confirmed skills, or a vacancy's employer-confirmed skills, occupation and title. No CV text, no
profile free text and no identifier is ever an input. The title is masked like any other text, and
the gateway re-verifies the whole input before the model sees it.

One vector per subject goes back to core with the model id and revision and the input hash core
sent: core refuses it if the input changed or consent was withdrawn meanwhile. The job result
carries the model, dimensions and counts only, never the vector or the text.
"""

from __future__ import annotations

from typing import Any

from makanna_ai.gateway import GatewayRefusal, ModelGateway
from makanna_ai.jobs.core_client import (
    MAX_SKILL_PAGE_ITEMS,
    CoreRefusedError,
    CoreUnavailableError,
    EmbeddingCoreClient,
    EmbeddingInput,
    SkillEmbeddingCoreClient,
    SkillItem,
)
from makanna_ai.jobs.runner import Handler, HandlerOutput, StageError, current_job_id
from makanna_ai.masking import MASKING_VERSION, MaskingError
from makanna_ai.masking.detectors import Recognizer, mask

# Version of the text layout below: a change re-embeds everything (recorded with every vector).
INPUT_FORMAT = "embedding-input-v1"
SKILL_INPUT_FORMAT = "skill-input-v1"
MAX_SKILL_PAGES = 200  # 12,800 skills: far above any taxonomy version in sight
MAX_SEGMENTS = 120
MAX_SEGMENT_CHARS = 200
# Route name (core module) -> subject type core reports for it.
SUBJECTS = {"profile": "candidate", "vacancy": "vacancy"}


def compose(source: EmbeddingInput, title: str | None) -> str:
    """Deterministic text for one subject: Arabic and English labels of the occupation and skills
    (sorted, so the order skills were added in never changes the vector), then the masked title."""
    lines: list[str] = []
    occupations = [s for s in source.segments if s.kind == "occupation"]
    skills = sorted((s for s in source.segments if s.kind == "skill"), key=lambda s: (s.en, s.ar))
    for o in occupations:
        lines.append(f"المهنة: {o.ar}" if o.ar else "")
        lines.append(f"Occupation: {o.en}" if o.en else "")
    if skills:
        lines.append("المهارات: " + "، ".join(s.ar for s in skills if s.ar))
        lines.append("Skills: " + ", ".join(s.en for s in skills if s.en))
    if title:
        lines.append(title)
    return "\n".join(x for x in lines if x)


def build_embed(
    core: EmbeddingCoreClient,
    gateway: ModelGateway,
    subject: str,
    recognizer: Recognizer | None = None,
) -> Handler:
    if subject not in SUBJECTS:
        raise ValueError(subject)

    def handle(payload: dict[str, Any]) -> HandlerOutput:
        job_id = current_job_id.get()
        if job_id is None:
            raise StageError("NO_JOB")
        try:
            source = core.embedding_input(job_id, subject)
        except CoreRefusedError:
            raise StageError("EMBEDDING_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("INPUT_UNAVAILABLE") from None
        if payload.get("subjectId") != source.subject_id:
            raise StageError("EMBEDDING_NOT_ALLOWED")
        if source.subject_type != SUBJECTS[subject]:
            raise StageError("EMBEDDING_NOT_ALLOWED")
        if len(source.segments) > MAX_SEGMENTS or any(
            len(s.ar) > MAX_SEGMENT_CHARS or len(s.en) > MAX_SEGMENT_CHARS for s in source.segments
        ):
            raise StageError("INPUT_TOO_LARGE")
        if not any(s.kind in ("skill", "occupation") for s in source.segments):
            raise StageError("NOTHING_TO_EMBED")
        titles = [s.ar or s.en for s in source.segments if s.kind == "title"]
        masked_title = None
        entities: dict[str, int] = {}
        if titles:
            try:
                m = mask(titles[0], recognizer=recognizer)
            except MaskingError:
                raise StageError("MASKING_FAILED") from None
            masked_title, entities = m.text, m.counts
        text = compose(source, masked_title)
        try:
            out = gateway.embed(f"embed_{source.subject_type}", [text], INPUT_FORMAT)
        except GatewayRefusal as e:
            raise StageError(f"GATEWAY_{e.code}") from None
        (vector,) = out.value
        if len(vector) != gateway.embedding_dims:
            raise StageError("EMBEDDING_FAILED")
        body = {
            "inputHash": source.input_hash,
            "model": out.call.model,
            "modelVersion": out.call.model_version,
            "provider": out.call.provider,
            "inputFormat": INPUT_FORMAT,
            "maskingVersion": MASKING_VERSION,
            "dimensions": len(vector),
            "vector": [round(x, 7) for x in vector],
        }
        try:
            core.put_embedding(job_id, subject, body)
        except CoreRefusedError:
            raise StageError("EMBEDDING_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("EMBEDDING_UNAVAILABLE") from None
        versions = {
            "service": "makanna-ai-0.0.0",
            "masking": MASKING_VERSION,
            "ner": recognizer.name if recognizer is not None else "none",
            "embeddingProvider": out.call.provider,
            "embeddingModel": out.call.model,
            "embeddingModelVersion": out.call.model_version,
            "inputFormat": INPUT_FORMAT,
        }
        result = {
            "outcome": "embedded",
            "subjectType": source.subject_type,
            "dimensions": len(vector),
            "segments": len(source.segments),
            "masking": {"version": MASKING_VERSION, "entities": entities},
        }
        return HandlerOutput(result, versions)

    return handle


def compose_skill(item: SkillItem) -> str:
    """One reference skill in both languages, so Arabic and English labels share one vector."""
    lines = [f"المهارة: {item.ar}" if item.ar else "", f"Skill: {item.en}" if item.en else ""]
    return "\n".join(x for x in lines if x)


def build_embed_skills(core: SkillEmbeddingCoreClient, gateway: ModelGateway) -> Handler:
    """``embed_skills``: every skill of the published taxonomy version, page by page (labels only,
    no personal data). Each page goes back with core's hash for it; core refuses a page when the
    version is no longer published. The result carries counts and versions only."""

    def handle(payload: dict[str, Any]) -> HandlerOutput:
        job_id = current_job_id.get()
        if job_id is None:
            raise StageError("NO_JOB")
        page, pages, stored, version = 0, 1, 0, ""
        model = provider = model_version = ""
        while page < pages:
            try:
                p = core.skill_page(job_id, page)
            except CoreRefusedError:
                raise StageError("EMBEDDING_NOT_ALLOWED") from None
            except CoreUnavailableError:
                raise StageError("INPUT_UNAVAILABLE") from None
            if p.page != page or p.pages < 1 or p.pages > MAX_SKILL_PAGES:
                raise StageError("INPUT_UNAVAILABLE")
            if version and p.taxonomy_version != version:
                raise StageError("EMBEDDING_NOT_ALLOWED")
            if not p.items or len(p.items) > MAX_SKILL_PAGE_ITEMS:
                raise StageError("INPUT_TOO_LARGE" if p.items else "NOTHING_TO_EMBED")
            if any(len(i.ar) > MAX_SEGMENT_CHARS or len(i.en) > MAX_SEGMENT_CHARS for i in p.items):
                raise StageError("INPUT_TOO_LARGE")
            version, pages = p.taxonomy_version, p.pages
            texts = [compose_skill(i) for i in p.items]
            try:
                out = gateway.embed("embed_skills", texts, SKILL_INPUT_FORMAT)
            except GatewayRefusal as e:
                raise StageError(f"GATEWAY_{e.code}") from None
            if len(out.value) != len(p.items) or any(
                len(v) != gateway.embedding_dims for v in out.value
            ):
                raise StageError("EMBEDDING_FAILED")
            model, model_version, provider = (
                out.call.model,
                out.call.model_version,
                out.call.provider,
            )
            body = {
                "inputHash": p.input_hash,
                "model": model,
                "modelVersion": model_version,
                "provider": provider,
                "inputFormat": SKILL_INPUT_FORMAT,
                "maskingVersion": MASKING_VERSION,
                "dimensions": gateway.embedding_dims,
                "items": [
                    {"code": i.code, "vector": [round(x, 7) for x in v]}
                    for i, v in zip(p.items, out.value, strict=True)
                ],
            }
            try:
                core.put_skill_embeddings(job_id, page, body)
            except CoreRefusedError:
                raise StageError("EMBEDDING_NOT_ALLOWED") from None
            except CoreUnavailableError:
                raise StageError("EMBEDDING_UNAVAILABLE") from None
            stored += len(p.items)
            page += 1
        versions = {
            "service": "makanna-ai-0.0.0",
            "masking": MASKING_VERSION,
            "embeddingProvider": provider,
            "embeddingModel": model,
            "embeddingModelVersion": model_version,
            "inputFormat": SKILL_INPUT_FORMAT,
        }
        result = {
            "outcome": "embedded",
            "taxonomyVersion": version,
            "skills": stored,
            "pages": pages,
            "dimensions": gateway.embedding_dims,
        }
        return HandlerOutput(result, versions)

    return handle
