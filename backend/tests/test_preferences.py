"""Tests for the Preferences Service and Router.

Covers:
- Getting default preferences on first access
- Updating preferences
- Polling interval validation (must be within [3, 30])
- Panel layout CRUD
- Router endpoint integration tests
"""

import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.data.repository import Database, get_database
from app.main import create_app
from app.services.preferences_service import (
    DEFAULT_PREFERENCES,
    MAX_POLLING_INTERVAL,
    MIN_POLLING_INTERVAL,
    PreferencesService,
)


# --- Fixtures ---


@pytest.fixture
def mock_db():
    """Create a mock Database instance."""
    db = AsyncMock(spec=Database)
    db.query = AsyncMock(return_value=[])
    db.insert = AsyncMock(return_value=1)
    return db


@pytest.fixture
def service(mock_db):
    """Create a PreferencesService with mocked database."""
    return PreferencesService(db=mock_db)


@pytest.fixture
async def real_db(tmp_path):
    """Create a real in-memory SQLite database for integration tests."""
    db_path = str(tmp_path / "test.db")
    db = Database(db_path=db_path)
    await db.init_db()
    yield db
    await db.close()


@pytest.fixture
def app():
    """Create a test FastAPI app."""
    return create_app()


@pytest.fixture
async def client(app, real_db):
    """Create an async test client with a real DB for integration tests."""
    with patch("app.routers.preferences.get_database", return_value=real_db):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            yield ac


# --- Service Unit Tests ---


class TestGetPreferences:
    """Tests for get_preferences method."""

    @pytest.mark.asyncio
    async def test_returns_defaults_on_first_access(self, service, mock_db):
        """When no preferences exist, creates default record and returns it."""
        # First call returns empty (no existing prefs), second returns the default
        default_row = dict(DEFAULT_PREFERENCES)
        mock_db.query = AsyncMock(side_effect=[[], [default_row]])

        result = await service.get_preferences()

        # Should have inserted the defaults
        mock_db.insert.assert_called_once_with("user_preferences", DEFAULT_PREFERENCES)
        # Should return parsed preferences
        assert result["default_view_mode"] == "chart"
        assert result["theme"] == "dark"
        assert result["polling_interval_seconds"] == 5
        assert result["favorite_drivers"] == []
        assert result["flag_notifications"] == ["all"]

    @pytest.mark.asyncio
    async def test_returns_existing_preferences(self, service, mock_db):
        """When preferences exist, returns them without creating defaults."""
        existing = {
            "id": 1,
            "favorite_drivers": "[1, 44]",
            "favorite_teams": '["Red Bull"]',
            "favorite_tracks": "[]",
            "default_view_mode": "table",
            "theme": "light",
            "default_session_type": "Qualifying",
            "polling_interval_seconds": 10,
            "flag_notifications": '["red", "yellow"]',
            "updated_at": "2024-01-01T00:00:00",
        }
        mock_db.query = AsyncMock(return_value=[existing])

        result = await service.get_preferences()

        assert result["favorite_drivers"] == [1, 44]
        assert result["favorite_teams"] == ["Red Bull"]
        assert result["default_view_mode"] == "table"
        assert result["theme"] == "light"
        assert result["polling_interval_seconds"] == 10
        assert result["flag_notifications"] == ["red", "yellow"]
        # Internal fields should be stripped
        assert "id" not in result
        assert "updated_at" not in result


