"""Hardening of the AI privacy controls (11 Dec 2026 instructions): masking fails closed, provider
restrictions cannot be configured around, the zero spending ceiling holds, and every model request
and refusal is recorded for audit without content."""

from __future__ import annotations

import dataclasses
import io
import logging
from typing import Any

import pytest

import makanna_ai.masking.detectors as detectors
from makanna_ai.gateway import (
    APPROVED_PROVIDERS,
    CostMeter,
    DeterministicProvider,
    GatewayRefusal,
    ModelGateway,
    build_gateway,
)
from makanna_ai.jobs.model import Job, JobStatus, JobType
from makanna_ai.jobs.runner import HandlerOutput, JobRunner
from makanna_ai.jobs.store import InMemoryJobStore
from makanna_ai.logging_scrub import PiiScrubFilter, install
from makanna_ai.masking import MAX_INPUT_CHARS, EntityType, MaskingError, mask, verify
from makanna_ai.settings import APPROVED_MONTHLY_COST_CEILING, Settings

# --- masking fails closed ---------------------------------------------------------------------


def test_oversized_input_is_refused_not_partly_masked() -> None:
    with pytest.raises(MaskingError) as e:
        mask("x" * (MAX_INPUT_CHARS + 1))
    assert e.value.code == "INPUT_TOO_LARGE"
    with pytest.raises(MaskingError):
        verify("x" * (MAX_INPUT_CHARS + 1))


def test_a_detector_failure_returns_no_text(monkeypatch: pytest.MonkeyPatch) -> None:
    def broken(_: str) -> Any:
        raise RuntimeError("boom")

    monkeypatch.setattr(detectors, "_names", broken)
    with pytest.raises(MaskingError) as e:
        mask("Name: Sarah Example")
    assert e.value.code == "DETECTOR_FAILED"
    with pytest.raises(MaskingError):
        verify("anything")


@pytest.mark.parametrize(
    ("text", "kind"),
    [
        ("رقم العضوية 48213907", "NUMBER"),  # unexplained long number
        ("Name: zxq wplk", "PERSON"),  # field value that does not look like a name
        ("الاسم: Zuhair Qadoumi", "PERSON"),  # Latin name after an Arabic cue
        ("الجوال: 05 0000 12 34", "PHONE"),  # odd grouping after a contact cue
        ("البريد: سارة@مكنة.اختبار", "EMAIL"),  # non-Latin email
    ],
)
def test_what_no_specific_rule_explains_is_still_masked(text: str, kind: str) -> None:
    result = mask(text)
    assert f"[{kind}_1]" in result.text
    assert verify(result.text) == []


def test_record_references_and_year_ranges_are_kept() -> None:
    text = "Vacancy V-2026-0042, worked 2018 - 2021 and 2019-2022, budget 2,500,000 SAR"
    assert mask(text).text == text


def test_the_persons_own_identifiers_are_masked_wherever_they_appear() -> None:
    known = (
        (EntityType.PERSON, "Zaid Qarni"),
        (EntityType.PHONE, "+966500001234"),
        (EntityType.EMAIL, "zaid.q@makanna.test"),
    )
    text = "zaid qarni led the team; call 050 000 1234; ZAID.Q@makanna.test"
    result = mask(text, known)
    assert "qarni" not in result.text.lower()
    assert "1234" not in result.text
    assert verify(result.text, known) == []
    assert verify("Zaid Qarni was promoted", known) == [EntityType.PERSON]


# --- gateway ------------------------------------------------------------------------------------


def test_the_gateway_refuses_when_masking_cannot_decide() -> None:
    gw = ModelGateway(DeterministicProvider(), CostMeter(0.0, 0.0))
    with pytest.raises(GatewayRefusal) as e:
        gw.embed("t", ["x" * (MAX_INPUT_CHARS + 1)])
    assert (e.value.code, e.value.detail) == ("MASKING_FAILED", "INPUT_TOO_LARGE")


def test_the_gateway_refuses_the_persons_known_identifiers() -> None:
    gw = ModelGateway(DeterministicProvider(), CostMeter(0.0, 0.0))
    with pytest.raises(GatewayRefusal) as e:
        gw.embed("t", ["Zaid Qarni: SQL, accounting"], known=((EntityType.PERSON, "Zaid Qarni"),))
    assert e.value.code == "UNMASKED_PAYLOAD"


