"""Tests for data endpoints: weather, race_control, team_radio, and drivers."""

from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app


@pytest.fixture
def app():
    """Create a fresh app instance for testing."""
    return create_app()


@pytest.fixture
async def client(app):
    """Create an async test client."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


# --- Weather endpoint tests ---


@pytest.mark.asyncio
async def test_weather_requires_session_key(client):
    """Test that GET /api/weather returns 422 without session_key."""
    response = await client.get("/api/weather")
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_weather_returns_envelope_structure(client):
    """Test that GET /api/weather returns correct APIResponse envelope."""
    mock_data = [
        {
            "session_key": 9158,
            "date": "2023-07-09T14:00:00+00:00",
            "air_temperature": 28.5,
            "track_temperature": 45.2,
            "humidity": 52.0,
            "wind_speed": 3.4,
            "wind_direction": 180,
            "pressure": 1013.0,
            "rainfall": False,
        }
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get("/api/weather?session_key=9158")

    assert response.status_code == 200
    body = response.json()
    assert "data" in body
    assert "metadata" in body
    assert "error" in body
    assert body["error"] is None
    assert body["metadata"]["session_key"] == 9158
    assert body["metadata"]["is_stale"] is False
    assert body["metadata"]["total_count"] == 1
    assert len(body["data"]) == 1
    assert body["data"][0]["air_temperature"] == 28.5


@pytest.mark.asyncio
async def test_weather_date_filtering(client):
    """Test that date_gt and date_lt filtering works on weather data."""
    mock_data = [
        {"session_key": 9158, "date": "2023-07-09T14:00:00+00:00", "air_temperature": 28.0},
        {"session_key": 9158, "date": "2023-07-09T14:05:00+00:00", "air_temperature": 29.0},
        {"session_key": 9158, "date": "2023-07-09T14:10:00+00:00", "air_temperature": 30.0},
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get(
            "/api/weather?session_key=9158"
            "&date_gt=2023-07-09T14:00:00%2B00:00"
            "&date_lt=2023-07-09T14:10:00%2B00:00"
        )

    assert response.status_code == 200
    body = response.json()
    # Only the middle record should remain
    assert body["metadata"]["total_count"] == 1
    assert body["data"][0]["air_temperature"] == 29.0


# --- Race Control endpoint tests ---


@pytest.mark.asyncio
async def test_race_control_requires_session_key(client):
    """Test that GET /api/race_control returns 422 without session_key."""
    response = await client.get("/api/race_control")
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_race_control_returns_envelope_structure(client):
    """Test that GET /api/race_control returns correct APIResponse envelope."""
    mock_data = [
        {
            "session_key": 9158,
            "date": "2023-07-09T14:30:00+00:00",
            "category": "Flag",
            "flag": "GREEN",
            "message": "GREEN LIGHT - PIT LANE OPEN",
            "driver_number": None,
            "lap_number": 1,
            "scope": "Track",
        }
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get("/api/race_control?session_key=9158")

    assert response.status_code == 200
    body = response.json()
    assert "data" in body
    assert "metadata" in body
    assert body["error"] is None
    assert body["metadata"]["session_key"] == 9158
    assert len(body["data"]) == 1
    assert body["data"][0]["category"] == "Flag"


@pytest.mark.asyncio
async def test_race_control_category_filtering(client):
    """Test that category filtering works on race control data."""
    mock_data = [
        {"session_key": 9158, "date": "2023-07-09T14:30:00+00:00", "category": "Flag", "message": "GREEN"},
        {"session_key": 9158, "date": "2023-07-09T14:31:00+00:00", "category": "SafetyCar", "message": "SC DEPLOYED"},
        {"session_key": 9158, "date": "2023-07-09T14:32:00+00:00", "category": "Flag", "message": "YELLOW"},
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get("/api/race_control?session_key=9158&category=Flag")

    assert response.status_code == 200
    body = response.json()
    assert body["metadata"]["total_count"] == 2
    assert all(r["category"] == "Flag" for r in body["data"])


@pytest.mark.asyncio
async def test_race_control_driver_number_filtering(client):
    """Test that driver_number filtering works on race control data."""
    mock_data = [
        {"session_key": 9158, "date": "2023-07-09T14:30:00+00:00", "category": "Flag", "driver_number": 1},
        {"session_key": 9158, "date": "2023-07-09T14:31:00+00:00", "category": "Flag", "driver_number": 44},
        {"session_key": 9158, "date": "2023-07-09T14:32:00+00:00", "category": "Flag", "driver_number": 1},
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get("/api/race_control?session_key=9158&driver_number=44")

    assert response.status_code == 200
    body = response.json()
    assert body["metadata"]["total_count"] == 1
    assert body["data"][0]["driver_number"] == 44


# --- Team Radio endpoint tests ---


@pytest.mark.asyncio
async def test_team_radio_requires_session_key(client):
    """Test that GET /api/team_radio returns 422 without session_key."""
    response = await client.get("/api/team_radio")
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_team_radio_returns_envelope_structure(client):
    """Test that GET /api/team_radio returns correct APIResponse envelope."""
    mock_data = [
        {
            "session_key": 9158,
            "driver_number": 1,
            "date": "2023-07-09T14:35:00+00:00",
            "recording_url": "https://example.com/radio1.mp3",
        }
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get("/api/team_radio?session_key=9158")

    assert response.status_code == 200
    body = response.json()
    assert "data" in body
    assert "metadata" in body
    assert body["error"] is None
    assert body["metadata"]["session_key"] == 9158
    assert len(body["data"]) == 1
    assert body["data"][0]["recording_url"] == "https://example.com/radio1.mp3"


@pytest.mark.asyncio
async def test_team_radio_driver_number_filtering(client):
    """Test that driver_number filtering works on team radio data."""
    mock_data = [
        {"session_key": 9158, "driver_number": 1, "date": "2023-07-09T14:35:00+00:00", "recording_url": "r1.mp3"},
        {"session_key": 9158, "driver_number": 44, "date": "2023-07-09T14:36:00+00:00", "recording_url": "r2.mp3"},
        {"session_key": 9158, "driver_number": 1, "date": "2023-07-09T14:37:00+00:00", "recording_url": "r3.mp3"},
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get("/api/team_radio?session_key=9158&driver_number=1")

    assert response.status_code == 200
    body = response.json()
    assert body["metadata"]["total_count"] == 2
    assert all(r["driver_number"] == 1 for r in body["data"])


# --- Drivers endpoint tests ---


@pytest.mark.asyncio
async def test_drivers_requires_session_key(client):
    """Test that GET /api/drivers returns 422 without session_key."""
    response = await client.get("/api/drivers")
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_drivers_returns_envelope_structure(client):
    """Test that GET /api/drivers returns correct APIResponse envelope."""
    mock_data = [
        {
            "session_key": 9158,
            "driver_number": 1,
            "full_name": "Max Verstappen",
            "name_acronym": "VER",
            "team_name": "Red Bull Racing",
            "team_colour": "3671C6",
            "country_code": "NED",
            "headshot_url": "https://example.com/ver.png",
        },
        {
            "session_key": 9158,
            "driver_number": 44,
            "full_name": "Lewis Hamilton",
            "name_acronym": "HAM",
            "team_name": "Mercedes",
            "team_colour": "6CD3BF",
            "country_code": "GBR",
            "headshot_url": "https://example.com/ham.png",
        },
    ]

    with patch(
        "app.routers.data_endpoints.CacheLayer.get_or_fetch",
        new_callable=AsyncMock,
        return_value=(mock_data, False),
    ):
        response = await client.get("/api/drivers?session_key=9158")

    assert response.status_code == 200
    body = response.json()
    assert "data" in body
    assert "metadata" in body
    assert body["error"] is None
    assert body["metadata"]["session_key"] == 9158
    assert body["metadata"]["total_count"] == 2
    assert len(body["data"]) == 2
    assert body["data"][0]["full_name"] == "Max Verstappen"
