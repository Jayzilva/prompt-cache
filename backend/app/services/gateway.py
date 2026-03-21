import uuid
import time
import logging
import hashlib
import json
from datetime import datetime, timezone
from collections import deque, OrderedDict
from collections.abc import AsyncIterator

from app.models.schemas import (
    ChatCompletionRequest,
    ChatCompletionResponse,
    RequestRecord,
    RequestStatus,
    Provider,
    QueueStats,
    CacheStats,
    DashboardSummary,
    ProviderHealth,
)
from app.providers.openai_provider import OpenAIProvider
from app.providers.groq_provider import GroqProvider
from app.services.key_pool import key_pool
from app.config import settings

logger = logging.getLogger("llm_gateway")


class LRUCache:
    def __init__(self, max_size: int = 1000, ttl: int = 3600):
        self._cache: OrderedDict[str, tuple[float, ChatCompletionResponse]] = OrderedDict()
        self._max_size = max_size
        self._ttl = ttl
        self.hit_count = 0
        self.miss_count = 0

    def _make_key(self, request: ChatCompletionRequest) -> str:
        key_data = json.dumps({
            "model": request.model,
            "messages": [{"role": m.role, "content": m.content} for m in request.messages],
            "temperature": request.temperature,
            "max_tokens": request.max_tokens,
        }, sort_keys=True)
        return hashlib.sha256(key_data.encode()).hexdigest()

    def get(self, request: ChatCompletionRequest) -> ChatCompletionResponse | None:
        key = self._make_key(request)
        if key not in self._cache:
            self.miss_count += 1
            return None
        ts, response = self._cache[key]
        if time.time() - ts > self._ttl:
            del self._cache[key]
            self.miss_count += 1
            return None
        self._cache.move_to_end(key)
        self.hit_count += 1
        return response

    def put(self, request: ChatCompletionRequest, response: ChatCompletionResponse):
        key = self._make_key(request)
        self._cache[key] = (time.time(), response)
        self._cache.move_to_end(key)
        if len(self._cache) > self._max_size:
            self._cache.popitem(last=False)

    def clear(self):
        self._cache.clear()
        self.hit_count = 0
        self.miss_count = 0

    @property
    def stats(self) -> CacheStats:
        total = self.hit_count + self.miss_count
        return CacheStats(
            entries=len(self._cache),
            hit_count=self.hit_count,
            miss_count=self.miss_count,
            hit_rate=self.hit_count / total if total > 0 else 0.0,
            max_size=self._max_size,
        )


