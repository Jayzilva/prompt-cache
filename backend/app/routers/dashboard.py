from fastapi import APIRouter
from app.models.schemas import (
    DashboardSummary,
    QueueStats,
    CacheStats,
    SystemHealth,
    RequestRecord,
    RequestStatus,
    ProviderHealth,
)
from app.services.gateway import gateway
from app.services.key_pool import key_pool
import time

router = APIRouter(tags=["dashboard"])

_start_time = time.time()


@router.get("/health", response_model=SystemHealth)
async def health():
    providers_data = key_pool.get_providers_health()
    providers = []
    for name, data in providers_data.items():
        providers.append(ProviderHealth(
            provider=name,
            status="healthy" if data["active_keys"] > 0 else "down",
            active_keys=data["active_keys"],
            total_keys=data["total_keys"],
            error_rate=round(data["error_rate"], 4),
        ))
    overall = "healthy"
    if all(p.status == "down" for p in providers):
        overall = "down"
    elif any(p.status == "down" for p in providers):
        overall = "degraded"

    return SystemHealth(
        status=overall,
        uptime_seconds=round(time.time() - _start_time, 2),
        providers=providers,
        queue=gateway.get_queue_stats(),
        cache=gateway.cache.stats,
    )


@router.get("/v1/dashboard", response_model=DashboardSummary)
async def dashboard_summary():
    return gateway.get_dashboard_summary()


@router.get("/v1/requests", response_model=list[RequestRecord])
async def list_requests(limit: int = 50, status: RequestStatus | None = None):
    return gateway.get_requests(limit, status)


@router.get("/v1/requests/{request_id}", response_model=RequestRecord)
async def get_request(request_id: str):
    record = gateway.get_request_by_id(request_id)
    if not record:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Request not found")
    return record


@router.get("/v1/queue/stats", response_model=QueueStats)
async def queue_stats():
    return gateway.get_queue_stats()


@router.get("/v1/cache/stats", response_model=CacheStats)
async def cache_stats():
    return gateway.cache.stats


@router.delete("/v1/cache")
async def flush_cache():
    gateway.cache.clear()
    return {"message": "Cache flushed"}
