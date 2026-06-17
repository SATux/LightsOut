"""Telemetry router providing car data and location endpoints.

Endpoints:
- GET /api/car_data - Retrieve car telemetry data
- GET /api/location - Retrieve car position coordinates
"""

from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Query

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import get_database
from app.models.schemas import APIResponse, ResponseMetadata
from app.services.telemetry_service import TelemetryService
from app.utils.pagination import paginate

router = APIRouter(tags=["telemetry"])


def _get_telemetry_service() -> TelemetryService:
    """Create a TelemetryService instance with current dependencies."""
    db = get_database()
    cache = CacheLayer(db=db)
    client = OpenF1Client()
    return TelemetryService(db=db, cache=cache, client=client)


@router.get("/car_data", response_model=APIResponse)
async def get_car_data(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Driver number filter"),
    lap_number: Optional[int] = Query(None, description="Lap number for time-scoped filtering"),
    date_gt: Optional[str] = Query(None, description="Records after this ISO timestamp"),
    date_lt: Optional[str] = Query(None, description="Records before this ISO timestamp"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=1000, description="Items per page"),
) -> APIResponse:
    """Retrieve car telemetry data.

    Returns speed, RPM, throttle, brake, DRS, and gear data for the specified
    session. Supports filtering by driver, lap number (resolves to time range),
    and explicit date boundaries. Supports multi-driver queries via comma-separated
    driver_number (handled as single driver here; use multiple calls for multi).

    Query Parameters:
        session_key: Required session identifier.
        driver_number: Optional driver number filter.
        lap_number: Optional lap number for lap-scoped data.
        date_gt: Optional lower bound (exclusive) ISO timestamp.
        date_lt: Optional upper bound (exclusive) ISO timestamp.
        page: Page number (default 1).
        page_size: Items per page (default 100, max 1000).
    """
    service = _get_telemetry_service()

    data, is_stale = await service.get_car_data(
        session_key=session_key,
        driver_number=driver_number,
        lap_number=lap_number,
        date_gt=date_gt,
        date_lt=date_lt,
    )

    # Paginate results
    page_data, total_count = paginate(data, page, page_size)

    return APIResponse(
        data=page_data,
        metadata=ResponseMetadata(
            session_key=session_key,
            is_live=False,
            last_updated=datetime.now(timezone.utc),
            is_stale=is_stale,
            total_count=total_count,
            page=page,
            page_size=page_size,
        ),
        error=None,
    )


@router.get("/location", response_model=APIResponse)
async def get_location(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Driver number filter"),
    date_gt: Optional[str] = Query(None, description="Records after this ISO timestamp"),
    date_lt: Optional[str] = Query(None, description="Records before this ISO timestamp"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=1000, description="Items per page"),
) -> APIResponse:
    """Retrieve car position coordinates.

    Returns x, y, z coordinates for cars on the track for the specified session.
    Supports filtering by driver and date range.

    Query Parameters:
        session_key: Required session identifier.
        driver_number: Optional driver number filter.
        date_gt: Optional lower bound (exclusive) ISO timestamp.
        date_lt: Optional upper bound (exclusive) ISO timestamp.
        page: Page number (default 1).
        page_size: Items per page (default 100, max 1000).
    """
    service = _get_telemetry_service()

    data, is_stale = await service.get_location(
        session_key=session_key,
        driver_number=driver_number,
        date_gt=date_gt,
        date_lt=date_lt,
    )

    # Paginate results
    page_data, total_count = paginate(data, page, page_size)

    return APIResponse(
        data=page_data,
        metadata=ResponseMetadata(
            session_key=session_key,
            is_live=False,
            last_updated=datetime.now(timezone.utc),
            is_stale=is_stale,
            total_count=total_count,
            page=page,
            page_size=page_size,
        ),
        error=None,
    )
