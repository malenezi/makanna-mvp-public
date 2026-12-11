from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration from the environment. The model provider stays configurable (OD-03)."""

    model_config = SettingsConfigDict(env_prefix="MAKANNA_AI_")

    llm_provider: str = "none"
    llm_model: str = ""
    embedding_model: str = ""
    log_level: str = "info"


settings = Settings()
