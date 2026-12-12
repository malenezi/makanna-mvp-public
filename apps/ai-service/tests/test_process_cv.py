"""T-06-02: the process_cv stage and its signed calls to core (synthetic files only)."""

from __future__ import annotations

import base64
import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from makanna_ai.ingestion import EicarOnlyScanner, build_limits
from makanna_ai.ingestion.scan import EICAR, ClamdScanner, Scanner
from makanna_ai.jobs.core_client import (
    CoreRefusedError,
    CoreUnavailableError,
    CvInput,
    HttpCoreClient,
    cv_artifacts_path,
    cv_input_path,
)
from makanna_ai.jobs.model import Job, JobStatus, JobType, payload_hash
from makanna_ai.jobs.process_cv import build_process_cv
from makanna_ai.jobs.runner import JobRunner
from makanna_ai.jobs.store import InMemoryJobStore
from makanna_ai.masking import KnownFingerprints, fingerprint, verify
from makanna_ai.masking.fingerprints import find, from_wire, name_parts
from makanna_ai.security.signature import SIGNATURE_HEADER, verify_request
from makanna_ai.settings import Settings

# Published synthetic test-vector key (not a credential); never a deployment secret.
VECTOR_KEY = "synthetic-test-secret-0123456789abcdef"
FIX = Path(__file__).resolve().parents[1] / "fixtures" / "ingestion"
PDF = "application/pdf"
DOC_ID = "11111111-1111-4111-8111-111111111111"
JOB_ID = "22222222-2222-4222-8222-222222222222"
KEY = VECTOR_KEY.encode()
FPS = KnownFingerprints(
    KEY,
    (
        ("PERSON", 2, fingerprint(KEY, "سارة المثال")),
        ("EMAIL", 1, fingerprint(KEY, "sara@example.invalid")),
    ),
)
# Shared with apps/core-api/test/cv-processing-domain.test.ts: both sides must produce these values.
NAME_VECTOR = "1dc02a4d95d3e6b6b2d492f2eeeaf84b28c3dad6b91472849810f26203b8615e"
EMAIL_VECTOR = "edcbd67131da6ae179dd129292f8ff1cf53728fbd90a60f20580bb60be3cbee2"


class FakeCore:
    def __init__(
        self,
        content: bytes,
        refuse_input: bool = False,
        refuse_artifacts: bool = False,
        down: bool = False,
    ) -> None:
        self.content = content
        self.refuse_input = refuse_input
        self.refuse_artifacts = refuse_artifacts
        self.down = down
        self.artifacts: list[dict[str, Any]] = []
        self.calls: list[str] = []

    def cv_input(self, job_id: str) -> CvInput:
        self.calls.append(f"input:{job_id}")
        if self.down:
            raise CoreUnavailableError("NETWORK")
        if self.refuse_input:
            raise CoreRefusedError("409")
        return CvInput(DOC_ID, PDF, self.content, FPS)

    def put_cv_artifacts(self, job_id: str, body: dict[str, Any]) -> None:
        self.calls.append(f"artifacts:{job_id}")
        if self.refuse_artifacts:
            raise CoreRefusedError("409")
        self.artifacts.append(body)


def run_job(core: FakeCore, scanner: Scanner | None = None, allow_dev: bool = True) -> Any:
    store = InMemoryJobStore()
    runner = JobRunner(store, None)
    scan = scanner or EicarOnlyScanner()
    runner.register(JobType.PROCESS_CV, build_process_cv(core, lambda: scan, None, allow_dev))
    payload = {"documentId": DOC_ID}
    store.submit(Job(JOB_ID, JobType.PROCESS_CV, payload, payload_hash(payload)))
    return runner.run(JOB_ID)


def pdf(name: str) -> bytes:
    return (FIX / f"{name}.pdf").read_bytes()


def test_a_text_cv_is_scanned_extracted_masked_and_stored_without_text_in_the_result() -> None:
    core = FakeCore(pdf("cv-ar"))
    job = run_job(core)
    assert job.status is JobStatus.SUCCEEDED
    assert core.calls == [f"input:{JOB_ID}", f"artifacts:{JOB_ID}"]
    art = core.artifacts[0]
    assert len(art["offsets"]) == len(art["text"])
    assert "سارة" in art["text"]
    assert "سارة" not in art["masked"] and "0500001234" not in art["masked"]
    assert verify(art["masked"], fingerprints=FPS) == []
    assert verify(art["text"], fingerprints=FPS) != []
    assert art["maskingVersion"] == "rules-v3"
    r = job.result
    assert r["scan"] == "clean" and r["outcome"] == "extracted"
    assert r["provenance"]["scanTrust"] == "development-only"
    assert r["masking"]["entities"]["PERSON"] >= 1
    flat = json.dumps(job.result_body(), ensure_ascii=False)
    for secret in ("سارة", "0500001234", "sara@example.invalid", "المثال"):
        assert secret not in flat
    assert job.versions["scanner"] == "eicar-only-dev"
    assert job.versions["scanTrust"] == "development-only"
    assert job.versions["masking"] == "rules-v3"


