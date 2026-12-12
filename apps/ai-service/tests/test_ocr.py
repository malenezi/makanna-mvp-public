"""T-05-04 / D-16: Arabic and English OCR of scanned PDFs. Synthetic fixtures only.

Needs the Tesseract 5 binary and the pinned ara/eng data (CI installs them); skipped otherwise.
Scanned fixtures come from ``scripts/make-ingestion-fixtures.mjs``: Arabic, English and mixed CVs
rendered as pictures at about 200 dpi, plus a rotated, blurred, grey "-noisy" variant of each.
"""

from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any

import pytest

from makanna_ai.ingestion import EicarOnlyScanner, IngestionError, ingest, masked_for_model
from makanna_ai.ingestion.normalize import fold
from makanna_ai.ingestion.ocr import (
    DEFAULT_TESSDATA,
    TESSDATA_SHA256,
    OcrConfig,
    OcrUnavailableError,
    check,
)

FIX = Path(__file__).resolve().parents[1] / "fixtures" / "ingestion"
PDF = "application/pdf"
TESSERACT = shutil.which("tesseract")
pytestmark = pytest.mark.skipif(
    TESSERACT is None or not (Path(DEFAULT_TESSDATA) / "ara.traineddata").exists(),
    reason="Tesseract with ara/eng data not installed",
)

# Words each scanned fixture shows (identifiers excluded: they are checked separately).
WORDS = {
    "cv-scanned-ar": "الاسم الجوال البريد محاسبة في شركة المثال للتجارة إعداد القوائم المالية "
    "والتسويات البنكية المهارات المحاسبة تحليل البيانات خدمة العملاء إدارة المشاريع",
    "cv-scanned-en": "Curriculum Vitae Name Mobile Email Experience Data analyst at Example "
    "Logistics Built reports and dashboards Skills analysis SQL Python project management "
    "customer service",
    "cv-scanned-mixed": "السيرة الذاتية CV الاسم الجوال المهارات المحاسبة خدمة العملاء Skills "
    "Excel SQL accounting",
}
IDENTIFIERS = {
    "cv-scanned-ar": ["هدى", "0500004321", "huda.m@makanna.test"],
    "cv-scanned-en": ["Omar", "7788", "omar.sample@makanna.test"],
    "cv-scanned-mixed": ["ريم", "0500006655"],
}
LANG = {"cv-scanned-ar": ["ar"], "cv-scanned-en": ["en"], "cv-scanned-mixed": ["mixed"]}


def config(**kw: Any) -> OcrConfig:
    return OcrConfig(enabled=True, binary=TESSERACT or "tesseract", **kw)


def read(name: str, **kw: Any) -> Any:
    data = (FIX / f"{name}.pdf").read_bytes()
    return ingest(data, PDF, EicarOnlyScanner(), allow_dev_scanner=True, ocr=config(**kw))


CASES = [(n, v) for n in WORDS for v in ("", "-noisy")]


@pytest.mark.parametrize(("name", "variant"), CASES)
def test_scanned_cvs_are_read_with_high_word_recall(name: str, variant: str) -> None:
    r = read(name + variant)
    assert r.status == "extracted"
    assert r.quality["ocr"] == "applied"
    assert r.quality["ocrConfidence"] >= 70
    assert r.quality["languages"] == LANG[name]
    assert r.provenance["ocr"].startswith("tesseract-ocr-v1;tesseract-5")
    assert "+tesseract-5" in r.provenance["extractor"]
    assert all(s.source.startswith("ocr:page:") for s in r.segments)
    text = fold(r.text.replace("،", " ").replace(",", " "))
    words = WORDS[name].split()
    found = [w for w in words if fold(w) in text]
    assert len(found) / len(words) >= 0.9, sorted(set(words) - set(found))


@pytest.mark.parametrize(("name", "variant"), CASES)
def test_identifiers_read_by_ocr_are_masked_before_any_model(name: str, variant: str) -> None:
    masked = masked_for_model(read(name + variant))
    for value in IDENTIFIERS[name]:
        assert value not in masked.text
    assert masked.counts.get("PHONE", 0) >= 1


def test_without_ocr_a_scanned_cv_stays_unsupported() -> None:
    data = (FIX / "cv-scanned-ar.pdf").read_bytes()
    r = ingest(data, PDF, EicarOnlyScanner(), allow_dev_scanner=True)
    assert r.status == "unsupported_scanned"
    assert r.quality["ocr"] == "not_available"


