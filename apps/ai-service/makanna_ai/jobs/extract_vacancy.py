"""The ``extract_vacancy`` stage (T-05-06, AI-03, C3.5, C3.6).

Core creates the job when the employer asks for suggestions and releases the vacancy's title and
description on a signed call, for the version current at that moment. The text is masked first
(rules plus the configured NER layer): contact details written into a description never reach the
extractor and are never used as evidence. The suggestions go back to core on a signed call that core
refuses if the vacancy changed meanwhile; the job result carries counts and versions only. No model
is called; nothing here decides for the employer.
"""

from __future__ import annotations

from typing import Any

from makanna_ai.extraction.vacancy import VacancyExtractor, VacancyText
from makanna_ai.jobs.core_client import CoreRefusedError, CoreUnavailableError, VacancyCoreClient
from makanna_ai.jobs.runner import Handler, HandlerOutput, StageError, current_job_id
from makanna_ai.masking import MASKING_VERSION, MaskingError
from makanna_ai.masking.detectors import Recognizer, mask

MAX_TITLE = 200
MAX_DESCRIPTION = 20_000


def build_extract_vacancy(
    core: VacancyCoreClient,
    extractor: VacancyExtractor,
    recognizer: Recognizer | None = None,
) -> Handler:
    def handle(payload: dict[str, Any]) -> HandlerOutput:
        job_id = current_job_id.get()
        if job_id is None:
            raise StageError("NO_JOB")
        try:
            vacancy = core.vacancy_input(job_id)
        except CoreRefusedError:
            raise StageError("EXTRACTION_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("INPUT_UNAVAILABLE") from None
        if payload.get("subjectId") != vacancy.vacancy_id:
            raise StageError("EXTRACTION_NOT_ALLOWED")
        if len(vacancy.title) > MAX_TITLE or len(vacancy.description) > MAX_DESCRIPTION:
            raise StageError("INPUT_TOO_LARGE")
        versions = {
            "service": "makanna-ai-0.0.0",
            "masking": MASKING_VERSION,
            "ner": recognizer.name if recognizer is not None else "none",
            "vacancyExtractor": extractor.version,
            "lexicon": extractor.lexicon.version,
        }
        source = VacancyText(vacancy.title, vacancy.description)
        try:
            masked = mask(source.text, recognizer=recognizer)
        except MaskingError:
            raise StageError("MASKING_FAILED") from None
        try:
            extraction = extractor.extract(masked, source)
        except Exception:  # noqa: BLE001 - a broken extractor stores nothing (fail closed)
            raise StageError("EXTRACTION_FAILED") from None
        body = {
            "vacancyVersion": vacancy.version,
            "maskingVersion": masked.version,
            "maskedEntities": masked.counts,
            **extraction.to_wire(),
        }
        try:
            core.put_vacancy_suggestions(job_id, body)
        except CoreRefusedError:
            raise StageError("EXTRACTION_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("SUGGESTIONS_UNAVAILABLE") from None
        result = {
            "outcome": "extracted",
            "vacancyVersion": vacancy.version,
            "extraction": {
                "extractor": extraction.extractor,
                "lexicon": extraction.lexicon,
                "taxonomyVersion": extraction.taxonomy_version,
                **extraction.counts(),
            },
            "masking": {"version": masked.version, "entities": masked.counts},
        }
        return HandlerOutput(result, versions)

    return handle
