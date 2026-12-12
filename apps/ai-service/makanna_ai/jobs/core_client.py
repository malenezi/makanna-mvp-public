"""Signed calls from the AI service to core about one job (T-06-02).

Core releases a job's input and accepts its derived artifacts only for a job that is still open,
whose document is still waiting and whose owner still consents (BR-05). Every call is signed with
the service secret and names the job; nothing here logs request or response bodies.
"""

from __future__ import annotations

import base64
import json
from dataclasses import dataclass
from typing import Any, Protocol

import httpx

from makanna_ai.masking.fingerprints import KnownFingerprints, from_wire
from makanna_ai.security.signature import SIGNATURE_HEADER, sign_request

MAX_INPUT_RESPONSE_BYTES = 8 * 1024 * 1024  # base64 of a 5 MB file plus a small envelope


class CoreRefusedError(Exception):
    """Core refused the call: the job is no longer allowed to run (consent, state, ownership)."""


class CoreUnavailableError(Exception):
    """Core could not be reached or answered unexpectedly; a later attempt may succeed."""


@dataclass(frozen=True)
class CvInput:
    document_id: str
    content_type: str
    content: bytes
    # Keyed fingerprints of the person's own name and email (never the values, doc 04 §8): masking
    # finds and masks them wherever they appear.
    fingerprints: KnownFingerprints


@dataclass(frozen=True)
class VacancyInput:
    vacancy_id: str
    title: str
    description: str
    # The vacancy's version when core released it; core refuses suggestions for another version.
    version: int


@dataclass(frozen=True)
class EmbeddingSegment:
    kind: str  # skill | occupation | title
    ar: str
    en: str


@dataclass(frozen=True)
class EmbeddingInput:
    subject_type: str  # candidate | vacancy
    subject_id: str
    input_hash: str  # core's hash of the segments; echoed back so core refuses stale vectors
    segments: tuple[EmbeddingSegment, ...]


EMBEDDING_KINDS = ("skill", "occupation", "title")
MAX_EMBEDDING_RESPONSE_BYTES = 256 * 1024


class EmbeddingCoreClient(Protocol):
    def embedding_input(self, job_id: str, subject: str) -> EmbeddingInput: ...

    def put_embedding(self, job_id: str, subject: str, body: dict[str, Any]) -> None: ...


@dataclass(frozen=True)
class SkillItem:
    code: str
    ar: str
    en: str


@dataclass(frozen=True)
class SkillPage:
    taxonomy_version: str
    page: int
    pages: int
    input_hash: str  # core's hash of this page; echoed back so core refuses stale vectors
    items: tuple[SkillItem, ...]


MAX_SKILL_PAGE_ITEMS = 64
MAX_SKILL_PAGE_RESPONSE_BYTES = 256 * 1024


class SkillEmbeddingCoreClient(Protocol):
    def skill_page(self, job_id: str, page: int) -> SkillPage: ...

    def put_skill_embeddings(self, job_id: str, page: int, body: dict[str, Any]) -> None: ...


MAX_MATCH_INPUT_BYTES = 8 * 1024 * 1024


class MatchCoreClient(Protocol):
    def match_input(self, job_id: str) -> dict[str, Any]: ...

    def put_match_results(self, job_id: str, body: dict[str, Any]) -> None: ...


class CoreClient(Protocol):
    def cv_input(self, job_id: str) -> CvInput: ...

    def put_cv_artifacts(self, job_id: str, body: dict[str, Any]) -> None: ...


class VacancyCoreClient(Protocol):
    def vacancy_input(self, job_id: str) -> VacancyInput: ...

    def put_vacancy_suggestions(self, job_id: str, body: dict[str, Any]) -> None: ...


def cv_input_path(job_id: str) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/cv-input"


def cv_artifacts_path(job_id: str) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/cv-artifacts"


def vacancy_input_path(job_id: str) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/vacancy-input"


def vacancy_suggestions_path(job_id: str) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/vacancy-suggestions"


MAX_VACANCY_RESPONSE_BYTES = 256 * 1024


# One pair of routes per owning module: profile (candidates) and vacancy (vacancies).
EMBEDDING_SUBJECTS = ("profile", "vacancy")


def embedding_input_path(job_id: str, subject: str) -> str:
    if subject not in EMBEDDING_SUBJECTS:
        raise ValueError(subject)
    return f"/api/v1/internal/ai-jobs/{job_id}/{subject}-embedding-input"


def embedding_path(job_id: str, subject: str) -> str:
    if subject not in EMBEDDING_SUBJECTS:
        raise ValueError(subject)
    return f"/api/v1/internal/ai-jobs/{job_id}/{subject}-embedding"


def skill_page_path(job_id: str, page: int) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/skill-embedding-input/{int(page)}"


def skill_embeddings_path(job_id: str, page: int) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/skill-embeddings/{int(page)}"


def match_input_path(job_id: str) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/match-input"


def match_results_path(job_id: str) -> str:
    return f"/api/v1/internal/ai-jobs/{job_id}/match-results"


