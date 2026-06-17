"""Tests for the Telemetry Service and Router.

Tests cover:
- Car data retrieval with various filters
- Location data retrieval
- Lap-scoped filtering (time range resolution)
- Multi-driver queries
- Date range filtering
- Router endpoint integration
"""

from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import Database
from app.main import app
from app.services.telemetry_service import TelemetryService


# --- Fixtures ---


@pytest.fixture
def mock_db():
    """Create a mock Database instance."""
    db = AsyncMock(spec=Database)
    db.query = AsyncMock(return_value=[])
    db.bulk_insert = AsyncMock(return_value=0)
    db.connect = AsyncMock()
    return db


@pytest.fixture
def mock_client():
    """Create a mock OpenF1Client instance."""
    client = AsyncMock(spec=OpenF1Client)
    client.get_car_data = AsyncMock(return_value=[])
    client.get_location = AsyncMock(return_value=[])
    client.get_laps = AsyncMock(return_value=[])
    return client


@pytest.fixture
def mock_cache(mock_db):
    """Create a mock CacheLayer instance."""
    cache = AsyncMock(spec=CacheLayer)
    cache.get_or_fetch = AsyncMock(return_value=([], False))
    return cache


@pytest.fixture
def telemetry_service(mock_db, mock_cache, mock_client):
    """Create a TelemetryService instance with mocked dependencies."""
    return TelemetryService(db=mock_db, cache=mock_cache, client=mock_client)


# --- TelemetryService Unit Tests ---


class TestGetCarData:
    """Tests for TelemetryService.get_car_data."""

    @pytest.mark.asyncio
    async def test_basic_car_data_retrieval(self, telemetry_service, mock_cache):
        """Test basic car data retrieval with session_key only."""
        sample_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "speed": 320},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:01Z", "speed": 315},
        ]
        mock_cache.get_or_fetch.return_value = (sample_data, False)

        data, is_stale = await telemetry_service.get_car_data(session_key=9159)

        assert data == sample_data
        assert is_stale is False
        mock_cache.get_or_fetch.assert_called_once()

    @pytest.mark.asyncio
    async def test_car_data_with_driver_filter(self, telemetry_service, mock_cache):
        """Test car data filtered by driver number."""
        sample_data = [
            {"session_key": 9159, "driver_number": 44, "date": "2024-03-24T15:30:00Z", "speed": 310},
        ]
        mock_cache.get_or_fetch.return_value = (sample_data, False)

        data, is_stale = await telemetry_service.get_car_data(
            session_key=9159, driver_number=44
        )

        assert len(data) == 1
        assert data[0]["driver_number"] == 44

    @pytest.mark.asyncio
    async def test_car_data_with_date_filters(self, telemetry_service, mock_cache):
        """Test car data with date_gt and date_lt filters."""
        sample_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:29:00Z", "speed": 300},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "speed": 320},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:31:00Z", "speed": 315},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:32:00Z", "speed": 310},
        ]
        mock_cache.get_or_fetch.return_value = (sample_data, False)

        data, is_stale = await telemetry_service.get_car_data(
            session_key=9159,
            date_gt="2024-03-24T15:29:30Z",
            date_lt="2024-03-24T15:31:30Z",
        )

        # Should only include records between the bounds
        assert len(data) == 2
        assert data[0]["date"] == "2024-03-24T15:30:00Z"
        assert data[1]["date"] == "2024-03-24T15:31:00Z"

    @pytest.mark.asyncio
    async def test_car_data_stale_flag(self, telemetry_service, mock_cache):
        """Test that stale flag is propagated correctly."""
        mock_cache.get_or_fetch.return_value = ([], True)

        _, is_stale = await telemetry_service.get_car_data(session_key=9159)

        assert is_stale is True

    @pytest.mark.asyncio
    async def test_car_data_empty_result(self, telemetry_service, mock_cache):
        """Test handling of empty data result."""
        mock_cache.get_or_fetch.return_value = ([], False)

        data, is_stale = await telemetry_service.get_car_data(session_key=9159)

        assert data == []
        assert is_stale is False