def test_an_infected_file_is_reported_and_nothing_is_stored() -> None:
    core = FakeCore(pdf("cv-en") + EICAR)
    job = run_job(core)
    assert job.result == {
        "scan": "infected",
        "provenance": {
            "scanner": "eicar-only-dev",
            "scanVerdict": "infected",
            "scanTrust": "development-only",
            "scannerEngine": "eicar-only-dev",
        },
    }
    assert core.artifacts == []


def test_a_scanned_pdf_is_unsupported_and_nothing_is_stored() -> None:
    core = FakeCore(pdf("cv-scanned"))
    job = run_job(core)
    assert job.result["outcome"] == "unsupported_scanned"
    assert job.result["quality"]["ocr"] == "not_available"
    assert core.artifacts == []


def test_a_file_refused_after_a_clean_scan_reports_its_code() -> None:
    core = FakeCore(b"%PDF-1.4 broken")
    job = run_job(core)
    assert job.result["scan"] == "clean" and job.result["outcome"] == "refused"
    assert job.result["code"].isupper()
    assert core.artifacts == []


def test_the_development_scanner_is_refused_unless_explicitly_allowed() -> None:
    core = FakeCore(pdf("cv-en"))
    job = run_job(core, allow_dev=False)
    assert (job.status, job.error_code) == (JobStatus.FAILED, "SCANNER_NOT_APPROVED")
    assert core.artifacts == []


def test_an_unreachable_scanner_fails_the_job_so_nothing_is_decided() -> None:
    core = FakeCore(pdf("cv-en"))
    job = run_job(core, ClamdScanner(host="127.0.0.1", port=1, timeout=0.5))
    assert (job.status, job.error_code) == (JobStatus.FAILED, "SCAN_UNAVAILABLE")
    assert core.artifacts == []


def test_a_scanner_configuration_error_fails_the_job() -> None:
    def broken() -> Scanner:
        raise ValueError("bad configuration")

    store = InMemoryJobStore()
    runner = JobRunner(store, None)
    runner.register(JobType.PROCESS_CV, build_process_cv(FakeCore(b"x"), broken, None, False))
    store.submit(Job(JOB_ID, JobType.PROCESS_CV, {"documentId": DOC_ID}, "h"))
    assert runner.run(JOB_ID).error_code == "SCANNER_NOT_APPROVED"


@pytest.mark.parametrize(
    ("core", "code"),
    [
        (FakeCore(b"", refuse_input=True), "PROCESSING_NOT_ALLOWED"),
        (FakeCore(b"", down=True), "INPUT_UNAVAILABLE"),
        (FakeCore(pdf("cv-en"), refuse_artifacts=True), "PROCESSING_NOT_ALLOWED"),
    ],
)
def test_core_refusing_or_unreachable_fails_the_job(core: FakeCore, code: str) -> None:
    job = run_job(core)
    assert (job.status, job.error_code) == (JobStatus.FAILED, code)


def test_artifacts_core_cannot_take_fail_as_retryable() -> None:
    class Flaky(FakeCore):
        def put_cv_artifacts(self, job_id: str, body: dict[str, Any]) -> None:
            raise CoreUnavailableError("503")

    job = run_job(Flaky(pdf("cv-en")))
    assert job.error_code == "ARTIFACTS_UNAVAILABLE"


def test_a_document_other_than_the_jobs_is_refused() -> None:
    class Other(FakeCore):
        def cv_input(self, job_id: str) -> CvInput:
            other = "33333333-3333-4333-8333-333333333333"
            return CvInput(other, PDF, self.content, KnownFingerprints(KEY, ()))

    job = run_job(Other(pdf("cv-en")))
    assert job.error_code == "PROCESSING_NOT_ALLOWED"


def test_without_a_running_job_the_handler_refuses() -> None:
    handler = build_process_cv(FakeCore(b""), EicarOnlyScanner, None, True)
    with pytest.raises(Exception, match="NO_JOB"):
        handler({"documentId": DOC_ID})


