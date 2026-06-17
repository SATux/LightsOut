"""Preferences service for user preferences CRUD and panel layout persistence.

Provides business logic for reading and updating user preferences and
dashboard panel layout configuration. This is a single-user application,
so all preferences are stored with id=1.
"""

import json
from typing import Any, Dict

from app.data.repository import Database
from app.utils.logging import get_logger

logger = get_logger(__name__)

# Default preferences for first-time users
DEFAULT_PREFERENCES: Dict[str, Any] = {
    "id": 1,
    "favorite_drivers": "[]",
    "favorite_teams": "[]",
    "favorite_tracks": "[]",
    "default_view_mode": "chart",
    "theme": "dark",
    "default_session_type": "Race",
    "polling_interval_seconds": 5,
    "flag_notifications": '["all"]',
}

DEFAULT_PANEL_LAYOUT: Dict[str, Any] = {
    "id": 1,
    "layout_config": "{}",
}

# Validation bounds for polling interval
MIN_POLLING_INTERVAL = 3
MAX_POLLING_INTERVAL = 30


class PreferencesService:
    """Service for user preferences and panel layout CRUD operations."""

    def __init__(self, db: Database) -> None:
        """Initialize the preferences service.

        Args:
            db: Database instance for persistence.
        """
        self._db = db

    async def get_preferences(self) -> Dict[str, Any]:
        """Retrieve user preferences from the database.

        If no preferences exist yet, creates a default record and returns it.

        Returns:
            A dictionary containing user preferences with JSON fields parsed.
        """
        rows = await self._db.query("user_preferences", filters={"id": 1})

        if not rows:
            # Create default preferences on first access
            await self._db.insert("user_preferences", DEFAULT_PREFERENCES)
            rows = await self._db.query("user_preferences", filters={"id": 1})
            logger.info("preferences_created_default", message="Created default user preferences")

        prefs = rows[0]
        return self._parse_preferences(prefs)

    async def update_preferences(self, data: Dict[str, Any]) -> Dict[str, Any]:
        """Update user preferences in the database.

        Validates polling_interval_seconds is within [3, 30].

        Args:
            data: Dictionary of preference fields to update.

        Returns:
            The updated preferences dictionary.

        Raises:
            ValueError: If polling_interval_seconds is outside valid bounds.
        """
        # Validate polling interval
        polling_interval = data.get("polling_interval_seconds")
        if polling_interval is not None:
            if not (MIN_POLLING_INTERVAL <= polling_interval <= MAX_POLLING_INTERVAL):
                raise ValueError(
                    f"polling_interval_seconds must be between "
                    f"{MIN_POLLING_INTERVAL} and {MAX_POLLING_INTERVAL}, "
                    f"got {polling_interval}"
                )

        # Ensure preferences record exists
        await self.get_preferences()

        # Serialize list fields to JSON strings for SQLite storage
        update_data: Dict[str, Any] = {"id": 1}
        for key, value in data.items():
            if key in ("favorite_drivers", "favorite_teams", "favorite_tracks", "flag_notifications"):
                update_data[key] = json.dumps(value) if isinstance(value, list) else value
            else:
                update_data[key] = value

        await self._db.insert("user_preferences", update_data)
        logger.info("preferences_updated", fields=list(data.keys()))

        return await self.get_preferences()

    async def get_panel_layout(self) -> Dict[str, Any]:
        """Retrieve the saved panel layout from the database.

        If no layout exists yet, creates a default empty layout and returns it.

        Returns:
            A dictionary containing the panel layout configuration.
        """
        rows = await self._db.query("panel_layout", filters={"id": 1})

        if not rows:
            # Create default layout on first access
            await self._db.insert("panel_layout", DEFAULT_PANEL_LAYOUT)
            rows = await self._db.query("panel_layout", filters={"id": 1})
            logger.info("panel_layout_created_default", message="Created default panel layout")

        layout = rows[0]
        return self._parse_layout(layout)

    async def update_panel_layout(self, layout_config: Dict[str, Any]) -> Dict[str, Any]:
        """Save panel layout configuration to the database.

        Args:
            layout_config: The layout configuration dictionary.

        Returns:
            The updated panel layout dictionary.
        """
        # Ensure layout record exists
        await self.get_panel_layout()

        update_data = {
            "id": 1,
            "layout_config": json.dumps(layout_config),
        }
        await self._db.insert("panel_layout", update_data)
        logger.info("panel_layout_updated")

        return await self.get_panel_layout()

    def _parse_preferences(self, prefs: Dict[str, Any]) -> Dict[str, Any]:
        """Parse JSON-encoded fields from raw database row.

        Args:
            prefs: Raw preferences row from the database.

        Returns:
            Preferences dictionary with JSON fields deserialized.
        """
        result = dict(prefs)

        # Parse JSON list fields
        for field in ("favorite_drivers", "favorite_teams", "favorite_tracks", "flag_notifications"):
            raw = result.get(field)
            if isinstance(raw, str):
                try:
                    result[field] = json.loads(raw)
                except (json.JSONDecodeError, TypeError):
                    result[field] = []

        # Remove internal fields
        result.pop("id", None)
        result.pop("updated_at", None)

        return result

    def _parse_layout(self, layout: Dict[str, Any]) -> Dict[str, Any]:
        """Parse JSON-encoded layout_config from raw database row.

        Args:
            layout: Raw panel_layout row from the database.

        Returns:
            Layout dictionary with layout_config deserialized.
        """
        result = dict(layout)

        raw_config = result.get("layout_config")
        if isinstance(raw_config, str):
            try:
                result["layout_config"] = json.loads(raw_config)
            except (json.JSONDecodeError, TypeError):
                result["layout_config"] = {}

        # Remove internal fields
        result.pop("id", None)
        result.pop("updated_at", None)

        return result
