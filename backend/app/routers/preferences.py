"""Preferences router for the F1 Dashboard API.

Provides endpoints for reading and updating user preferences
and panel layout configuration.
"""

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from app.data.repository import get_database
from app.models.schemas import APIResponse, PanelLayout, ResponseMetadata, UserPreferences
from app.services.preferences_service import PreferencesService
from app.utils.logging import get_logger

logger = get_logger(__name__)

router = APIRouter()


def _get_preferences_service() -> PreferencesService:
    """Create a PreferencesService instance with current dependencies."""
    db = get_database()
    return PreferencesService(db=db)


@router.get("/preferences", response_model=APIResponse)
async def get_preferences() -> APIResponse:
    """Get current user preferences.

    Returns the stored user preferences including favorite drivers/teams/tracks,
    display settings, and polling interval configuration.
    """
    service = _get_preferences_service()
    prefs = await service.get_preferences()

    return APIResponse(
        data=[prefs],
        metadata=ResponseMetadata(
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            total_count=1,
            page=1,
            page_size=1,
        ),
    )


@router.put("/preferences", response_model=APIResponse)
async def update_preferences(body: UserPreferences) -> APIResponse:
    """Update user preferences.

    Accepts a full UserPreferences object and persists it. Validates that
    polling_interval_seconds is within the allowed range [3, 30].
    """
    service = _get_preferences_service()

    try:
        updated = await service.update_preferences(body.model_dump())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return APIResponse(
        data=[updated],
        metadata=ResponseMetadata(
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            total_count=1,
            page=1,
            page_size=1,
        ),
    )


@router.get("/preferences/layout", response_model=APIResponse)
async def get_panel_layout() -> APIResponse:
    """Get the saved panel layout configuration.

    Returns the dashboard panel arrangement and sizing configuration.
    """
    service = _get_preferences_service()
    layout = await service.get_panel_layout()

    return APIResponse(
        data=[layout],
        metadata=ResponseMetadata(
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            total_count=1,
            page=1,
            page_size=1,
        ),
    )


@router.put("/preferences/layout", response_model=APIResponse)
async def update_panel_layout(body: PanelLayout) -> APIResponse:
    """Save panel layout configuration.

    Persists the dashboard panel arrangement so it can be restored on next visit.
    """
    service = _get_preferences_service()
    updated = await service.update_panel_layout(body.layout_config)

    return APIResponse(
        data=[updated],
        metadata=ResponseMetadata(
            last_updated=datetime.now(timezone.utc),
            is_stale=False,
            total_count=1,
            page=1,
            page_size=1,
        ),
    )