def test_the_worker_limits_come_from_settings() -> None:
    s = Settings(ingest_timeout_s=5, ingest_memory_mb=256, ingest_cpu_s=3)
    assert (build_limits(s).timeout_s, build_limits(s).memory_mb) == (5, 256)


# --- the signed HTTP client ----------------------------------------------------------------------


def client_for(handler: Any) -> HttpCoreClient:
    return HttpCoreClient(
        "http://core.invalid", VECTOR_KEY, httpx.Client(transport=httpx.MockTransport(handler))
    )


def test_http_client_signs_requests_and_reads_the_input() -> None:
    seen: list[httpx.Request] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        assert verify_request(
            VECTOR_KEY, req.headers[SIGNATURE_HEADER], req.method, req.url.path, req.content
        )
        if req.method == "GET":
            return httpx.Response(
                200,
                json={
                    "documentId": DOC_ID,
                    "contentType": PDF,
                    "content": base64.b64encode(b"%PDF-1.4").decode(),
                    "fingerprints": {
                        "key": base64.b64encode(KEY).decode(),
                        "items": [{"type": "PERSON", "words": 2, "digest": NAME_VECTOR}],
                    },
                },
            )
        return httpx.Response(200, json={"stored": True})

    c = client_for(handler)
    got = c.cv_input(JOB_ID)
    assert got == CvInput(
        DOC_ID, PDF, b"%PDF-1.4", KnownFingerprints(KEY, (("PERSON", 2, NAME_VECTOR),))
    )
    c.put_cv_artifacts(JOB_ID, {"text": "نص"})
    assert [r.url.path for r in seen] == [cv_input_path(JOB_ID), cv_artifacts_path(JOB_ID)]
    assert json.loads(seen[1].content) == {"text": "نص"}


@pytest.mark.parametrize(
    ("status", "error"),
    [(409, CoreRefusedError), (404, CoreRefusedError), (500, CoreUnavailableError)],
)
def test_http_client_maps_core_answers(status: int, error: type[Exception]) -> None:
    c = client_for(lambda req: httpx.Response(status))
    with pytest.raises(error):
        c.cv_input(JOB_ID)
    with pytest.raises(error):
        c.put_cv_artifacts(JOB_ID, {})


