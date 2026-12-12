from pydantic_settings import BaseSettings, SettingsConfigDict

# Spending ceiling allowed by the current approvals (SAR per month). No provider is contracted, so
# it is 0: configuration may lower caps but never raise them above this. Raising it is a reviewed
# code change after Gate 1 (OD-05), not an environment variable.
APPROVED_MONTHLY_COST_CEILING = 0.0
DEV_ENVIRONMENTS = ("development", "test")


class Settings(BaseSettings):
    """Configuration from the environment. The model provider stays configurable (OD-05)."""

    model_config = SettingsConfigDict(env_prefix="MAKANNA_AI_")

    llm_provider: str = "none"
    llm_model: str = ""
    embedding_model: str = ""
    # T-05-07 embeddings, through the gateway. "deterministic" is the hashed-trigram stand-in
    # (development and tests only, refused in production); "local-onnx" runs one of the two Gate 1
    # candidates at its benchmarked revision from a verified local directory (OD-05 decides which).
    embedding_provider: str = "deterministic"
    embedding_model_dir: str = ""
    log_level: str = "info"
    # T-05-01: shared secret for signed service calls (>= 32 characters, supplied at run time,
    # never committed) and core's base URL for result callbacks. Without a secret every job call
    # is refused.
    service_secret: str = ""
    core_base_url: str = ""
    environment: str = "development"
    # T-05-02 cost caps (AI-14), provisional configuration, not policy. In SAR. A monthly cap of 0
    # means no paid model call can run (no provider is contracted); free local calls still pass.
    monthly_cost_cap: float = 0.0
    request_cost_cap: float = 0.0
    cost_alert_ratio: float = 0.8
    # Privacy gap 5: durable month totals in a file shared by every worker (a persistent volume in
    # staging and production). Required in production and whenever the monthly cap is above 0.
    cost_ledger_path: str = ""
    # T-05-04 ingestion. The malware scanner is mandatory; the default is ClamAV, so a missing or
    # unreachable scanner refuses every file. The EICAR-only stand-in is for local development and
    # tests and is refused in any other environment.
    scanner: str = "clamd"
    clamd_host: str = ""
    clamd_port: int = 3310
    clamd_timeout_s: float = 30.0
    # Official ClamAV signatures older than this refuse every file (provisional configuration).
    clamd_max_signature_age_hours: int = 48
    # A clamd loaded only with locally built test signatures (EICAR, synthetic markers) may be used
    # in development and tests to exercise the real engine. Its scans are recorded as
    # ``test-signatures`` and never count as a security scan; refused in any other environment.
    allow_test_signatures: bool = False
    ingest_timeout_s: float = 30.0
    ingest_memory_mb: int = 1024
    ingest_cpu_s: int = 20
    ingest_max_parallel: int = 4
    ingest_queue_wait_s: float = 60.0
    # Arabic and English OCR of scanned PDFs (D-16). "none" leaves scanned PDFs unsupported;
    # "tesseract" needs the binary and the pinned ara/eng data, checked at start-up.
    ocr_backend: str = "none"
    ocr_tessdata_dir: str = "/usr/share/tesseract-ocr/5/tessdata"
    ocr_max_pages: int = 5
    ocr_min_confidence: float = 70.0
    # T-05-05 skill extraction. The lexicon belongs to one taxonomy version; the development sample
    # is refused in production. Thresholds are provisional (increment 3 design §5).
    extraction_lexicon: str = "dev-sample-v0"
    extraction_review_below: float = 0.75
    extraction_suggest_min: float = 0.50
    # Vacancy classification (T-05-06), provisional configuration (doc 16 rule).
    vacancy_max_occupations: int = 3
    vacancy_occupation_min_score: float = 0.15
    vacancy_category_high: float = 0.75
    vacancy_category_medium: float = 0.45
    # NER masking layer (privacy gap 1). "none" until model files are supplied; "onnx" (production
    # adapter, extra "ner") or "transformers" reads verified local directories (comma-separated,
    # one per language model, each manifest naming its script). Never downloads.
    ner_backend: str = "none"
    ner_model_dirs: str = ""

    def check(self) -> None:
        if self.service_secret and len(self.service_secret) < 32:
            raise ValueError("MAKANNA_AI_SERVICE_SECRET must be at least 32 characters")
        if self.environment == "production" and not self.service_secret:
            raise ValueError("MAKANNA_AI_SERVICE_SECRET is required in production")
        if self.monthly_cost_cap < 0 or self.request_cost_cap < 0:
            raise ValueError("Cost caps must be zero or more")
        if self.monthly_cost_cap > APPROVED_MONTHLY_COST_CEILING:
            raise ValueError("MAKANNA_AI_MONTHLY_COST_CAP is above the approved ceiling")
        if self.request_cost_cap > self.monthly_cost_cap:
            raise ValueError("MAKANNA_AI_REQUEST_COST_CAP cannot exceed the monthly cap")
        if self.scanner not in ("clamd", "eicar-only-dev"):
            raise ValueError("MAKANNA_AI_SCANNER must be clamd or eicar-only-dev")
        if self.scanner != "clamd" and self.environment not in DEV_ENVIRONMENTS:
            raise ValueError("The development scanner stand-in is only allowed in development")
        if self.allow_test_signatures and self.environment not in DEV_ENVIRONMENTS:
            raise ValueError("Test signatures are only allowed in development")
        if not 1 <= self.clamd_max_signature_age_hours <= 168:
            raise ValueError("MAKANNA_AI_CLAMD_MAX_SIGNATURE_AGE_HOURS must be 1 to 168")
        if self.environment == "production" and not self.clamd_host:
            raise ValueError("MAKANNA_AI_CLAMD_HOST is required in production")
        if not self.cost_ledger_path and (
            self.monthly_cost_cap > 0 or self.environment == "production"
        ):
            raise ValueError("MAKANNA_AI_COST_LEDGER_PATH is required when spending is possible")
        if not 0 < self.cost_alert_ratio < 1:
            raise ValueError("MAKANNA_AI_COST_ALERT_RATIO must be between 0 and 1")
        if self.ocr_backend not in ("none", "tesseract"):
            raise ValueError("MAKANNA_AI_OCR_BACKEND must be none or tesseract")
        if self.embedding_provider not in ("deterministic", "local-onnx"):
            raise ValueError("MAKANNA_AI_EMBEDDING_PROVIDER must be deterministic or local-onnx")
        if self.embedding_provider == "deterministic" and self.environment == "production":
            raise ValueError("The deterministic embedding stand-in is refused in production")
        if self.embedding_provider == "local-onnx" and not self.embedding_model_dir:
            raise ValueError("MAKANNA_AI_EMBEDDING_MODEL_DIR is required for local-onnx")


settings = Settings()