class HttpCoreClient:
    def __init__(self, base_url: str, secret: str, client: httpx.Client | None = None) -> None:
        self._base = base_url.rstrip("/")
        self._secret = secret
        self._client = client or httpx.Client(timeout=30.0)

    def _send(self, method: str, path: str, body: bytes) -> httpx.Response:
        headers = {SIGNATURE_HEADER: sign_request(self._secret, method, path, body)}
        if body:
            headers["content-type"] = "application/json"
        try:
            res = self._client.request(method, self._base + path, content=body, headers=headers)
        except httpx.HTTPError:
            raise CoreUnavailableError("NETWORK") from None
        if res.status_code in (404, 409):
            raise CoreRefusedError(str(res.status_code))
        if res.status_code != 200:
            raise CoreUnavailableError(str(res.status_code))
        return res

    def cv_input(self, job_id: str) -> CvInput:
        res = self._send("GET", cv_input_path(job_id), b"")
        if len(res.content) > MAX_INPUT_RESPONSE_BYTES:
            raise CoreUnavailableError("TOO_LARGE")
        try:
            data = res.json()
            content = base64.b64decode(data["content"], validate=True)
            fp = data["fingerprints"]
            fingerprints = from_wire(fp["key"], fp["items"])
            return CvInput(str(data["documentId"]), str(data["contentType"]), content, fingerprints)
        except (ValueError, KeyError, TypeError, AttributeError):
            raise CoreUnavailableError("MALFORMED") from None

    def put_cv_artifacts(self, job_id: str, body: dict[str, Any]) -> None:
        raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode()
        self._send("PUT", cv_artifacts_path(job_id), raw)

    def vacancy_input(self, job_id: str) -> VacancyInput:
        res = self._send("GET", vacancy_input_path(job_id), b"")
        if len(res.content) > MAX_VACANCY_RESPONSE_BYTES:
            raise CoreUnavailableError("TOO_LARGE")
        try:
            data = res.json()
            title, description = data["title"], data["description"]
            version = data["version"]
            if not isinstance(title, str) or not isinstance(description, str):
                raise TypeError("text")
            if not isinstance(version, int) or isinstance(version, bool):
                raise TypeError("version")
            return VacancyInput(str(data["vacancyId"]), title, description, version)
        except (ValueError, KeyError, TypeError, AttributeError):
            raise CoreUnavailableError("MALFORMED") from None

    def put_vacancy_suggestions(self, job_id: str, body: dict[str, Any]) -> None:
        raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode()
        self._send("PUT", vacancy_suggestions_path(job_id), raw)

    def embedding_input(self, job_id: str, subject: str) -> EmbeddingInput:
        res = self._send("GET", embedding_input_path(job_id, subject), b"")
        if len(res.content) > MAX_EMBEDDING_RESPONSE_BYTES:
            raise CoreUnavailableError("TOO_LARGE")
        try:
            data = res.json()
            segments = tuple(
                EmbeddingSegment(str(x["kind"]), str(x.get("ar") or ""), str(x.get("en") or ""))
                for x in data["segments"]
            )
            if any(x.kind not in EMBEDDING_KINDS for x in segments):
                raise ValueError("kind")
            if data["subjectType"] not in ("candidate", "vacancy"):
                raise ValueError("subject")
            return EmbeddingInput(
                str(data["subjectType"]), str(data["subjectId"]), str(data["inputHash"]), segments
            )
        except (ValueError, KeyError, TypeError, AttributeError):
            raise CoreUnavailableError("MALFORMED") from None

    def put_embedding(self, job_id: str, subject: str, body: dict[str, Any]) -> None:
        raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode()
        self._send("PUT", embedding_path(job_id, subject), raw)

    def skill_page(self, job_id: str, page: int) -> SkillPage:
        res = self._send("GET", skill_page_path(job_id, page), b"")
        if len(res.content) > MAX_SKILL_PAGE_RESPONSE_BYTES:
            raise CoreUnavailableError("TOO_LARGE")
        try:
            data = res.json()
            items = tuple(
                SkillItem(str(x["code"]), str(x.get("ar") or ""), str(x.get("en") or ""))
                for x in data["items"]
            )
            if len(items) > MAX_SKILL_PAGE_ITEMS:
                raise ValueError("items")
            return SkillPage(
                str(data["taxonomyVersion"]),
                int(data["page"]),
                int(data["pages"]),
                str(data["inputHash"]),
                items,
            )
        except (ValueError, KeyError, TypeError, AttributeError):
            raise CoreUnavailableError("MALFORMED") from None

    def put_skill_embeddings(self, job_id: str, page: int, body: dict[str, Any]) -> None:
        raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode()
        self._send("PUT", skill_embeddings_path(job_id, page), raw)

    def match_input(self, job_id: str) -> dict[str, Any]:
        res = self._send("GET", match_input_path(job_id), b"")
        if len(res.content) > MAX_MATCH_INPUT_BYTES:
            raise CoreUnavailableError("TOO_LARGE")
        try:
            data = res.json()
        except ValueError:
            raise CoreUnavailableError("MALFORMED") from None
        if not isinstance(data, dict):
            raise CoreUnavailableError("MALFORMED")
        return data

    def put_match_results(self, job_id: str, body: dict[str, Any]) -> None:
        raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False).encode()
        self._send("PUT", match_results_path(job_id), raw)
