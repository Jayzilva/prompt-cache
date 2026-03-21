import uuid
import time
from datetime import datetime, timezone
from collections import deque
from app.models.schemas import Provider, KeyHealth, ApiKeyInfo


class ApiKey:
    def __init__(self, provider: Provider, key: str, rpm_limit: int = 60, tpm_limit: int = 100000):
        self.id = uuid.uuid4().hex[:8]
        self.provider = provider
        self.key = key
        self.health = KeyHealth.ACTIVE
        self.rpm_limit = rpm_limit
        self.tpm_limit = tpm_limit
        self.total_requests = 0
        self.total_errors = 0
        self.last_used: datetime | None = None
        self.cooldown_until: datetime | None = None
        # Sliding window for rate tracking
        self._request_timestamps: deque[float] = deque()
        self._error_timestamps: deque[float] = deque()
        self._tokens_used: deque[tuple[float, int]] = deque()

    @property
    def masked_key(self) -> str:
        return f"...{self.key[-4:]}"

    @property
    def rpm_used(self) -> int:
        now = time.time()
        cutoff = now - 60
        while self._request_timestamps and self._request_timestamps[0] < cutoff:
            self._request_timestamps.popleft()
        return len(self._request_timestamps)

    @property
    def tpm_used(self) -> int:
        now = time.time()
        cutoff = now - 60
        while self._tokens_used and self._tokens_used[0][0] < cutoff:
            self._tokens_used.popleft()
        return sum(t[1] for t in self._tokens_used)

    @property
    def error_rate(self) -> float:
        now = time.time()
        cutoff = now - 300  # 5 minute window
        while self._error_timestamps and self._error_timestamps[0] < cutoff:
            self._error_timestamps.popleft()
        recent_errors = len(self._error_timestamps)
        # Count requests in same window
        recent_requests = sum(1 for ts in self._request_timestamps if ts >= cutoff)
        if recent_requests == 0:
            return 0.0
        return recent_errors / recent_requests

    def is_available(self) -> bool:
        if self.health == KeyHealth.DISABLED:
            return False
        if self.health == KeyHealth.RATE_LIMITED:
            if self.cooldown_until and datetime.now(timezone.utc) < self.cooldown_until:
                return False
            # Cooldown expired, reset to active
            self.health = KeyHealth.ACTIVE
            self.cooldown_until = None
        return True

    def record_request(self):
        now = time.time()
        self._request_timestamps.append(now)
        self.total_requests += 1
        self.last_used = datetime.now(timezone.utc)

    def record_tokens(self, tokens: int):
        self._tokens_used.append((time.time(), tokens))

    def record_error(self, is_rate_limit: bool = False, retry_after: float | None = None):
        self._error_timestamps.append(time.time())
        self.total_errors += 1
        if is_rate_limit:
            self.health = KeyHealth.RATE_LIMITED
            delay = retry_after or 60.0
            from datetime import timedelta
            self.cooldown_until = datetime.now(timezone.utc) + timedelta(seconds=delay)
        elif self.error_rate > 0.2:
            self.health = KeyHealth.DEGRADED

    def to_info(self) -> ApiKeyInfo:
        return ApiKeyInfo(
            id=self.id,
            provider=self.provider,
            masked_key=self.masked_key,
            health=self.health,
            rpm_used=self.rpm_used,
            rpm_limit=self.rpm_limit,
            tpm_used=self.tpm_used,
            tpm_limit=self.tpm_limit,
            total_requests=self.total_requests,
            total_errors=self.total_errors,
            error_rate=round(self.error_rate, 4),
            last_used=self.last_used,
            cooldown_until=self.cooldown_until,
        )


class KeyPoolManager:
    def __init__(self):
        self._keys: list[ApiKey] = []

    def add_key(self, provider: Provider, key: str, rpm_limit: int = 60, tpm_limit: int = 100000) -> ApiKey:
        api_key = ApiKey(provider, key, rpm_limit, tpm_limit)
        self._keys.append(api_key)
        return api_key

    def get_key(self, provider: Provider) -> ApiKey | None:
        """Least-loaded key selection: pick available key with lowest RPM usage."""
        available = [
            k for k in self._keys
            if k.provider == provider and k.is_available()
        ]
        if not available:
            return None
        # Sort by RPM usage (least loaded first), deprioritize degraded keys
        available.sort(key=lambda k: (k.health == KeyHealth.DEGRADED, k.rpm_used))
        return available[0]

    def get_all_keys(self, provider: Provider | None = None) -> list[ApiKeyInfo]:
        keys = self._keys if provider is None else [k for k in self._keys if k.provider == provider]
        return [k.to_info() for k in keys]

    def get_key_by_id(self, key_id: str) -> ApiKey | None:
        for k in self._keys:
            if k.id == key_id:
                return k
        return None

    def update_key(self, key_id: str, health: KeyHealth | None = None, rpm_limit: int | None = None, tpm_limit: int | None = None) -> bool:
        key = self.get_key_by_id(key_id)
        if not key:
            return False
        if health is not None:
            key.health = health
        if rpm_limit is not None:
            key.rpm_limit = rpm_limit
        if tpm_limit is not None:
            key.tpm_limit = tpm_limit
        return True

    def get_providers_health(self) -> dict[str, dict]:
        result = {}
        for provider in Provider:
            keys = [k for k in self._keys if k.provider == provider]
            active = [k for k in keys if k.is_available()]
            total_errors = sum(k.total_errors for k in keys)
            total_requests = sum(k.total_requests for k in keys)
            result[provider.value] = {
                "active_keys": len(active),
                "total_keys": len(keys),
                "error_rate": total_errors / total_requests if total_requests > 0 else 0.0,
            }
        return result


# Singleton
key_pool = KeyPoolManager()
