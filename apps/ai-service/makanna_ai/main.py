from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from makanna_ai.extraction.config import build_extractor, build_vacancy_extractor
from makanna_ai.gateway import build_gateway
from makanna_ai.ingestion import allow_dev_scanner, build_limits, build_scanner
from makanna_ai.ingestion.config import build_ocr
from makanna_ai.ingestion.scan import ScanUnavailableError
from makanna_ai.jobs.api import build_router
from makanna_ai.jobs.callback import HttpCallbackSender
from makanna_ai.jobs.core_client import HttpCoreClient
from makanna_ai.jobs.embed import build_embed, build_embed_skills
from makanna_ai.jobs.extract_vacancy import build_extract_vacancy
from makanna_ai.jobs.match_vacancy import build_match_vacancy
from makanna_ai.jobs.model import JobType
from makanna_ai.jobs.process_cv import build_process_cv
from makanna_ai.jobs.runner import JobRunner
from makanna_ai.jobs.store import InMemoryJobStore
from makanna_ai.logging_scrub import install as install_log_scrubbing
from makanna_ai.masking.ner import UnavailableRecognizer, build_recognizer
from makanna_ai.settings import settings

settings.check()
install_log_scrubbing(settings.log_level)
app = FastAPI(title="MAKANNA AI service", version="0.0.0", docs_url="/docs")
job_store = InMemoryJobStore()
recognizer = build_recognizer(settings.ner_backend, settings.ner_model_dirs.split(","))
gateway = build_gateway()
job_runner = JobRunner(
    job_store,
    HttpCallbackSender(settings.core_base_url, settings.service_secret)
    if settings.core_base_url and settings.service_secret
    else None,
)
if settings.core_base_url and settings.service_secret:
    # Without core and a secret there is no input to fetch: these jobs fail with NO_HANDLER.
    core_client = HttpCoreClient(settings.core_base_url, settings.service_secret)
    job_runner.register(
        JobType.EXTRACT_VACANCY,
        build_extract_vacancy(core_client, build_vacancy_extractor(settings), recognizer),
    )
    job_runner.register(
        JobType.EMBED_PROFILE, build_embed(core_client, gateway, "profile", recognizer)
    )
    job_runner.register(
        JobType.EMBED_VACANCY, build_embed(core_client, gateway, "vacancy", recognizer)
    )
    job_runner.register(JobType.EMBED_SKILLS, build_embed_skills(core_client, gateway))
    job_runner.register(JobType.MATCH_VACANCY, build_match_vacancy(core_client))
    job_runner.register(
        JobType.PROCESS_CV,
        build_process_cv(
            core_client,
            lambda: build_scanner(settings),
            build_limits(settings),
            allow_dev_scanner(settings),
            build_extractor(settings),
            recognizer,
            build_ocr(settings),
        ),
    )
app.include_router(build_router(job_store, job_runner, settings.service_secret))


@app.exception_handler(HTTPException)
async def problem_details(request: Request, exc: HTTPException) -> JSONResponse:
    """RFC 9457 problem details, matching core-api."""
    return JSONResponse(
        status_code=exc.status_code,
        media_type="application/problem+json",
        content={
            "type": f"https://makanna.invalid/problems/{exc.status_code}",
            "title": str(exc.detail),
            "status": exc.status_code,
            "instance": request.url.path,
        },
    )


@app.get("/health/live")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready")
def ready() -> JSONResponse:
    """Not ready while the configured malware scanner cannot give a trustworthy verdict."""
    try:
        status = build_scanner(settings).status()
        scanner = {"status": "ok", "trust": status.trust, "engine": status.engine}
        ok = status.trust == "production" or allow_dev_scanner(settings)
    except (ScanUnavailableError, ValueError) as e:
        scanner, ok = {"status": "unavailable", "reason": str(e)[:40]}, False
    # A configured NER layer that failed its file checks makes every masking call fail closed.
    if isinstance(recognizer, UnavailableRecognizer):
        ner, ok = {"status": "unavailable", "reason": recognizer.code}, False
    else:
        ner = {"status": "ok", "backend": recognizer.name}
    # The embedder was verified at start-up (a broken local model stops the service); the
    # deterministic stand-in is reported as development-only, never mistaken for a model.
    source = gateway.embedder or gateway.provider
    embeddings = {
        "status": "ok",
        "provider": source.name,
        "model": f"{source.model}@{source.model_version}"
        if source.name == "local-onnx"
        else "deterministic-stand-in (development-only)",
        "dimensions": gateway.embedding_dims,
    }
    return JSONResponse(
        status_code=200 if ok else 503,
        content={
            "status": "ok" if ok else "unavailable",
            "checks": {"scanner": scanner, "ner": ner, "embeddings": embeddings},
        },
    )
