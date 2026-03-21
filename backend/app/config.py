from pydantic_settings import BaseSettings
from pydantic import Field


class Settings(BaseSettings):
    # OpenAI
    openai_api_key: str = Field(default="")
    backup_openai_api_key: str = Field(default="")

    # Groq
    groq_key1: str = Field(default="")
    groq_key2: str = Field(default="")

    # Server
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: list[str] = ["http://localhost:3000"]

    # Queue
    max_concurrency_per_provider: int = 10
    request_timeout: int = 30
    streaming_timeout: int = 120
    max_queue_depth: int = 100

    # Cache
    cache_ttl: int = 3600
    cache_max_size: int = 1000

    # Retry
    max_retries: int = 3
    retry_base_delay: float = 1.0
    retry_max_delay: float = 60.0

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
