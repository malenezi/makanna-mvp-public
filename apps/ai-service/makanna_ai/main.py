from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

app = FastAPI(title="MAKANNA AI service", version="0.0.0", docs_url="/docs")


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
def ready() -> dict[str, object]:
    return {"status": "ok", "checks": {}}