def test_configuration_cannot_choose_an_unapproved_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import makanna_ai.settings as config

    monkeypatch.setattr(config, "settings", Settings(llm_provider="some-cloud-llm"))
    with pytest.raises(ValueError, match="not approved"):
        build_gateway()
    assert set(APPROVED_PROVIDERS) == {"none", "deterministic"}


def test_provider_terms_cannot_be_changed_at_run_time() -> None:
    provider = DeterministicProvider()
    with pytest.raises(dataclasses.FrozenInstanceError):
        provider.no_training = False  # type: ignore[misc]
    with pytest.raises(dataclasses.FrozenInstanceError):
        provider.cost_per_1k_chars = 0.5  # type: ignore[misc]


def test_the_zero_monthly_ceiling_holds_whatever_the_environment_says() -> None:
    assert APPROVED_MONTHLY_COST_CEILING == 0.0
    with pytest.raises(ValueError, match="approved ceiling"):
        Settings(monthly_cost_cap=50.0).check()
    with pytest.raises(ValueError, match="cannot exceed"):
        Settings(request_cost_cap=1.0).check()
    Settings().check()


# --- audit of model requests and refusals ---------------------------------------------------------


def _run(handler: Any) -> Job:
    store = InMemoryJobStore()
    runner = JobRunner(store, None)
    runner.register(JobType.EMBED_PROFILE, handler)
    job = Job(
        job_id="0b6c1f2e-0000-4000-8000-000000000001",
        type=JobType.EMBED_PROFILE,
        payload={},
        request_hash="h",
    )
    store.submit(job)
    result = runner.run(job.job_id)
    assert result is not None
    return result


def test_a_refused_model_call_fails_the_job_and_is_listed_in_its_versions() -> None:
    gw = ModelGateway(DeterministicProvider(), CostMeter(0.0, 0.0))

    def handler(_: dict[str, Any]) -> HandlerOutput:
        gw.embed("profile", ["Skills: SQL"], prompt_version="embed-v0")
        gw.embed("profile", ["call 0500001234"], prompt_version="embed-v0")
        return HandlerOutput({}, {})

    job = _run(handler)
    assert (job.status, job.error_code) == (JobStatus.FAILED, "UNMASKED_PAYLOAD")
    assert job.versions["modelCalls"] == "1"
    assert job.versions["modelRefusals"] == "1"
    assert job.versions["modelRefusalCodes"] == "UNMASKED_PAYLOAD"
    assert job.versions["model.profile"] == "deterministic/lexical-trigram-v1@1;prompt=embed-v0"
    assert "0500001234" not in repr(job.versions)


def test_a_successful_job_records_its_model_versions() -> None:
    gw = ModelGateway(DeterministicProvider(), CostMeter(0.0, 0.0))

    def handler(_: dict[str, Any]) -> HandlerOutput:
        gw.embed("profile", ["Skills: SQL"], prompt_version="embed-v0")
        return HandlerOutput({"dims": 256}, {"embedder": "lexical-trigram-v1"})

    job = _run(handler)
    assert job.status is JobStatus.SUCCEEDED
    assert job.versions["embedder"] == "lexical-trigram-v1"
    assert job.versions["modelCalls"] == "1" and job.versions["modelRefusals"] == "0"


def test_an_unexpected_error_is_logged_without_its_message(
    caplog: pytest.LogCaptureFixture,
) -> None:
    def handler(_: dict[str, Any]) -> HandlerOutput:
        raise ValueError("CV text: Sarah Example 0500001234")

    caplog.set_level(logging.DEBUG)
    job = _run(handler)
    assert job.error_code == "INTERNAL_ERROR"
    dumped = " ".join(f"{r.getMessage()} {r.__dict__}" for r in caplog.records)
    assert "0500001234" not in dumped and "Sarah" not in dumped
    assert "ValueError" in dumped


def test_installed_log_scrubbing_masks_identifiers_on_every_handler() -> None:
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    root = logging.getLogger()
    root.addHandler(handler)
    try:
        install()
        assert any(isinstance(f, PiiScrubFilter) for f in handler.filters)
        logging.getLogger("makanna.any.child").warning("contact Name: Sarah Example 0500001234")
        out = stream.getvalue()
        assert "0500001234" not in out and "Sarah" not in out
    finally:
        root.removeHandler(handler)