class TestUpdatePreferences:
    """Tests for update_preferences method."""

    @pytest.mark.asyncio
    async def test_updates_preferences_successfully(self, service, mock_db):
        """Valid update data is persisted and returned."""
        existing = dict(DEFAULT_PREFERENCES)
        updated = dict(existing)
        updated["theme"] = "light"
        updated["polling_interval_seconds"] = 10

        # get_preferences: first for ensure-exists, second for return
        mock_db.query = AsyncMock(side_effect=[[existing], [updated]])

        result = await service.update_preferences({
            "theme": "light",
            "polling_interval_seconds": 10,
            "favorite_drivers": [1, 44],
            "favorite_teams": ["Ferrari"],
            "favorite_tracks": [],
            "default_view_mode": "chart",
            "default_session_type": "Race",
            "flag_notifications": ["all"],
        })

        # Insert should have been called with serialized data
        assert mock_db.insert.call_count >= 1

    @pytest.mark.asyncio
    async def test_rejects_polling_interval_below_minimum(self, service, mock_db):
        """Polling interval below 3 raises ValueError."""
        with pytest.raises(ValueError, match="polling_interval_seconds must be between"):
            await service.update_preferences({"polling_interval_seconds": 2})

    @pytest.mark.asyncio
    async def test_rejects_polling_interval_above_maximum(self, service, mock_db):
        """Polling interval above 30 raises ValueError."""
        with pytest.raises(ValueError, match="polling_interval_seconds must be between"):
            await service.update_preferences({"polling_interval_seconds": 31})

    @pytest.mark.asyncio
    async def test_accepts_minimum_polling_interval(self, service, mock_db):
        """Polling interval of exactly 3 is accepted."""
        existing = dict(DEFAULT_PREFERENCES)
        updated = dict(existing)
        updated["polling_interval_seconds"] = MIN_POLLING_INTERVAL

        mock_db.query = AsyncMock(side_effect=[[existing], [updated]])

        result = await service.update_preferences(
            {"polling_interval_seconds": MIN_POLLING_INTERVAL}
        )
        # No exception raised

    @pytest.mark.asyncio
    async def test_accepts_maximum_polling_interval(self, service, mock_db):
        """Polling interval of exactly 30 is accepted."""
        existing = dict(DEFAULT_PREFERENCES)
        updated = dict(existing)
        updated["polling_interval_seconds"] = MAX_POLLING_INTERVAL

        mock_db.query = AsyncMock(side_effect=[[existing], [updated]])

        result = await service.update_preferences(
            {"polling_interval_seconds": MAX_POLLING_INTERVAL}
        )
        # No exception raised

    @pytest.mark.asyncio
    async def test_serializes_list_fields_to_json(self, service, mock_db):
        """List fields are serialized to JSON strings for SQLite storage."""
        existing = dict(DEFAULT_PREFERENCES)
        mock_db.query = AsyncMock(side_effect=[[existing], [existing]])

        await service.update_preferences({
            "favorite_drivers": [1, 16, 44],
            "favorite_teams": ["Ferrari", "McLaren"],
            "favorite_tracks": [],
            "flag_notifications": ["red"],
            "default_view_mode": "chart",
            "theme": "dark",
            "default_session_type": "Race",
            "polling_interval_seconds": 5,
        })

        # Check the insert call has JSON-serialized list fields
        insert_call = mock_db.insert.call_args_list[-1]
        insert_data = insert_call[0][1]
        assert insert_data["favorite_drivers"] == "[1, 16, 44]"
        assert insert_data["favorite_teams"] == '["Ferrari", "McLaren"]'
        assert insert_data["flag_notifications"] == '["red"]'