class TestGetCarDataWithLapScoping:
    """Tests for lap-scoped car data filtering."""

    @pytest.mark.asyncio
    async def test_lap_scoped_filtering(self, telemetry_service, mock_cache):
        """Test that lap_number resolves to time range and filters data."""
        # First call: get_or_fetch for laps data
        lap_data = [
            {
                "session_key": 9159,
                "driver_number": 1,
                "lap_number": 5,
                "date_start": "2024-03-24T15:30:00Z",
                "lap_duration": 90.5,
            },
            {
                "session_key": 9159,
                "driver_number": 1,
                "lap_number": 6,
                "date_start": "2024-03-24T15:31:30Z",
                "lap_duration": 89.8,
            },
        ]

        car_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:29:00Z", "speed": 300},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:05Z", "speed": 320},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:31:00Z", "speed": 310},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:32:00Z", "speed": 305},
        ]

        # First call returns lap data, second call returns car data
        mock_cache.get_or_fetch.side_effect = [
            (lap_data, False),  # laps query
            (car_data, False),  # car_data query
        ]

        data, is_stale = await telemetry_service.get_car_data(
            session_key=9159,
            driver_number=1,
            lap_number=5,
        )

        # Lap 5 starts at 15:30:00 and next lap starts at 15:31:30
        # So data between 15:30:00 (exclusive) and 15:31:30 (exclusive) should be included
        assert len(data) == 2
        assert data[0]["date"] == "2024-03-24T15:30:05Z"
        assert data[1]["date"] == "2024-03-24T15:31:00Z"

    @pytest.mark.asyncio
    async def test_lap_scoped_filtering_last_lap_uses_duration(
        self, telemetry_service, mock_cache
    ):
        """Test that last lap uses lap_duration to estimate end time."""
        lap_data = [
            {
                "session_key": 9159,
                "driver_number": 1,
                "lap_number": 10,
                "date_start": "2024-03-24T16:00:00Z",
                "lap_duration": 90.0,
            },
        ]

        car_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T16:00:30Z", "speed": 320},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T16:01:00Z", "speed": 310},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T16:02:00Z", "speed": 305},
        ]

        mock_cache.get_or_fetch.side_effect = [
            (lap_data, False),  # laps
            (car_data, False),  # car_data
        ]

        data, is_stale = await telemetry_service.get_car_data(
            session_key=9159,
            driver_number=1,
            lap_number=10,
        )

        # Lap 10 starts at 16:00:00 with 90s duration, so ends at 16:01:30
        # Records within (16:00:00, 16:01:30): 16:00:30, 16:01:00
        assert len(data) == 2
        assert data[0]["date"] == "2024-03-24T16:00:30Z"
        assert data[1]["date"] == "2024-03-24T16:01:00Z"

    @pytest.mark.asyncio
    async def test_lap_not_found_returns_all_data(self, telemetry_service, mock_cache):
        """Test that if lap is not found, all data is returned."""
        lap_data = [
            {
                "session_key": 9159,
                "driver_number": 1,
                "lap_number": 1,
                "date_start": "2024-03-24T15:00:00Z",
                "lap_duration": 95.0,
            },
        ]

        car_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:00:30Z", "speed": 300},
        ]

        mock_cache.get_or_fetch.side_effect = [
            (lap_data, False),  # laps - doesn't contain lap 99
            (car_data, False),  # car_data
        ]

        data, _ = await telemetry_service.get_car_data(
            session_key=9159,
            driver_number=1,
            lap_number=99,  # Non-existent lap
        )

        # Since lap not found, no date filtering applied, all data returned
        assert len(data) == 1


class TestGetCarDataMultiDriver:
    """Tests for multi-driver car data queries."""

    @pytest.mark.asyncio
    async def test_multi_driver_combines_results(self, telemetry_service, mock_cache):
        """Test that multi-driver query combines data from all drivers."""
        driver1_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "speed": 320},
        ]
        driver44_data = [
            {"session_key": 9159, "driver_number": 44, "date": "2024-03-24T15:30:00Z", "speed": 315},
        ]

        mock_cache.get_or_fetch.side_effect = [
            (driver1_data, False),
            (driver44_data, False),
        ]

        data, is_stale = await telemetry_service.get_car_data_multi_driver(
            session_key=9159,
            driver_numbers=[1, 44],
        )

        assert len(data) == 2
        assert data[0]["driver_number"] == 1
        assert data[1]["driver_number"] == 44
        assert is_stale is False

    @pytest.mark.asyncio
    async def test_multi_driver_stale_propagation(self, telemetry_service, mock_cache):
        """Test that stale flag propagates if any driver data is stale."""
        mock_cache.get_or_fetch.side_effect = [
            ([{"driver_number": 1, "date": "2024-03-24T15:30:00Z"}], False),
            ([{"driver_number": 44, "date": "2024-03-24T15:30:00Z"}], True),
        ]

        _, is_stale = await telemetry_service.get_car_data_multi_driver(
            session_key=9159,
            driver_numbers=[1, 44],
        )

        assert is_stale is True


