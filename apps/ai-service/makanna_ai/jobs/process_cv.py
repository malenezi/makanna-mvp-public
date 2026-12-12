"""The ``process_cv`` stage (T-06-02 slice A, C2.4): scan, extract, mask, store derived artifacts.

Core created the job only after checking consent for CV processing (BR-05); it checks again before
it releases the file and before it accepts artifacts, so a withdrawal in between stops the job. The
file is scanned first (mandatory, fail closed), extracted in a limited worker process, then
masked, and skills are suggested from the masked text (A03). The normalized text, its offset map,
the masked text and the skill suggestions go back to core's private storage
on a signed call; the job result carries only the verdict, quality facts, provenance and counts,
never text or identifiers. No model is called here.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from makanna_ai.extraction import SkillExtractor, segments_of
from makanna_ai.ingestion import INGESTION_VERSION, IngestionError, ingest, masked_for_model
from makanna_ai.ingestion.isolated import Limits
from makanna_ai.ingestion.model import NORMALIZATION_VERSION
from makanna_ai.ingestion.ocr import OcrConfig
from makanna_ai.ingestion.scan import Scanner
from makanna_ai.jobs.core_client import CoreClient, CoreRefusedError, CoreUnavailableError
from makanna_ai.jobs.runner import Handler, HandlerOutput, StageError, current_job_id
from makanna_ai.masking import MASKING_VERSION, MaskingError
from makanna_ai.masking.detectors import Recognizer

# Codes raised before or by the scan: nothing was decided about the file, so the job fails and core
# keeps the document waiting (and retries when a later attempt can help).
UNDECIDED = {"EMPTY", "TOO_LARGE", "SCANNER_NOT_APPROVED", "SCAN_UNAVAILABLE", "INGEST_BUSY"}


def build_process_cv(
    core: CoreClient,
    scanner: Callable[[], Scanner],
    limits: Limits | None,
    allow_dev_scanner: bool,
    extractor: SkillExtractor | None = None,
    recognizer: Recognizer | None = None,
    ocr: OcrConfig | None = None,
) -> Handler:
    """``scanner`` is a factory so a scanner configuration error fails the job, not start-up."""

    def handle(payload: dict[str, Any]) -> HandlerOutput:
        job_id = current_job_id.get()
        if job_id is None:
            raise StageError("NO_JOB")
        try:
            doc = core.cv_input(job_id)
        except CoreRefusedError:
            raise StageError("PROCESSING_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("INPUT_UNAVAILABLE") from None
        if payload.get("documentId") != doc.document_id:
            raise StageError("PROCESSING_NOT_ALLOWED")
        try:
            scan = scanner()
        except ValueError:
            raise StageError("SCANNER_NOT_APPROVED") from None
        versions = {
            "service": "makanna-ai-0.0.0",
            "ingestion": INGESTION_VERSION,
            "normalization": NORMALIZATION_VERSION,
            "masking": MASKING_VERSION,
            "ner": recognizer.name if recognizer is not None else "none",
            "scanner": scan.name,
        }
        try:
            result = ingest(
                doc.content,
                doc.content_type,
                scan,
                limits=limits,
                allow_dev_scanner=allow_dev_scanner,
                ocr=ocr,
            )
        except IngestionError as e:
            if e.code in UNDECIDED:
                raise StageError(e.code) from None
            provenance = dict(e.provenance)
            versions.update(_scan_versions(provenance))
            if e.code == "INFECTED":
                return HandlerOutput({"scan": "infected", "provenance": provenance}, versions)
            # Scanned clean, then refused (type, encryption, active content, limits, no text).
            refused = {"scan": "clean", "outcome": "refused", "code": e.code}
            return HandlerOutput({**refused, "provenance": provenance}, versions)
        provenance = dict(result.provenance)
        versions.update(_scan_versions(provenance))
        versions["extractor"] = str(provenance.get("extractor", ""))
        if provenance.get("ocr"):
            versions["ocr"] = str(provenance["ocr"])
        if result.status == "unsupported_scanned":
            out = {"scan": "clean", "outcome": "unsupported_scanned"}
            return HandlerOutput(
                {**out, "quality": result.quality, "provenance": provenance}, versions
            )
        try:
            masked = masked_for_model(result, fingerprints=doc.fingerprints, recognizer=recognizer)
        except MaskingError:
            # Fail closed: nothing is stored and the document stays waiting for attention.
            raise StageError("MASKING_FAILED") from None
        skills: dict[str, Any] | None = None
        summary: dict[str, Any] | None = None
        if extractor is not None:
            try:
                extraction = extractor.extract(masked, result, segments_of(result.segments))
            except Exception:  # noqa: BLE001 - a broken extractor stores nothing (fail closed)
                raise StageError("EXTRACTION_FAILED") from None
            if result.quality.get("ocr") == "applied":
                # Text read from images: reviewers see that spans come from OCR.
                extraction.limitations.append("ocr_text")
                if int(result.quality.get("ocrPagesSkipped", 0) or 0) > 0:
                    extraction.limitations.append("ocr_partial")
            elif int(result.quality.get("scannedPages", 0) or 0) > 0:
                extraction.limitations.append("ocr_not_available")
            skills = extraction.to_wire()
            summary = {
                "extractor": extraction.extractor,
                "lexicon": extraction.lexicon,
                "taxonomyVersion": extraction.taxonomy_version,
                **extraction.counts(),
            }
            versions["skillExtractor"] = extraction.extractor
            versions["lexicon"] = extraction.lexicon
        artifacts: dict[str, Any] = {
            "text": result.text,
            "offsets": result.offsets,
            "masked": masked.text,
            "maskingVersion": masked.version,
            "maskedEntities": masked.counts,
        }
        if skills is not None:
            artifacts["skills"] = skills
        try:
            core.put_cv_artifacts(job_id, artifacts)
        except CoreRefusedError:
            raise StageError("PROCESSING_NOT_ALLOWED") from None
        except CoreUnavailableError:
            raise StageError("ARTIFACTS_UNAVAILABLE") from None
        out_result: dict[str, Any] = {
            "scan": "clean",
            "outcome": "extracted",
            "quality": result.quality,
            "provenance": provenance,
            "masking": {"version": masked.version, "entities": masked.counts},
        }
        if summary is not None:
            out_result["extraction"] = summary  # counts and versions only, never skills or text
        return HandlerOutput(out_result, versions)

    return handle


def _scan_versions(provenance: dict[str, Any]) -> dict[str, str]:
    """Scanner trust, engine and signature versions, for core's audit entry of the job."""
    keys = {"scanTrust": "scanTrust", "scannerEngine": "scannerEngine"}
    keys |= {"signaturesVersion": "signatures"}
    return {out: str(provenance[k])[:120] for k, out in keys.items() if provenance.get(k)}