class GatewayService:
    def __init__(self):
        self.openai = OpenAIProvider()
        self.groq = GroqProvider()
        self.cache = LRUCache(
            max_size=settings.cache_max_size,
            ttl=settings.cache_ttl,
        )
        self._requests: deque[RequestRecord] = deque(maxlen=1000)
        self._active_count = 0
        self._start_time = time.time()

    def _resolve_provider(self, model: str) -> tuple[str, Provider]:
        """Determine which provider handles this model."""
        if self.groq.supports_model(model):
            return model, Provider.GROQ
        if self.openai.supports_model(model):
            return model, Provider.OPENAI
        # Default to OpenAI
        return model, Provider.OPENAI

    def _get_provider_instance(self, provider: Provider):
        if provider == Provider.OPENAI:
            return self.openai
        return self.groq

    async def chat_completion(self, request: ChatCompletionRequest) -> ChatCompletionResponse:
        request_id = uuid.uuid4().hex[:12]
        model, provider = self._resolve_provider(request.model)
        start = time.time()

        record = RequestRecord(
            id=request_id,
            status=RequestStatus.RECEIVED,
            provider=provider.value,
            model=model,
            priority=request.priority,
            created_at=datetime.now(timezone.utc),
        )

        # Check cache (non-streaming only)
        if not request.stream:
            cached = self.cache.get(request)
            if cached:
                record.status = RequestStatus.COMPLETED
                record.completed_at = datetime.now(timezone.utc)
                record.total_ms = (time.time() - start) * 1000
                record.cached = True
                self._requests.appendleft(record)
                cached.cached = True
                cached.request_id = request_id
                return cached

        # Get API key
        api_key = key_pool.get_key(provider)
        if not api_key:
            # Try failover to other provider
            failover_provider = Provider.GROQ if provider == Provider.OPENAI else Provider.OPENAI
            api_key = key_pool.get_key(failover_provider)
            if api_key:
                provider = failover_provider
                provider_instance = self._get_provider_instance(provider)
                # Remap model for failover
                if provider == Provider.GROQ:
                    model = "llama-3.3-70b-versatile"
                else:
                    model = "gpt-4o-mini"
                request_copy = request.model_copy(update={"model": model})
                record.provider = provider.value
                record.model = model
            else:
                record.status = RequestStatus.FAILED
                record.error = "No available API keys"
                record.completed_at = datetime.now(timezone.utc)
                record.total_ms = (time.time() - start) * 1000
                self._requests.appendleft(record)
                raise RuntimeError("No available API keys for any provider")
        else:
            request_copy = request.model_copy(update={"model": model})
            provider_instance = self._get_provider_instance(provider)

        record.key_id = api_key.id
        record.status = RequestStatus.PROCESSING
        record.started_at = datetime.now(timezone.utc)
        self._active_count += 1

        retries = 0
        last_error = None
        try:
            while retries <= settings.max_retries:
                try:
                    api_key.record_request()
                    response = await provider_instance.chat_completion(request_copy, api_key.key)
                    response.provider = provider.value
                    response.key_id = api_key.masked_key
                    response.request_id = request_id

                    if response.usage:
                        api_key.record_tokens(response.usage.total_tokens)
                        record.prompt_tokens = response.usage.prompt_tokens
                        record.completion_tokens = response.usage.completion_tokens

                    # Cache the response
                    self.cache.put(request, response)

                    record.status = RequestStatus.COMPLETED
                    record.completed_at = datetime.now(timezone.utc)
                    record.total_ms = (time.time() - start) * 1000
                    record.retries = retries
                    self._requests.appendleft(record)
                    return response

                except Exception as e:
                    last_error = e
                    error_str = str(e)
                    is_rate_limit = "429" in error_str or "rate" in error_str.lower()
                    api_key.record_error(is_rate_limit=is_rate_limit)
                    retries += 1
                    if retries > settings.max_retries:
                        break
                    # Try next key
                    next_key = key_pool.get_key(provider)
                    if next_key:
                        api_key = next_key
                        record.key_id = api_key.id
                    logger.warning(f"Retry {retries}/{settings.max_retries} for {request_id}: {e}")

            record.status = RequestStatus.FAILED
            record.error = str(last_error)
            record.completed_at = datetime.now(timezone.utc)
            record.total_ms = (time.time() - start) * 1000
            record.retries = retries
            self._requests.appendleft(record)
            raise RuntimeError(f"All retries exhausted: {last_error}")

        finally:
            self._active_count -= 1

    async def chat_completion_stream(
        self, request: ChatCompletionRequest
    ) -> AsyncIterator[str]:
        request_id = uuid.uuid4().hex[:12]
        model, provider = self._resolve_provider(request.model)
        start = time.time()

        api_key = key_pool.get_key(provider)
        if not api_key:
            raise RuntimeError("No available API keys")

        provider_instance = self._get_provider_instance(provider)
        request_copy = request.model_copy(update={"model": model})

        record = RequestRecord(
            id=request_id,
            status=RequestStatus.STREAMING,
            provider=provider.value,
            model=model,
            key_id=api_key.id,
            priority=request.priority,
            created_at=datetime.now(timezone.utc),
            started_at=datetime.now(timezone.utc),
        )

        api_key.record_request()
        self._active_count += 1
        first_token = True
        try:
            async for chunk in provider_instance.chat_completion_stream(request_copy, api_key.key):
                if first_token:
                    record.ttft_ms = (time.time() - start) * 1000
                    first_token = False
                yield chunk
            record.status = RequestStatus.COMPLETED
            record.completed_at = datetime.now(timezone.utc)
            record.total_ms = (time.time() - start) * 1000
        except Exception as e:
            record.status = RequestStatus.FAILED
            record.error = str(e)
            record.completed_at = datetime.now(timezone.utc)
            record.total_ms = (time.time() - start) * 1000
            api_key.record_error()
            raise
        finally:
            self._active_count -= 1
            self._requests.appendleft(record)

    def get_requests(self, limit: int = 50, status: RequestStatus | None = None) -> list[RequestRecord]:
        records = list(self._requests)
        if status:
            records = [r for r in records if r.status == status]
        return records[:limit]

    def get_request_by_id(self, request_id: str) -> RequestRecord | None:
        for r in self._requests:
            if r.id == request_id:
                return r
        return None

    def get_queue_stats(self) -> QueueStats:
        records = list(self._requests)
        completed = sum(1 for r in records if r.status == RequestStatus.COMPLETED)
        failed = sum(1 for r in records if r.status == RequestStatus.FAILED)
        by_priority = {}
        for r in records:
            by_priority[r.priority.value] = by_priority.get(r.priority.value, 0) + 1
        return QueueStats(
            depth=0,
            processing=self._active_count,
            completed=completed,
            failed=failed,
            by_priority=by_priority,
        )

    def get_dashboard_summary(self) -> DashboardSummary:
        records = list(self._requests)
        total = len(records)
        completed = [r for r in records if r.status == RequestStatus.COMPLETED]
        failed = [r for r in records if r.status == RequestStatus.FAILED]
        avg_latency = 0.0
        if completed:
            latencies = [r.total_ms for r in completed if r.total_ms]
            avg_latency = sum(latencies) / len(latencies) if latencies else 0.0

        providers_health_data = key_pool.get_providers_health()
        providers = []
        for name, data in providers_health_data.items():
            providers.append(ProviderHealth(
                provider=name,
                status="healthy" if data["active_keys"] > 0 else "down",
                active_keys=data["active_keys"],
                total_keys=data["total_keys"],
                error_rate=round(data["error_rate"], 4),
            ))

        return DashboardSummary(
            total_requests=total,
            active_requests=self._active_count,
            avg_latency_ms=round(avg_latency, 2),
            error_rate=round(len(failed) / total, 4) if total > 0 else 0.0,
            cache_hit_rate=round(self.cache.stats.hit_rate, 4),
            providers=providers,
            queue=self.get_queue_stats(),
            recent_requests=records[:20],
        )


# Singleton
gateway = GatewayService()
