import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.models.schemas import Provider
from app.services.key_pool import key_pool
from app.routers import chat, keys, dashboard

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("llm_gateway")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Register API keys from environment
    if settings.openai_api_key:
        key_pool.add_key(Provider.OPENAI, settings.openai_api_key, rpm_limit=500, tpm_limit=200000)
        logger.info("Registered OpenAI primary key")
    if settings.backup_openai_api_key:
        key_pool.add_key(Provider.OPENAI, settings.backup_openai_api_key, rpm_limit=500, tpm_limit=200000)
        logger.info("Registered OpenAI backup key")
    if settings.groq_key1:
        key_pool.add_key(Provider.GROQ, settings.groq_key1, rpm_limit=30, tpm_limit=15000)
        logger.info("Registered Groq key 1")
    if settings.groq_key2:
        key_pool.add_key(Provider.GROQ, settings.groq_key2, rpm_limit=30, tpm_limit=15000)
        logger.info("Registered Groq key 2")

    all_keys = key_pool.get_all_keys()
    logger.info(f"Key pool initialized with {len(all_keys)} keys")
    for k in all_keys:
        logger.info(f"  {k.provider}: {k.masked_key} ({k.health})")

    yield


app = FastAPI(
    title="LLM Gateway",
    description="Multi-user LLM API management with key pooling, failover, and caching",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router)
app.include_router(keys.router)
app.include_router(dashboard.router)


@app.get("/")
async def root():
    return {
        "service": "LLM Gateway",
        "version": "0.1.0",
        "docs": "/docs",
    }
