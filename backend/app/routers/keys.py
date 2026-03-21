from fastapi import APIRouter, HTTPException
from app.models.schemas import ApiKeyInfo, ApiKeyCreate, ApiKeyUpdate, Provider
from app.services.key_pool import key_pool

router = APIRouter(prefix="/v1/keys", tags=["keys"])


@router.get("", response_model=list[ApiKeyInfo])
async def list_keys(provider: Provider | None = None):
    return key_pool.get_all_keys(provider)


@router.post("", response_model=ApiKeyInfo)
async def add_key(body: ApiKeyCreate):
    key = key_pool.add_key(body.provider, body.key, body.rpm_limit, body.tpm_limit)
    return key.to_info()


@router.patch("/{key_id}", response_model=ApiKeyInfo)
async def update_key(key_id: str, body: ApiKeyUpdate):
    success = key_pool.update_key(key_id, body.health, body.rpm_limit, body.tpm_limit)
    if not success:
        raise HTTPException(status_code=404, detail="Key not found")
    key = key_pool.get_key_by_id(key_id)
    return key.to_info()


@router.get("/{key_id}/stats", response_model=ApiKeyInfo)
async def key_stats(key_id: str):
    key = key_pool.get_key_by_id(key_id)
    if not key:
        raise HTTPException(status_code=404, detail="Key not found")
    return key.to_info()