class TestGetLocation:
    """Tests for TelemetryService.get_location."""

    @pytest.mark.asyncio
    async def test_basic_location_retrieval(self, telemetry_service, mock_cache):
        """Test basic location data retrieval."""
        sample_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "x": 100.5, "y": 200.3, "z": 0.0},
        ]
        mock_cache.get_or_fetch.return_value = (sample_data, False)

        data, is_stale = await telemetry_service.get_location(session_key=9159)

        assert data == sample_data
        assert is_stale is False

    @pytest.mark.asyncio
    async def test_location_with_date_filters(self, telemetry_service, mock_cache):
        """Test location data with date range filters."""
        sample_data = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:29:00Z", "x": 100, "y": 200},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "x": 110, "y": 210},
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:31:00Z", "x": 120, "y": 220},
        ]
        mock_cache.get_or_fetch.return_value = (sample_data, False)

        data, _ = await telemetry_service.get_location(
            session_key=9159,
            date_gt="2024-03-24T15:29:30Z",
            date_lt="2024-03-24T15:30:30Z",
        )

        assert len(data) == 1
        assert data[0]["date"] == "2024-03-24T15:30:00Z"

    @pytest.mark.asyncio
    async def test_location_multi_driver(self, telemetry_service, mock_cache):
        """Test multi-driver location retrieval."""
        driver1_loc = [
            {"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "x": 100, "y": 200},
        ]
        driver44_loc = [
            {"session_key": 9159, "driver_number": 44, "date": "2024-03-24T15:30:00Z", "x": 150, "y": 250},
        ]

        mock_cache.get_or_fetch.side_effect = [
            (driver1_loc, False),
            (driver44_loc, False),
        ]

        data, is_stale = await telemetry_service.get_location_multi_driver(
            session_key=9159,
            driver_numbers=[1, 44],
        )

        assert len(data) == 2
        assert is_stale is False


class TestDateFiltering:
    """Tests for the _apply_date_filters method."""

    def test_no_filters_returns_all(self, telemetry_service):
        """Test that no filters returns all data."""
        data = [
            {"date": "2024-03-24T15:30:00Z"},
            {"date": "2024-03-24T15:31:00Z"},
        ]
        result = telemetry_service._apply_date_filters(data)
        assert result == data

    def test_date_gt_filter(self, telemetry_service):
        """Test date_gt filter excludes earlier records."""
        data = [
            {"date": "2024-03-24T15:29:00Z"},
            {"date": "2024-03-24T15:30:00Z"},
            {"date": "2024-03-24T15:31:00Z"},
        ]
        result = telemetry_service._apply_date_filters(data, date_gt="2024-03-24T15:29:30Z")
        assert len(result) == 2
        assert result[0]["date"] == "2024-03-24T15:30:00Z"

    def test_date_lt_filter(self, telemetry_service):
        """Test date_lt filter excludes later records."""
        data = [
            {"date": "2024-03-24T15:29:00Z"},
            {"date": "2024-03-24T15:30:00Z"},
            {"date": "2024-03-24T15:31:00Z"},
        ]
        result = telemetry_service._apply_date_filters(data, date_lt="2024-03-24T15:30:30Z")
        assert len(result) == 2
        assert result[1]["date"] == "2024-03-24T15:30:00Z"

    def test_records_without_date_are_excluded(self, telemetry_service):
        """Test that records without a date field are excluded when filtering."""
        data = [
            {"date": "2024-03-24T15:30:00Z"},
            {"speed": 300},  # No date field
        ]
        result = telemetry_service._apply_date_filters(data, date_gt="2024-03-24T15:29:00Z")
        assert len(result) == 1

    def test_both_date_filters(self, telemetry_service):
        """Test applying both date_gt and date_lt."""
        data = [
            {"date": "2024-03-24T15:28:00Z"},
            {"date": "2024-03-24T15:29:00Z"},
            {"date": "2024-03-24T15:30:00Z"},
            {"date": "2024-03-24T15:31:00Z"},
            {"date": "2024-03-24T15:32:00Z"},
        ]
        result = telemetry_service._apply_date_filters(
            data, date_gt="2024-03-24T15:28:30Z", date_lt="2024-03-24T15:31:30Z"
        )
        assert len(result) == 3
        assert result[0]["date"] == "2024-03-24T15:29:00Z"
        assert result[1]["date"] == "2024-03-24T15:30:00Z"
        assert result[2]["date"] == "2024-03-24T15:31:00Z"


# --- Router Integration Tests ---


class TestTelemetryRouter:
    """Integration tests for telemetry router endpoints."""

    @pytest.mark.asyncio
    async def test_car_data_endpoint_requires_session_key(self):
        """Test that /api/car_data requires session_key parameter."""
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.get("/api/car_data")
            assert response.status_code == 422  # Validation error

    @pytest.mark.asyncio
    async def test_location_endpoint_requires_session_key(self):
        """Test that /api/location requires session_key parameter."""
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.get("/api/location")
            assert response.status_code == 422  # Validation error

    @pytest.mark.asyncio
    async def test_car_data_endpoint_returns_envelope(self):
        """Test that /api/car_data returns correct API envelope structure."""
        with patch(
            "app.routers.telemetry._get_telemetry_service"
        ) as mock_get_service:
            mock_service = AsyncMock()
            mock_service.get_car_data.return_value = (
                [{"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "speed": 320}],
                False,
            )
            mock_get_service.return_value = mock_service

            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get("/api/car_data?session_key=9159")

            assert response.status_code == 200
            body = response.json()
            assert "data" in body
            assert "metadata" in body
            assert "error" in body
            assert body["metadata"]["session_key"] == 9159
            assert body["metadata"]["page"] == 1
            assert body["metadata"]["page_size"] == 100
            assert body["error"] is None

    @pytest.mark.asyncio
    async def test_location_endpoint_returns_envelope(self):
        """Test that /api/location returns correct API envelope structure."""
        with patch(
            "app.routers.telemetry._get_telemetry_service"
        ) as mock_get_service:
            mock_service = AsyncMock()
            mock_service.get_location.return_value = (
                [{"session_key": 9159, "driver_number": 1, "date": "2024-03-24T15:30:00Z", "x": 100.0, "y": 200.0}],
                False,
            )
            mock_get_service.return_value = mock_service

            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get("/api/location?session_key=9159")

            assert response.status_code == 200
            body = response.json()
            assert "data" in body
            assert len(body["data"]) == 1
            assert body["metadata"]["total_count"] == 1

    @pytest.mark.asyncio
    async def test_car_data_pagination(self):
        """Test pagination on /api/car_data endpoint."""
        with patch(
            "app.routers.telemetry._get_telemetry_service"
        ) as mock_get_service:
            mock_service = AsyncMock()
            # Return 5 items
            mock_service.get_car_data.return_value = (
                [{"id": i, "date": f"2024-03-24T15:30:0{i}Z"} for i in range(5)],
                False,
            )
            mock_get_service.return_value = mock_service

            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get(
                    "/api/car_data?session_key=9159&page=1&page_size=2"
                )

            assert response.status_code == 200
            body = response.json()
            assert len(body["data"]) == 2
            assert body["metadata"]["total_count"] == 5
            assert body["metadata"]["page"] == 1
            assert body["metadata"]["page_size"] == 2

    @pytest.mark.asyncio
    async def test_car_data_with_all_query_params(self):
        """Test /api/car_data with all optional query parameters."""
        with patch(
            "app.routers.telemetry._get_telemetry_service"
        ) as mock_get_service:
            mock_service = AsyncMock()
            mock_service.get_car_data.return_value = ([], False)
            mock_get_service.return_value = mock_service

            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get(
                    "/api/car_data?session_key=9159&driver_number=44&lap_number=5"
                    "&date_gt=2024-03-24T15:00:00Z&date_lt=2024-03-24T16:00:00Z"
                )

            assert response.status_code == 200
            mock_service.get_car_data.assert_called_once_with(
                session_key=9159,
                driver_number=44,
                lap_number=5,
                date_gt="2024-03-24T15:00:00Z",
                date_lt="2024-03-24T16:00:00Z",
            )

    @pytest.mark.asyncio
    async def test_car_data_stale_metadata(self):
        """Test that is_stale flag is reflected in response metadata."""
        with patch(
            "app.routers.telemetry._get_telemetry_service"
        ) as mock_get_service:
            mock_service = AsyncMock()
            mock_service.get_car_data.return_value = ([], True)
            mock_get_service.return_value = mock_service

            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get("/api/car_data?session_key=9159")

            assert response.status_code == 200
            body = response.json()
            assert body["metadata"]["is_stale"] is True
