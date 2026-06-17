"""Tests for the Live Polling Service and Router.

Covers:
- Delta query returns only records after given timestamp
- Polling service start/stop lifecycle
- Session end detection
"""

import asyncio
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.live_polling_service import LivePollingService


@pytest.fixture
def mock_db():
    """Create a mock Database instance."""
    db = AsyncMock()
    db.bulk_insert = AsyncMock(return_value=0)
    db.query_raw = AsyncMock(return_value=[])
    db.connect = AsyncMock()
    return db


@pytest.fixture
def mock_client():
    """Create a mock OpenF1Client instance."""
    client = AsyncMock()
    client.get_car_data = AsyncMock(return_value=[])
    client.get_laps = AsyncMock(return_value=[])
    client.get_positions = AsyncMock(return_value=[])
    client.get_intervals = AsyncMock(return_value=[])
    client.get_weather = AsyncMock(return_value=[])
    client.get_race_control = AsyncMock(return_value=[])
    client.get_team_radio = AsyncMock(return_value=[])
    client.get_location = AsyncMock(return_value=[])
    client.get_sessions = AsyncMock(return_value=[])
    return client


@pytest.fixture
def mock_cache():
    """Create a mock CacheLayer instance."""
    cache = AsyncMock()
    cache.mark_complete = AsyncMock()
    return cache


@pytest.fixture
def mock_settings():
    """Create a mock Settings instance with short polling interval."""
    settings = MagicMock()
    settings.POLLING_INTERVAL = 1  # 1 second for fast tests
    settings.OPENF1_BASE_URL = "https://api.openf1.org/v1"
    settings.API_KEY = None
    settings.CACHE_TTL_LIVE = 10
    settings.CACHE_TTL_HISTORICAL = 86400
    settings.DB_PATH = ":memory:"
    return settings


@pytest.fixture
def service(mock_db, mock_client, mock_cache, mock_settings):
    """Create a LivePollingService with mocked dependencies."""
    return LivePollingService(
        db=mock_db, client=mock_client, cache=mock_cache, settings=mock_settings
    )


class TestDeltaQuery:
    """Tests for get_updates_since - delta query logic."""

    @pytest.mark.asyncio
    async def test_returns_only_records_after_timestamp(self, service, mock_db):
        """Delta query should only return records with date > given timestamp."""
        now = datetime.now(timezone.utc)
        since = now - timedelta(seconds=10)

        # Simulate records returned from the database
        mock_db.query_raw = AsyncMock(
            return_value=[
                {"date": (now - timedelta(seconds=5)).isoformat(), "driver_number": 1},
                {"date": (now - timedelta(seconds=2)).isoformat(), "driver_number": 44},
            ]
        )

        # Start polling to set session state
        service._session_key = 9159
        service._session_status = "live"

        result = await service.get_updates_since(since)

        # Verify that query_raw was called with the correct SQL and timestamp
        calls = mock_db.query_raw.call_args_list
        assert len(calls) > 0
        for call in calls:
            sql = call[0][0]
            params = call[0][1]
            assert "WHERE date > ?" in sql
            assert params == (since.isoformat(),)

    @pytest.mark.asyncio
    async def test_returns_empty_when_no_new_data(self, service, mock_db):
        """Delta query should return empty lists when no data exists after timestamp."""
        now = datetime.now(timezone.utc)
        mock_db.query_raw = AsyncMock(return_value=[])

        service._session_key = 9159
        service._session_status = "live"

        result = await service.get_updates_since(now)

        assert result["car_data"] == []
        assert result["laps"] == []
        assert result["positions"] == []
        assert result["intervals"] == []
        assert result["weather"] == []
        assert result["race_control"] == []
        assert result["team_radio"] == []
        assert result["location"] == []

    @pytest.mark.asyncio
    async def test_includes_session_metadata(self, service, mock_db):
        """Delta query should include session_status, current_lap, and elapsed_time."""
        now = datetime.now(timezone.utc)
        mock_db.query_raw = AsyncMock(return_value=[])

        service._session_key = 9159
        service._session_status = "live"
        service._current_lap = 42
        service._session_start_time = now - timedelta(hours=1, minutes=23, seconds=45)

        result = await service.get_updates_since(now)

        assert result["session_status"] == "live"
        assert result["current_lap"] == 42
        assert result["elapsed_time"] is not None
        assert result["elapsed_time"].startswith("PT")

    @pytest.mark.asyncio
    async def test_queries_all_data_types(self, service, mock_db):
        """Delta query should query all tracked data types."""
        now = datetime.now(timezone.utc)
        mock_db.query_raw = AsyncMock(return_value=[])

        service._session_key = 9159
        service._session_status = "live"

        result = await service.get_updates_since(now)

        # Should have called query_raw for each of the 8 data types
        assert mock_db.query_raw.call_count == 8

        # All data types should be present in the result
        for data_type in [
            "car_data",
            "laps",
            "positions",
            "intervals",
            "weather",
            "race_control",
            "team_radio",
            "location",
        ]:
            assert data_type in result


