"""Admin router for system health, cache management, pruning, API key CRUD, and log retrieval."""

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.data.repository import get_database
from app.models.schemas import ApiKeyInfo, CacheStats, HealthInfo, PruningEvent
from app.services.admin_service import AdminService
from app.utils.logging import get_logger

logger = get_logger(__name__)

router = APIRouter(prefix="/admin", tags=["admin"])


# --- Request Models ---


class InvalidateCacheRequest(BaseModel):
    """Request body for cache invalidation."""

    table: str
    session_key: int


class PruneRequest(BaseModel):
    """Request body for manual pruning."""

    max_age_days: Optional[int] = None


class SetApiKeyRequest(BaseModel):
    """Request body for setting an API key."""

    key: str


# --- Helper ---


def _get_admin_service() -> AdminService:
    """Create an AdminService instance with the current database."""
    db = get_database()
    return AdminService(db)


# --- Endpoints ---


@router.get("/health", response_model=HealthInfo)
async def get_health() -> HealthInfo:
    """Get system health information.

    Returns uptime, DB availability, DB size, polling status, and API key configuration.
    """
    service = _get_admin_service()
    return await service.get_health()


@router.get("/cache/stats", response_model=CacheStats)
async def get_cache_stats() -> CacheStats:
    """Get cache storage statistics.

    Returns total cached sessions, total size, oldest and newest entries.
    """
    service = _get_admin_service()
    return await service.get_cache_stats()


@router.get("/cache/sessions")
async def get_cached_sessions() -> list:
    """Get list of cached session entries.

    Returns each cache metadata entry with table, session_key, last_fetched, and completeness.
    """
    service = _get_admin_service()
    return await service.get_cached_sessions()


@router.post("/cache/invalidate")
async def invalidate_cache(request: InvalidateCacheRequest) -> dict:
    """Invalidate a specific cache entry.

    Removes the cache metadata for a given table/session_key combination,
    forcing a re-fetch on the next request.
    """
    service = _get_admin_service()
    success = await service.invalidate_cache(request.table, request.session_key)
    if not success:
        raise HTTPException(
            status_code=404,
            detail=f"No cache entry found for table={request.table}, session_key={request.session_key}",
        )
    return {"status": "invalidated", "table": request.table, "session_key": request.session_key}


@router.post("/prune", response_model=PruningEvent)
async def prune_data(request: Optional[PruneRequest] = None) -> PruningEvent:
    """Trigger manual data pruning.

    Removes old session data while preserving sessions associated with
    user favorites. Optionally specify max_age_days (default: 30).
    """
    service = _get_admin_service()
    max_age_days = request.max_age_days if request else None
    return await service.prune_data(max_age_days=max_age_days, trigger_type="manual")


@router.get("/prune/history", response_model=list)
async def get_pruning_history() -> list:
    """Get history of pruning operations.

    Returns a list of PruningEvent records ordered by most recent first.
    """
    service = _get_admin_service()
    return await service.get_pruning_history()


@router.get("/logs")
async def get_recent_logs() -> list:
    """Get recent error logs.

    Returns a list of recent log entries (placeholder implementation).
    """
    service = _get_admin_service()
    return await service.get_recent_logs()


@router.get("/export")
async def export_data() -> dict:
    """Export database statistics as JSON.

    Returns health info, cache stats, and cached sessions data.
    """
    service = _get_admin_service()
    return await service.get_export_data()


@router.get("/api-key", response_model=ApiKeyInfo)
async def get_api_key_info() -> ApiKeyInfo:
    """Get API key status information.

    Returns tier and configured_at timestamp. Never exposes the actual key value.
    """
    service = _get_admin_service()
    return await service.get_api_key_info()


@router.put("/api-key", response_model=ApiKeyInfo)
async def set_api_key(request: SetApiKeyRequest) -> ApiKeyInfo:
    """Set or update the API key.

    Stores the provided key for use with the OpenF1 API.
    """
    if not request.key or not request.key.strip():
        raise HTTPException(status_code=400, detail="API key must not be empty")
    service = _get_admin_service()
    return await service.set_api_key(request.key.strip())


@router.delete("/api-key")
async def delete_api_key() -> dict:
    """Remove the stored API key.

    Removes the API key from the database. The environment variable key
    (if set) will still be used.
    """
    service = _get_admin_service()
    success = await service.delete_api_key()
    if not success:
        raise HTTPException(status_code=500, detail="Failed to delete API key")
    return {"status": "deleted"}
