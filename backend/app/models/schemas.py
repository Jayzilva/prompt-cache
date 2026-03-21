from pydantic import BaseModel, Field
from enum import Enum
from datetime import datetime


class Provider(str, Enum):
    OPENAI = "openai"
    GROQ = "groq"


class KeyHealth(str, Enum):
    ACTIVE = "active"
    RATE_LIMITED = "rate_limited"
    DEGRADED = "degraded"
    DISABLED = "disabled"


class RequestStatus(str, Enum):
    RECEIVED = "received"
    QUEUED = "queued"
    PROCESSING = "processing"
    STREAMING = "streaming"
    COMPLETED = "completed"
    FAILED = "failed"


class Priority(str, Enum):
    CRITICAL = "critical"
    HIGH = "high"
    NORMAL = "normal"
    LOW = "low"
    BATCH = "batch"


# Chat completion request (OpenAI-compatible)
class ChatMessage(BaseModel):
    role: str
    content: str


class ChatCompletionRequest(BaseModel):
    model: str = "gpt-4o-mini"
    messages: list[ChatMessage]
    temperature: float = 1.0
    max_tokens: int | None = None
    stream: bool = False
    priority: Priority = Priority.NORMAL


class ChatCompletionChoice(BaseModel):
    index: int
    message: ChatMessage
    finish_reason: str | None = None


class UsageInfo(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0


class ChatCompletionResponse(BaseModel):
    id: str
    object: str = "chat.completion"
    created: int
    model: str
    choices: list[ChatCompletionChoice]
    usage: UsageInfo | None = None
    provider: str = ""
    key_id: str = ""
    cached: bool = False
    request_id: str = ""


# Key management
class ApiKeyInfo(BaseModel):
    id: str
    provider: Provider
    masked_key: str
    health: KeyHealth
    rpm_used: int = 0
    rpm_limit: int = 0
    tpm_used: int = 0
    tpm_limit: int = 0
    total_requests: int = 0
    total_errors: int = 0
    error_rate: float = 0.0
    last_used: datetime | None = None
    cooldown_until: datetime | None = None


class ApiKeyCreate(BaseModel):
    provider: Provider
    key: str
    rpm_limit: int = 60
    tpm_limit: int = 100000


class ApiKeyUpdate(BaseModel):
    health: KeyHealth | None = None
    rpm_limit: int | None = None
    tpm_limit: int | None = None


# Request tracking
class RequestRecord(BaseModel):
    id: str
    status: RequestStatus
    provider: str = ""
    model: str = ""
    key_id: str = ""
    priority: Priority = Priority.NORMAL
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None
    ttft_ms: float | None = None
    total_ms: float | None = None
    prompt_tokens: int = 0
    completion_tokens: int = 0
    retries: int = 0
    error: str | None = None
    cached: bool = False


# Queue stats
class QueueStats(BaseModel):
    depth: int = 0
    processing: int = 0
    completed: int = 0
    failed: int = 0
    throughput_rpm: float = 0.0
    by_priority: dict[str, int] = {}


# Cache stats
class CacheStats(BaseModel):
    entries: int = 0
    hit_count: int = 0
    miss_count: int = 0
    hit_rate: float = 0.0
    max_size: int = 0


# System health
class ProviderHealth(BaseModel):
    provider: str
    status: str = "healthy"
    active_keys: int = 0
    total_keys: int = 0
    circuit_state: str = "closed"
    error_rate: float = 0.0
    avg_latency_ms: float = 0.0


class SystemHealth(BaseModel):
    status: str = "healthy"
    uptime_seconds: float = 0.0
    providers: list[ProviderHealth] = []
    queue: QueueStats = QueueStats()
    cache: CacheStats = CacheStats()


# Dashboard summary
class DashboardSummary(BaseModel):
    total_requests: int = 0
    active_requests: int = 0
    avg_latency_ms: float = 0.0
    error_rate: float = 0.0
    cache_hit_rate: float = 0.0
    providers: list[ProviderHealth] = []
    queue: QueueStats = QueueStats()
    recent_requests: list[RequestRecord] = []