class TestPollingLifecycle:
    """Tests for start_polling/stop_polling lifecycle."""

    @pytest.mark.asyncio
    async def test_start_polling_sets_state(self, service):
        """Starting polling should set session key and status."""
        await service.start_polling(9159)

        assert service.is_polling is True
        assert service.session_key == 9159
        assert service.session_status == "live"

        # Cleanup
        await service.stop_polling()

    @pytest.mark.asyncio
    async def test_stop_polling_clears_state(self, service):
        """Stopping polling should clear the is_polling flag."""
        await service.start_polling(9159)
        await service.stop_polling()

        assert service.is_polling is False

    @pytest.mark.asyncio
    async def test_start_polling_resets_timestamps(self, service):
        """Starting polling should reset all last_poll_timestamps."""
        # Set some existing timestamps
        service._last_poll_timestamps["car_data"] = "2024-01-01T00:00:00"

        await service.start_polling(9159)

        # All timestamps should be reset to None
        for ts in service._last_poll_timestamps.values():
            assert ts is None

        # Cleanup
        await service.stop_polling()

    @pytest.mark.asyncio
    async def test_start_polling_stops_existing_session(self, service, mock_client):
        """Starting polling for a new session stops the previous one first."""
        await service.start_polling(9159)
        assert service.session_key == 9159

        await service.start_polling(9200)
        assert service.session_key == 9200
        assert service.is_polling is True

        # Cleanup
        await service.stop_polling()

    @pytest.mark.asyncio
    async def test_start_polling_same_session_noop(self, service):
        """Starting polling for the same session is a no-op."""
        await service.start_polling(9159)
        task_1 = service._task

        await service.start_polling(9159)
        task_2 = service._task

        # Same task should still be running
        assert task_1 is task_2

        # Cleanup
        await service.stop_polling()

    @pytest.mark.asyncio
    async def test_stop_polling_when_not_started(self, service):
        """Stopping when not polling should not raise."""
        await service.stop_polling()
        assert service.is_polling is False


class TestSessionEndDetection:
    """Tests for session end detection logic."""

    @pytest.mark.asyncio
    async def test_detects_finished_session(self, service, mock_client, mock_cache):
        """Session end is detected when OpenF1 reports 'Finished' status."""
        mock_client.get_sessions = AsyncMock(
            return_value=[{"session_key": 9159, "status": "Finished"}]
        )

        service._session_key = 9159
        service._is_polling = True
        service._session_status = "live"

        await service._check_session_end()

        assert service.session_status == "completed"
        mock_cache.mark_complete.assert_called_once_with(9159)

    @pytest.mark.asyncio
    async def test_detects_finalised_session(self, service, mock_client, mock_cache):
        """Session end is detected when OpenF1 reports 'Finalised' status."""
        mock_client.get_sessions = AsyncMock(
            return_value=[{"session_key": 9159, "status": "Finalised"}]
        )

        service._session_key = 9159
        service._is_polling = True
        service._session_status = "live"

        await service._check_session_end()

        assert service.session_status == "completed"
        mock_cache.mark_complete.assert_called_once_with(9159)

    @pytest.mark.asyncio
    async def test_no_end_when_session_still_live(self, service, mock_client, mock_cache):
        """No state transition when session is still live."""
        mock_client.get_sessions = AsyncMock(
            return_value=[{"session_key": 9159, "status": "Started"}]
        )

        service._session_key = 9159
        service._is_polling = True
        service._session_status = "live"

        await service._check_session_end()

        assert service.session_status == "live"
        mock_cache.mark_complete.assert_not_called()

    @pytest.mark.asyncio
    async def test_handles_session_check_error_gracefully(
        self, service, mock_client, mock_cache
    ):
        """Session end check handles API errors without crashing."""
        mock_client.get_sessions = AsyncMock(side_effect=Exception("API timeout"))

        service._session_key = 9159
        service._is_polling = True
        service._session_status = "live"

        # Should not raise
        await service._check_session_end()

        # Status should remain live on error
        assert service.session_status == "live"
        mock_cache.mark_complete.assert_not_called()

    @pytest.mark.asyncio
    async def test_no_check_without_session_key(self, service, mock_client):
        """Session end check is a no-op when no session key is set."""
        service._session_key = None

        await service._check_session_end()

        mock_client.get_sessions.assert_not_called()


