# AI service image (A01–A08). Same image for CI, portable staging and later environments (T-11-06).
# Ubuntu 24.04 gives Python 3.12 and Tesseract 5.3.4 with the ara/eng data whose hashes are pinned in
# makanna_ai/ingestion/ocr.py. Model files are not baked in: they are mounted read-only and verified
# against their manifests at start-up. No credentials are baked in.
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_PROJECT_ENVIRONMENT=/app/.venv
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3.12 python3.12-venv python3-pip \
      tesseract-ocr tesseract-ocr-ara tesseract-ocr-eng ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && rm -f /usr/lib/python3.12/EXTERNALLY-MANAGED
# Optional build secret "build_ca": a CA bundle for build hosts behind a TLS-inspecting proxy. Unused in CI.
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -s /run/secrets/build_ca ]; then export PIP_CERT=/run/secrets/build_ca; fi \
 && python3.12 -m pip install --no-cache-dir uv==0.11.32
WORKDIR /app
COPY apps/ai-service/pyproject.toml apps/ai-service/uv.lock ./
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -s /run/secrets/build_ca ]; then export SSL_CERT_FILE=/run/secrets/build_ca; fi \
 && uv sync --frozen --no-dev --no-install-project --extra ner --extra embeddings --extra ocr --python python3.12
COPY apps/ai-service/ .
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -s /run/secrets/build_ca ]; then export SSL_CERT_FILE=/run/secrets/build_ca; fi \
 && uv sync --frozen --no-dev --extra ner --extra embeddings --extra ocr --python python3.12 \
 && mkdir -p /var/lib/makanna && chown nobody:nogroup /var/lib/makanna
USER nobody
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --retries=30 CMD ["/app/.venv/bin/python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/live', timeout=2)"]
CMD ["/app/.venv/bin/uvicorn", "makanna_ai.main:app", "--host", "0.0.0.0", "--port", "8000"]
