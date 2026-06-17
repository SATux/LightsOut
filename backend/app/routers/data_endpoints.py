"""Data endpoints router providing weather, race control, team radio, and drivers endpoints.

Endpoints:
- GET /api/weather - Retrieve weather condition data
- GET /api/race_control - Retrieve race control messages
- GET /api/team_radio - Retrieve team radio recordings
- GET /api/drivers - Retrieve driver information
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Query

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import get_database
from app.models.schemas import APIResponse, ResponseMetadata
from app.utils.pagination import paginate

router = APIRouter(tags=["data"])


def _apply_date_filters(
    data: List[Dict[str, Any]],
    date_gt: Optional[str] = None,
    date_lt: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Apply date range filtering on a list of data records.

    Filters records to include only those with a 'date' field within
    the specified range (exclusive bounds).

    Args:
        data: List of data records.
        date_gt: Include records with date strictly greater than this.
        date_lt: Include records with date strictly less than this.

    Returns:
        Filtered list of records.
    """
    if not date_gt and not date_lt:
        return data

    filtered: List[Dict[str, Any]] = []
    for record in data:
        record_date = record.get("date")
        if record_date is None:
            continue
        if date_gt and record_date <= date_gt:
            continue
        if date_lt and record_date >= date_lt:
            continue
        filtered.append(record)

    return filtered


@router.get("/weather", response_model=APIResponse)
async def get_weather(
    session_key: int = Query(..., description="Session identifier (required)"),
    date_gt: Optional[str] = Query(None, description="Records after this ISO timestamp"),
    date_lt: Optional[str] = Query(None, description="Records before this ISO timestamp"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=1000, description="Items per page"),
) -> APIResponse:
    """Retrieve weather condition data for a session.

    Returns track temperature, air temperature, humidity, wind speed,
    wind direction, pressure, and rainfall status.

    Query Parameters:
        session_key: Required session identifier.
        date_gt: Optional lower bound (exclusive) ISO timestamp.
        date_lt: Optional upper bound (exclusive) ISO timestamp.
        page: Page number (default 1).
        page_size: Items per page (default 100, max 1000).
    """
    db = get_database()
    cache = CacheLayer(db=db)
    client = OpenF1Client()

    params: Dict[str, Any] = {"session_key": session_key}

    async def fetch_weather() -> List[Dict[str, Any]]:
        return await client.get_weather(session_key=session_key)

    data, is_stale = await cache.get_or_fetch(
        table="weather",
        session_key=session_key,
        params=params,
        fetch_fn=fetch_weather,
    )

    # Apply date filtering on cached results
    data = _apply_date_filters(data, date_gt, date_lt)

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


@router.get("/race_control", response_model=APIResponse)
async def get_race_control(
    session_key: int = Query(..., description="Session identifier (required)"),
    category: Optional[str] = Query(None, description="Message category filter"),
    driver_number: Optional[int] = Query(None, description="Driver number filter"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=1000, description="Items per page"),
) -> APIResponse:
    """Retrieve race control messages for a session.

    Returns chronological race control messages including flags, penalties,
    safety car notifications, and track status changes.

    Query Parameters:
        session_key: Required session identifier.
        category: Optional message category filter.
        driver_number: Optional driver number filter.
        page: Page number (default 1).
        page_size: Items per page (default 100, max 1000).
    """
    db = get_database()
    cache = CacheLayer(db=db)
    client = OpenF1Client()

    params: Dict[str, Any] = {"session_key": session_key}

    async def fetch_race_control() -> List[Dict[str, Any]]:
        return await client.get_race_control(session_key=session_key)

    data, is_stale = await cache.get_or_fetch(
        table="race_control",
        session_key=session_key,
        params=params,
        fetch_fn=fetch_race_control,
    )

    # Apply category filtering on cached results
    if category:
        data = [r for r in data if r.get("category") == category]

    # Apply driver_number filtering on cached results
    if driver_number is not None:
        data = [r for r in data if r.get("driver_number") == driver_number]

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


@router.get("/team_radio", response_model=APIResponse)
async def get_team_radio(
    session_key: int = Query(..., description="Session identifier (required)"),
    driver_number: Optional[int] = Query(None, description="Driver number filter"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=1000, description="Items per page"),
) -> APIResponse:
    """Retrieve team radio recordings for a session.

    Returns chronological list of team radio recording entries with
    driver number, timestamp, and recording URL.

    Query Parameters:
        session_key: Required session identifier.
        driver_number: Optional driver number filter.
        page: Page number (default 1).
        page_size: Items per page (default 100, max 1000).
    """
    db = get_database()
    cache = CacheLayer(db=db)
    client = OpenF1Client()

    params: Dict[str, Any] = {"session_key": session_key}

    async def fetch_team_radio() -> List[Dict[str, Any]]:
        return await client.get_team_radio(session_key=session_key)

    data, is_stale = await cache.get_or_fetch(
        table="team_radio",
        session_key=session_key,
        params=params,
        fetch_fn=fetch_team_radio,
    )

    # Apply driver_number filtering on cached results
    if driver_number is not None:
        data = [r for r in data if r.get("driver_number") == driver_number]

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


@router.get("/drivers", response_model=APIResponse)
async def get_drivers(
    session_key: int = Query(..., description="Session identifier (required)"),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=1, le=1000, description="Items per page"),
) -> APIResponse:
    """Retrieve driver information for a session.

    Returns driver details including name, number, team, country,
    and headshot URL.

    Query Parameters:
        session_key: Required session identifier.
        page: Page number (default 1).
        page_size: Items per page (default 100, max 1000).
    """
    db = get_database()
    cache = CacheLayer(db=db)
    client = OpenF1Client()

    params: Dict[str, Any] = {"session_key": session_key}

    async def fetch_drivers() -> List[Dict[str, Any]]:
        return await client.get_drivers(session_key=session_key)

    data, is_stale = await cache.get_or_fetch(
        table="drivers",
        session_key=session_key,
        params=params,
        fetch_fn=fetch_drivers,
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