class TestPollDataTypes:
    """Tests for individual data type polling."""

    @pytest.mark.asyncio
    async def test_updates_last_poll_timestamp(self, service, mock_client, mock_db):
        """Polling a data type should update the last poll timestamp."""
        mock_client.get_car_data = AsyncMock(
            return_value=[
                {"date": "2024-03-24T15:30:00Z", "driver_number": 1, "speed": 320},
                {"date": "2024-03-24T15:30:05Z", "driver_number": 1, "speed": 315},
            ]
        )

        service._session_key = 9159

        await service._poll_data_type(
            "car_data",
            lambda date_gt: mock_client.get_car_data(
                session_key=9159, date_gt=date_gt
            ),
        )

        # Last poll timestamp should be the latest date from the data
        assert service._last_poll_timestamps["car_data"] == "2024-03-24T15:30:05Z"

    @pytest.mark.asyncio
    async def test_stores_data_in_database(self, service, mock_client, mock_db):
        """Polled data should be stored via bulk_insert."""
        data = [
            {"date": "2024-03-24T15:30:00Z", "driver_number": 1, "speed": 320},
        ]
        mock_client.get_car_data = AsyncMock(return_value=data)

        service._session_key = 9159

        await service._poll_data_type(
            "car_data",
            lambda date_gt: mock_client.get_car_data(
                session_key=9159, date_gt=date_gt
            ),
        )

        mock_db.bulk_insert.assert_called_once_with("car_data", data)

    @pytest.mark.asyncio
    async def test_updates_current_lap_from_laps_data(self, service, mock_client, mock_db):
        """Polling laps should update the current_lap field."""
        laps_data = [
            {"date": "2024-03-24T15:30:00Z", "driver_number": 1, "lap_number": 42},
            {"date": "2024-03-24T15:31:00Z", "driver_number": 44, "lap_number": 43},
        ]
        mock_client.get_laps = AsyncMock(return_value=laps_data)

        service._session_key = 9159

        await service._poll_data_type(
            "laps",
            lambda date_gt: mock_client.get_laps(session_key=9159),
        )

        assert service._current_lap == 43

    @pytest.mark.asyncio
    async def test_handles_poll_error_gracefully(self, service, mock_client, mock_db):
        """Polling errors should be caught and not crash the service."""
        mock_client.get_car_data = AsyncMock(side_effect=Exception("Connection error"))

        service._session_key = 9159

        # Should not raise
        await service._poll_data_type(
            "car_data",
            lambda date_gt: mock_client.get_car_data(
                session_key=9159, date_gt=date_gt
            ),
        )

        # Data should not be stored
        mock_db.bulk_insert.assert_not_called()


class TestElapsedTime:
    """Tests for elapsed time calculation."""

    def test_elapsed_time_format(self, service):
        """Elapsed time should be in ISO duration format."""
        service._session_start_time = datetime.now(timezone.utc) - timedelta(
            hours=1, minutes=23, seconds=45
        )

        elapsed = service._get_elapsed_time()

        assert elapsed is not None
        assert elapsed.startswith("PT")
        assert "1H" in elapsed
        assert "23M" in elapsed

    def test_elapsed_time_none_without_start(self, service):
        """Elapsed time should be None if no session start time is set."""
        service._session_start_time = None

        elapsed = service._get_elapsed_time()

        assert elapsed is None


class TestExtractLatestDate:
    """Tests for _extract_latest_date helper."""

    def test_extracts_max_date(self, service):
        """Should return the latest date from records."""
        data = [
            {"date": "2024-03-24T15:30:00Z"},
            {"date": "2024-03-24T15:31:00Z"},
            {"date": "2024-03-24T15:29:00Z"},
        ]

        result = service._extract_latest_date(data)

        assert result == "2024-03-24T15:31:00Z"

    def test_returns_none_for_empty_data(self, service):
        """Should return None for empty data."""
        result = service._extract_latest_date([])
        assert result is None

    def test_returns_none_for_no_date_fields(self, service):
        """Should return None if records have no date field."""
        data = [{"driver_number": 1}, {"driver_number": 44}]

        result = service._extract_latest_date(data)

        assert result is None
