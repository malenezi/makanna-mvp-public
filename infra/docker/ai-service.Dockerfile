FROM python:3.13-slim
RUN pip install --no-cache-dir uv
WORKDIR /app
COPY apps/ai-service/ .
RUN uv sync --frozen --no-dev
USER nobody
EXPOSE 8000
CMD ["uv", "run", "--no-dev", "uvicorn", "makanna_ai.main:app", "--host", "0.0.0.0", "--port", "8000"]
