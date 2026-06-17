"""Session and Meeting router for the F1 Dashboard API.

Provides endpoints for browsing sessions and meetings with filtering,
pagination, and default session selection.
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Query

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import get_database
from app.models.schemas import APIResponse, ResponseMetadata
from app.services.session_service import SessionService
from app.utils.logging import get_logger
from app.utils.pagination import paginate

logger = get_logger(__name__)

router = APIRouter()


def _get_session_service() -> SessionService:
    """Create a SessionService instance with current dependencies."""
    db = get_database()
    client = OpenF1Client()
    cache = CacheLayer(db=db)
    return SessionService(db=db, client=client, cache=cache)


@router.get("/sessions", response_model=APIResponse)
async def get_sessions(
    year: Optional[int] = Query(None, description="Filter by season year"),
    meeting_key: Optional[int] = Query(None, description="Filter by meeting key"),
    session_type: Optional[str] = Query(
        None, description="Filter by session type (e.g., Race, Qualifying)"
    ),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=500, description="Items per page"),
) -> APIResponse:
    """List sessions with optional filtering and pagination.

    Returns sessions from the OpenF1 API with caching support.
    Sessions can be filtered by year, meeting_key, and session_type.
    """
    service = _get_session_service()
    sessions = await service.get_sessions(
        year=year,
        meeting_key=meeting_key,
        session_type=session_type,
    )

    # Paginate results
    page_items, total_count = paginate(sessions, page, page_size)

    return APIResponse(
        data=page_items,
        metadata=ResponseMetadata(
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            total_count=total_count,
            page=page,
            page_size=page_size,
        ),
    )


@router.get("/meetings", response_model=APIResponse)
async def get_meetings(
    year: Optional[int] = Query(None, description="Filter by season year"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=500, description="Items per page"),
) -> APIResponse:
    """List meetings (Grand Prix events) with optional year filter and pagination.

    Returns meetings from the OpenF1 API with caching support.
    """
    service = _get_session_service()
    meetings = await service.get_meetings(year=year)

    # Paginate results
    page_items, total_count = paginate(meetings, page, page_size)

    return APIResponse(
        data=page_items,
        metadata=ResponseMetadata(
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            total_count=total_count,
            page=page,
            page_size=page_size,
        ),
    )


@router.get("/sessions/default", response_model=APIResponse)
async def get_default_session() -> APIResponse:
    """Get the default session to display.

    Uses the priority algorithm:
    1. Live session (if one exists)
    2. Most recently completed session
    3. Nearest upcoming session
    """
    service = _get_session_service()
    default = await service.get_default_session()

    data = [default] if default else []

    return APIResponse(
        data=data,
        metadata=ResponseMetadata(
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            is_live=default is not None
            and (default.get("status") or "").lower() in ("started", "live"),
            total_count=len(data),
            page=1,
            page_size=1,
        ),
    )
