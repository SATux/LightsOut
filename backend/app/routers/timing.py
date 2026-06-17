"""Timing router for lap data, intervals, positions, pit stops, and stints.

Provides endpoints for retrieving timing-related data with filtering,
sorting, and pagination support.
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Query

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import get_database
from app.models.schemas import APIResponse, ResponseMetadata
from app.services.timing_service import TimingService
from app.utils.errors import ValidationError

router = APIRouter()


def _get_timing_service() -> TimingService:
    """Create a TimingService instance with required dependencies."""
    db = get_database()
    cache = CacheLayer(db=db)
    client = OpenF1Client()
    return TimingService(cache=cache, client=client)


@router.get("/laps")
async def get_laps(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Filter by driver number"),
    lap_number: Optional[int] = Query(None, description="Filter by lap number"),
    sort_by: Optional[str] = Query(None, description="Column to sort by (e.g., lap_number, lap_duration, driver_number)"),
    sort_order: str = Query("asc", description="Sort order: asc or desc"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=1000, description="Items per page"),
) -> APIResponse:
    """Get lap timing data with sorting and pagination.

    Returns lap data including sector times, personal bests, and session bests.
    """
    if sort_order.lower() not in ("asc", "desc"):
        raise ValidationError(message="sort_order must be 'asc' or 'desc'")

    service = _get_timing_service()
    data, total_count = await service.get_laps(
        session_key=session_key,
        driver_number=driver_number,
        lap_number=lap_number,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )

    return APIResponse(
        data=data,
        metadata=ResponseMetadata(
            session_key=session_key,
            last_updated=datetime.now(timezone.utc),
            total_count=total_count,
            page=page,
            page_size=page_size,
        ),
    )


@router.get("/intervals")
async def get_intervals(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Filter by driver number"),
) -> APIResponse:
    """Get interval/gap data for a session.

    Returns gap to leader and interval to car ahead for each driver.
    """
    service = _get_timing_service()
    data = await service.get_intervals(
        session_key=session_key,
        driver_number=driver_number,
    )

    return APIResponse(
        data=data,
        metadata=ResponseMetadata(
            session_key=session_key,
            last_updated=datetime.now(timezone.utc),
            total_count=len(data),
        ),
    )


@router.get("/position")
async def get_positions(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Filter by driver number"),
) -> APIResponse:
    """Get position history data for a session.

    Returns the position of each driver over time.
    """
    service = _get_timing_service()
    data = await service.get_positions(
        session_key=session_key,
        driver_number=driver_number,
    )

    return APIResponse(
        data=data,
        metadata=ResponseMetadata(
            session_key=session_key,
            last_updated=datetime.now(timezone.utc),
            total_count=len(data),
        ),
    )


@router.get("/pit")
async def get_pit_stops(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Filter by driver number"),
) -> APIResponse:
    """Get pit stop data for a session.

    Returns pit stop timing and lap information for each driver.
    """
    service = _get_timing_service()
    data = await service.get_pit_stops(
        session_key=session_key,
        driver_number=driver_number,
    )

    return APIResponse(
        data=data,
        metadata=ResponseMetadata(
            session_key=session_key,
            last_updated=datetime.now(timezone.utc),
            total_count=len(data),
        ),
    )


@router.get("/stints")
async def get_stints(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Filter by driver number"),
) -> APIResponse:
    """Get tyre stint data for a session.

    Returns compound usage, stint numbers, and lap ranges for each driver.
    """
    service = _get_timing_service()
    data = await service.get_stints(
        session_key=session_key,
        driver_number=driver_number,
    )

    return APIResponse(
        data=data,
        metadata=ResponseMetadata(
            session_key=session_key,
            last_updated=datetime.now(timezone.utc),
            total_count=len(data),
        ),
    )