class TestPanelLayout:
    """Tests for panel layout CRUD."""

    @pytest.mark.asyncio
    async def test_returns_default_layout_on_first_access(self, service, mock_db):
        """When no layout exists, creates default and returns it."""
        default_row = {"id": 1, "layout_config": "{}", "updated_at": "2024-01-01T00:00:00"}
        mock_db.query = AsyncMock(side_effect=[[], [default_row]])

        result = await service.get_panel_layout()

        mock_db.insert.assert_called_once()
        assert result["layout_config"] == {}

    @pytest.mark.asyncio
    async def test_returns_existing_layout(self, service, mock_db):
        """When layout exists, returns it with parsed config."""
        layout_config = {"panels": [{"id": "telemetry", "x": 0, "y": 0, "w": 6, "h": 4}]}
        existing = {
            "id": 1,
            "layout_config": json.dumps(layout_config),
            "updated_at": "2024-01-01T00:00:00",
        }
        mock_db.query = AsyncMock(return_value=[existing])

        result = await service.get_panel_layout()

        assert result["layout_config"] == layout_config
        assert "id" not in result
        assert "updated_at" not in result

    @pytest.mark.asyncio
    async def test_updates_layout(self, service, mock_db):
        """Panel layout can be updated with new configuration."""
        existing = {"id": 1, "layout_config": "{}", "updated_at": "2024-01-01T00:00:00"}
        new_config = {"panels": [{"id": "timing", "x": 0, "y": 0, "w": 12, "h": 6}]}
        updated = {"id": 1, "layout_config": json.dumps(new_config), "updated_at": "2024-01-01T00:00:00"}

        mock_db.query = AsyncMock(side_effect=[[existing], [updated]])

        result = await service.update_panel_layout(new_config)

        assert result["layout_config"] == new_config


# --- Router Integration Tests ---


class TestPreferencesRouter:
    """Integration tests for preferences API endpoints."""

    @pytest.mark.asyncio
    async def test_get_preferences_endpoint(self, client):
        """GET /api/preferences returns preferences in API envelope."""
        response = await client.get("/api/preferences")
        assert response.status_code == 200

        body = response.json()
        assert "data" in body
        assert "metadata" in body
        assert body["metadata"]["total_count"] == 1
        assert len(body["data"]) == 1

        prefs = body["data"][0]
        assert "default_view_mode" in prefs
        assert "theme" in prefs
        assert "polling_interval_seconds" in prefs

    @pytest.mark.asyncio
    async def test_put_preferences_endpoint(self, client):
        """PUT /api/preferences updates and returns preferences."""
        payload = {
            "favorite_drivers": [44, 1],
            "favorite_teams": ["Mercedes"],
            "favorite_tracks": ["Monza"],
            "default_view_mode": "table",
            "theme": "light",
            "default_session_type": "Qualifying",
            "polling_interval_seconds": 10,
            "flag_notifications": ["red", "safety_car"],
        }
        response = await client.put("/api/preferences", json=payload)
        assert response.status_code == 200

        body = response.json()
        assert "data" in body
        prefs = body["data"][0]
        assert prefs["favorite_drivers"] == [44, 1]
        assert prefs["theme"] == "light"
        assert prefs["polling_interval_seconds"] == 10

    @pytest.mark.asyncio
    async def test_put_preferences_invalid_polling_interval(self, client):
        """PUT /api/preferences with invalid polling interval returns 400."""
        payload = {
            "favorite_drivers": [],
            "favorite_teams": [],
            "favorite_tracks": [],
            "default_view_mode": "chart",
            "theme": "dark",
            "default_session_type": "Race",
            "polling_interval_seconds": 1,  # Too low
            "flag_notifications": ["all"],
        }
        response = await client.put("/api/preferences", json=payload)
        assert response.status_code == 400

    @pytest.mark.asyncio
    async def test_get_layout_endpoint(self, client):
        """GET /api/preferences/layout returns layout in API envelope."""
        response = await client.get("/api/preferences/layout")
        assert response.status_code == 200

        body = response.json()
        assert "data" in body
        assert len(body["data"]) == 1
        assert "layout_config" in body["data"][0]

    @pytest.mark.asyncio
    async def test_put_layout_endpoint(self, client):
        """PUT /api/preferences/layout saves and returns layout."""
        payload = {
            "layout_config": {
                "panels": [
                    {"id": "telemetry", "x": 0, "y": 0, "w": 6, "h": 4},
                    {"id": "timing", "x": 6, "y": 0, "w": 6, "h": 4},
                ]
            }
        }
        response = await client.put("/api/preferences/layout", json=payload)
        assert response.status_code == 200

        body = response.json()
        layout = body["data"][0]
        assert layout["layout_config"]["panels"][0]["id"] == "telemetry"