def test_a_text_pdf_is_not_sent_to_ocr() -> None:
    r = read("cv-ar")
    assert r.status == "extracted"
    assert r.quality["ocr"] == "not_needed"
    assert "ocr" not in r.provenance


def test_low_confidence_gives_no_text(tmp_path: Path) -> None:
    r = read("cv-scanned-ar-noisy", min_confidence=99.0)
    assert r.status == "unsupported_scanned"
    assert r.quality["ocr"] == "low_confidence"
    assert not any(s.source.startswith("ocr:") for s in r.segments)


def test_altered_language_data_makes_ocr_unavailable_and_fails_closed(tmp_path: Path) -> None:
    for lang in TESSDATA_SHA256:
        (tmp_path / f"{lang}.traineddata").write_bytes(
            (Path(DEFAULT_TESSDATA) / f"{lang}.traineddata").read_bytes()
        )
    (tmp_path / "ara.traineddata").write_bytes(b"tampered")
    with pytest.raises(OcrUnavailableError):
        check(config(tessdata_dir=str(tmp_path)))
    r = read("cv-scanned-ar", tessdata_dir=str(tmp_path))
    assert r.status == "unsupported_scanned"
    assert r.quality["ocr"] == "unavailable"


def test_a_missing_binary_fails_closed() -> None:
    data = (FIX / "cv-scanned-en.pdf").read_bytes()
    cfg = OcrConfig(enabled=True, binary="/nonexistent/tesseract")
    r = ingest(data, PDF, EicarOnlyScanner(), allow_dev_scanner=True, ocr=cfg)
    assert r.status == "unsupported_scanned"
    assert r.quality["ocr"] == "unavailable"


def test_page_cap_reads_only_the_first_pages_and_says_so() -> None:
    r = read("cv-scanned-ar", max_pages=1)
    assert r.quality["ocrPages"] == 1
    assert r.quality["ocrPagesSkipped"] == r.quality["scannedPages"] - 1


def test_ocr_runs_inside_the_time_limit() -> None:
    from makanna_ai.ingestion.isolated import Limits

    data = (FIX / "cv-scanned-ar.pdf").read_bytes()
    with pytest.raises(IngestionError, match="TIMEOUT"):
        ingest(
            data,
            PDF,
            EicarOnlyScanner(),
            allow_dev_scanner=True,
            ocr=config(),
            limits=Limits(timeout_s=0.5),
        )


def test_ocr_limits_cannot_be_removed() -> None:
    for bad in ({"max_pages": 0}, {"max_pages": 999}, {"min_confidence": 10.0}):
        with pytest.raises(ValueError):
            OcrConfig(enabled=True, **bad)


def test_process_cv_marks_ocr_spans_for_reviewers() -> None:
    from makanna_ai.extraction import LexicalSkillExtractor, load_lexicon
    from makanna_ai.ingestion.ocr import OcrConfig as Cfg
    from makanna_ai.jobs.model import Job, JobType, payload_hash
    from makanna_ai.jobs.process_cv import build_process_cv
    from makanna_ai.jobs.runner import JobRunner
    from makanna_ai.jobs.store import InMemoryJobStore
    from tests.test_process_cv import DOC_ID, JOB_ID, FakeCore

    core = FakeCore((FIX / "cv-scanned-ar.pdf").read_bytes())
    store = InMemoryJobStore()
    runner = JobRunner(store, None)
    scan = EicarOnlyScanner()
    ocr = Cfg(enabled=True, binary=TESSERACT or "tesseract")
    handler = build_process_cv(
        core, lambda: scan, None, True, LexicalSkillExtractor(load_lexicon()), None, ocr
    )
    runner.register(JobType.PROCESS_CV, handler)
    payload = {"documentId": DOC_ID}
    store.submit(Job(JOB_ID, JobType.PROCESS_CV, payload, payload_hash(payload)))
    job = runner.run(JOB_ID)
    assert job is not None and job.result is not None
    assert job.result["outcome"] == "extracted"
    assert job.result["quality"]["ocr"] == "applied"
    assert job.versions["ocr"].startswith("tesseract-ocr-v1")
    skills = core.artifacts[0]["skills"]
    assert "ocr_text" in skills["limitations"]
    assert {"acc.fs", "acc.recon"} <= {s["skill"] for s in skills["skills"]}
    assert "هدى" not in core.artifacts[0]["masked"]