def test_http_client_refuses_malformed_input_and_network_errors() -> None:
    bad = client_for(lambda req: httpx.Response(200, json={"documentId": DOC_ID, "content": "!"}))
    with pytest.raises(CoreUnavailableError):
        bad.cv_input(JOB_ID)

    def boom(req: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down")

    with pytest.raises(CoreUnavailableError):
        client_for(boom).cv_input(JOB_ID)


# --- keyed fingerprints of the person's own identifiers ------------------------------------------


def test_fingerprints_match_the_shared_vector_with_core() -> None:
    assert fingerprint(KEY, "  سارة   المثال ") == NAME_VECTOR
    assert fingerprint(KEY, "Sara.Synthetic@Example.TEST") == EMAIL_VECTOR


def test_fingerprints_find_identifiers_without_holding_them() -> None:
    text = "الاسم:سارة المثال، البريد: SARA@example.invalid. سارة وحدها والمثالية"
    spans = [(text[a:b], k) for a, b, k in find(text, FPS)]
    assert spans == [("سارة المثال", "PERSON"), ("SARA@example.invalid", "EMAIL")]
    # Another key finds nothing; a part of the name alone is not the name.
    assert list(find(text, KnownFingerprints(b"another-key-0123456789", FPS.items))) == []
    assert list(find("سارة فقط", FPS)) == []
    assert list(find(text, None)) == []


def test_masking_with_fingerprints_masks_every_occurrence() -> None:
    from makanna_ai.masking import mask

    m = mask("سارة المثال محاسبة. تواصل مع سارة المثال", fingerprints=FPS)
    assert "سارة" not in m.text
    assert m.text.count("[PERSON_1]") == 2


def test_fingerprints_from_core_are_validated() -> None:
    good = base64.b64encode(KEY).decode()
    item = {"type": "PERSON", "words": 2, "digest": NAME_VECTOR}
    assert from_wire(good, [item]).items == (("PERSON", 2, NAME_VECTOR),)
    for bad_key, items in [
        ("!", [item]),
        (base64.b64encode(b"short").decode(), [item]),
        (good, [{**item, "type": "PHONE"}]),
        (good, [{**item, "words": "2"}]),
        (good, [{**item, "digest": "سارة"}]),
    ]:
        with pytest.raises(ValueError):
            from_wire(bad_key, items)


# --- T-05-05: skill suggestions travel with the artifacts; the job result carries counts only ---


def run_job_with(core: FakeCore, extractor: Any = None, recognizer: Any = None) -> Any:
    store = InMemoryJobStore()
    runner = JobRunner(store, None)
    scan = EicarOnlyScanner()
    runner.register(
        JobType.PROCESS_CV,
        build_process_cv(core, lambda: scan, None, True, extractor, recognizer),
    )
    payload = {"documentId": DOC_ID}
    store.submit(Job(JOB_ID, JobType.PROCESS_CV, payload, payload_hash(payload)))
    return runner.run(JOB_ID)


def test_skill_suggestions_go_to_core_and_only_counts_into_the_result() -> None:
    from makanna_ai.extraction import LexicalSkillExtractor, load_lexicon

    core = FakeCore((FIX / "cv-ar.pdf").read_bytes())
    job = run_job_with(core, LexicalSkillExtractor(load_lexicon()))
    assert job.status is JobStatus.SUCCEEDED
    skills = core.artifacts[0]["skills"]
    assert skills["taxonomyVersion"] == "dev-sample-v0"
    codes = {s["skill"] for s in skills["skills"]}
    assert {"acc.fs", "acc.recon"} <= codes
    text = core.artifacts[0]["text"]
    for s in skills["skills"]:
        for e in s["evidence"]:
            assert 0 <= e["start"] < e["end"] <= len(text)
            assert "سارة" not in e["context"] and "makanna.test" not in e["context"]
    summary = job.result["extraction"]
    assert summary["skills"] == len(skills["skills"])
    dumped = json.dumps(job.result, ensure_ascii=False)
    assert "evidence" not in dumped and "context" not in dumped and "acc.fs" not in dumped
    assert job.versions["skillExtractor"] == "lexical-v1"
    assert job.versions["ner"] == "none"


def test_a_broken_extractor_stores_nothing() -> None:
    class Broken:
        version = "broken"

        def extract(self, *_: Any) -> Any:
            raise RuntimeError("boom")

    core = FakeCore((FIX / "cv-en.pdf").read_bytes())
    job = run_job_with(core, Broken())
    assert job.status is JobStatus.FAILED and job.error_code == "EXTRACTION_FAILED"
    assert core.artifacts == []


def test_an_unavailable_ner_layer_fails_the_job_before_anything_is_stored() -> None:
    from makanna_ai.masking.ner import UnavailableRecognizer

    core = FakeCore((FIX / "cv-en.pdf").read_bytes())
    job = run_job_with(core, None, UnavailableRecognizer("NER_FILE_ALTERED"))
    assert job.status is JobStatus.FAILED and job.error_code == "MASKING_FAILED"
    assert core.artifacts == []


# Shared with apps/core-api/test/cv-processing-domain.test.ts (D-23): name parts and their digests.
PART_VECTOR = {
    "سارة": "74dec7673a29752468b2ad83dbea7ece9f916bab0779994dbfd9684f4ff01336",
    "الله": "09b108791e79bc78742191a5cf472ad8ac76edf13d700a6b80af9f421698018e",
    "المثال": "8ce39d1ab51c6a8ff27a9fe433b844043edf984bc1245ee29524f1a18ac75cfb",
}


def test_name_parts_match_the_shared_vector() -> None:
    key = b"synthetic-test-secret-0123456789abcdef"
    parts = name_parts("  سارة   بنت عبد الله المثال ")
    assert parts == list(PART_VECTOR)
    assert {w: fingerprint(key, w) for w in parts} == PART_VECTOR


def test_name_parts_skip_particles_short_words_duplicates_and_single_names() -> None:
    assert name_parts("Omar bin Ali Al Example") == ["omar", "ali", "example"]
    assert name_parts("Sara") == []
    assert name_parts("Li Wu") == []
    assert name_parts("Sara Sara Example") == ["sara", "example"]
    assert name_parts("Abu Example") == ["example"]


def test_a_misread_first_name_no_longer_leaves_the_surname_unmasked() -> None:
    key = b"k" * 32
    name = "سارة المثال"
    items = tuple(
        ("PERSON", len(v.split()), fingerprint(key, v)) for v in [name, *name_parts(name)]
    )
    fps = KnownFingerprints(key, items)
    text = "الاسم: سارہ المثال، محاسبة"  # OCR read the first name with a different letter
    spans = [text[s:e] for s, e, _ in find(text, fps)]
    assert spans == ["المثال"]
