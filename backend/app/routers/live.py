"""Live updates router for the F1 Dashboard API.

Provides the polling endpoint for retrieving incremental data updates
during live sessions.
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import get_database
from app.models.schemas import APIResponse, ResponseMetadata
from app.services.live_polling_service import (
    LivePollingService,
    get_live_polling_service,
)
from app.utils.logging import get_logger

logger = get_logger(__name__)

router = APIRouter()


@router.get("/live/updates", response_model=APIResponse)
async def get_live_updates(
    since: Optional[str] = Query(
        None,
        description="ISO timestamp; only data newer than this is returned",
    ),
) -> APIResponse:
    """Get incremental live updates since the provided timestamp.

    Returns delta data for all active data types (car_data, laps, positions,
    intervals, weather, race_control, team_radio, location) plus session
    metadata (status, current_lap, elapsed_time).

    If no `since` parameter is provided, returns data from the last 30 seconds.
    """
    service = get_live_polling_service()

    # Parse the since timestamp
    if since:
        try:
            since_dt = datetime.fromisoformat(since.replace("Z", "+00:00"))
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=400,
                detail="Invalid 'since' timestamp format. Use ISO 8601 format.",
            )
    else:
        # Default to 30 seconds ago if no timestamp provided
        from datetime import timedelta

        since_dt = datetime.now(timezone.utc) - timedelta(seconds=30)

    # Get delta updates
    updates = await service.get_updates_since(since_dt)

    # Build the response payload as LiveUpdateResponse structure
    response_data = {
        "car_data": updates.get("car_data", []),
        "laps": updates.get("laps", []),
        "positions": updates.get("positions", []),
        "intervals": updates.get("intervals", []),
        "weather": updates.get("weather", []),
        "race_control": updates.get("race_control", []),
        "team_radio": updates.get("team_radio", []),
        "location": updates.get("location", []),
        "session_status": updates.get("session_status", "inactive"),
        "current_lap": updates.get("current_lap"),
        "elapsed_time": updates.get("elapsed_time"),
    }

    return APIResponse(
        data=[response_data],
        metadata=ResponseMetadata(
            session_key=service.session_key,
            is_live=service.session_status == "live",
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            total_count=1,
            page=1,
            page_size=1,
        ),
    )


@router.post("/live/start")
async def start_live_polling(
    session_key: int = Query(..., description="Session key to start polling for"),
) -> dict:
    """Start live polling for a specific session.

    Args:
        session_key: The session key to begin polling.

    Returns:
        Status message confirming polling has started.
    """
    service = get_live_polling_service()
    await service.start_polling(session_key)
    return {
        "status": "polling_started",
        "session_key": session_key,
        "interval": service._polling_interval,
    }


@router.post("/live/stop")
async def stop_live_polling() -> dict:
    """Stop the live polling task.

    Returns:
        Status message confirming polling has stopped.
    """
    service = get_live_polling_service()
    await service.stop_polling()
    return {"status": "polling_stopped"}
