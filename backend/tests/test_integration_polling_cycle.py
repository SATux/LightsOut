"""Integration tests for the backend polling cycle.

Tests the full integration between:
1. Backend → mocked OpenF1 API request/response (live polling fetches data)
2. Cache warming and serving cycle (data stored, served from cache within TTL)
3. Admin operations (pruning removes old sessions, cache invalidation forces re-fetch)

Requirements: 4.1, 11.1, 20.4
"""

import asyncio
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio

from app.config import Settings
from app.data.cache_layer import CacheLayer
from app.data.repository import Database
from app.services.admin_service import AdminService
from app.services.live_polling_service import LivePollingService
from app.utils.resilience import GracefulDegradation, DatabasePassThrough


@pytest_asyncio.fixture
async def db(tmp_path):
    """Create a real SQLite database for integration testing."""
    db_path = str(tmp_path / "test_integration.db")
    database = Database(db_path=db_path)
    await database.init_db()
    yield database
    await database.close()


@pytest_asyncio.fixture
async def settings(tmp_path):
    """Create settings for integration testing."""
    return Settings(
        CACHE_TTL_LIVE=10,
        CACHE_TTL_HISTORICAL=86400,
        DB_PATH=str(tmp_path / "test_integration.db"),
        POLLING_INTERVAL=1,
        OPENF1_BASE_URL="https://api.openf1.org/v1",
        API_KEY=None,
    )


@pytest_asyncio.fixture
async def degradation():
    """Create a fresh GracefulDegradation instance for each test."""
    return GracefulDegradation(failure_threshold=5, cooldown_seconds=60.0)


@pytest_asyncio.fixture
async def db_pass_through():
    """Create a fresh DatabasePassThrough instance for each test."""
    return DatabasePassThrough()


@pytest_asyncio.fixture
async def cache(db, settings, degradation, db_pass_through):
    """Create a CacheLayer wired to the real database."""
    return CacheLayer(
        db=db, settings=settings,
        degradation=degradation, db_pass_through=db_pass_through,
    )


@pytest_asyncio.fixture
async def mock_client():
    """Create a mock OpenF1 client that simulates API responses."""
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


@pytest_asyncio.fixture
async def polling_service(db, mock_client, cache, settings, degradation):
    """Create a LivePollingService with real DB and mocked OpenF1 client."""
    service = LivePollingService(
        db=db, client=mock_client, cache=cache,
        settings=settings, degradation=degradation,
    )
    yield service
    if service.is_polling:
        await service.stop_polling()


@pytest_asyncio.fixture
async def admin_service(db):
    """Create an AdminService with the real test database."""
    return AdminService(db)


@pytest_asyncio.fixture
async def seeded_db(db):
    """Seed the database with a meeting and live session for tests."""
    await db.insert("meetings", {
        "meeting_key": 1,
        "meeting_name": "Test Grand Prix",
        "year": 2024,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    await db.insert("sessions", {
        "session_key": 9159,
        "meeting_key": 1,
        "session_name": "Race",
        "session_type": "Race",
        "date_start": datetime.now(timezone.utc).isoformat(),
        "status": "live",
        "is_complete": False,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    return db


# =============================================================================
# 1. Backend → mocked OpenF1 API request/response (polling fetches & stores)
# =============================================================================


class TestPollingFetchesMockedApi:
    """Test that the polling service fetches from the mocked OpenF1 API
    and stores results in the real SQLite database."""

    @pytest.mark.asyncio
    async def test_poll_fetches_car_data_and_stores(
        self, seeded_db, mock_client, polling_service
    ):
        """Polling should fetch car_data from mocked API and store in DB."""
        mock_client.get_car_data = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:30:00Z",
                "speed": 320,
                "rpm": 12000,
                "throttle": 100,
                "brake": 0,
                "drs": 1,
                "n_gear": 8,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "session_key": 9159,
                "driver_number": 44,
                "date": "2024-03-24T15:30:01Z",
                "speed": 315,
                "rpm": 11800,
                "throttle": 98,
                "brake": 0,
                "drs": 0,
                "n_gear": 8,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        polling_service._session_key = 9159
        polling_service._is_polling = True

        # Simulate one poll cycle for car_data
        await polling_service._poll_data_type(
            "car_data",
            lambda date_gt: mock_client.get_car_data(
                session_key=9159, date_gt=date_gt
            ),
        )

        # Verify data was stored in the real database
        stored = await seeded_db.query("car_data", filters={"session_key": 9159})
        assert len(stored) == 2
        assert stored[0]["speed"] == 320
        assert stored[1]["driver_number"] == 44

    @pytest.mark.asyncio
    async def test_poll_fetches_laps_and_updates_current_lap(
        self, seeded_db, mock_client, polling_service
    ):
        """Polling laps should store data and update the current lap counter."""
        mock_client.get_laps = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "lap_number": 15,
                "lap_duration": 90.5,
                "date_start": "2024-03-24T15:30:00Z",
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
            {
                "session_key": 9159,
                "driver_number": 44,
                "lap_number": 16,
                "lap_duration": 89.8,
                "date_start": "2024-03-24T15:31:30Z",
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        polling_service._session_key = 9159

        await polling_service._poll_data_type(
            "laps",
            lambda date_gt: mock_client.get_laps(session_key=9159),
        )

        # Verify data stored
        stored = await seeded_db.query("laps", filters={"session_key": 9159})
        assert len(stored) == 2

        # Verify current lap was updated to the max lap number
        assert polling_service._current_lap == 16

    @pytest.mark.asyncio
    async def test_poll_weather_stores_in_db(
        self, seeded_db, mock_client, polling_service
    ):
        """Polling weather data should store it in the real database."""
        mock_client.get_weather = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "date": "2024-03-24T15:00:00Z",
                "air_temperature": 22.5,
                "track_temperature": 38.1,
                "humidity": 45.0,
                "wind_speed": 3.2,
                "wind_direction": 180,
                "pressure": 1013.0,
                "rainfall": False,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        polling_service._session_key = 9159

        await polling_service._poll_data_type(
            "weather",
            lambda date_gt: mock_client.get_weather(
                session_key=9159, date_gt=date_gt
            ),
        )

        stored = await seeded_db.query("weather", filters={"session_key": 9159})
        assert len(stored) == 1
        assert stored[0]["air_temperature"] == 22.5

    @pytest.mark.asyncio
    async def test_poll_tracks_delta_timestamps(
        self, seeded_db, mock_client, polling_service
    ):
        """After polling, last_poll_timestamps should reflect the latest date."""
        mock_client.get_car_data = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:30:05Z",
                "speed": 310,
                "rpm": 11500,
                "throttle": 95,
                "brake": 0,
                "drs": 0,
                "n_gear": 7,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        polling_service._session_key = 9159

        await polling_service._poll_data_type(
            "car_data",
            lambda date_gt: mock_client.get_car_data(
                session_key=9159, date_gt=date_gt
            ),
        )

        assert polling_service._last_poll_timestamps["car_data"] == "2024-03-24T15:30:05Z"

    @pytest.mark.asyncio
    async def test_get_updates_since_returns_stored_data(
        self, seeded_db, mock_client, polling_service
    ):
        """After polling stores data, get_updates_since should return it."""
        # Insert data via polling
        mock_client.get_car_data = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:30:10Z",
                "speed": 325,
                "rpm": 12200,
                "throttle": 100,
                "brake": 0,
                "drs": 1,
                "n_gear": 8,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        polling_service._session_key = 9159
        polling_service._session_status = "live"

        await polling_service._poll_data_type(
            "car_data",
            lambda date_gt: mock_client.get_car_data(
                session_key=9159, date_gt=date_gt
            ),
        )

        # Now query updates since a time before the stored data
        since = datetime(2024, 3, 24, 15, 30, 0, tzinfo=timezone.utc)
        updates = await polling_service.get_updates_since(since)

        assert len(updates["car_data"]) == 1
        assert updates["car_data"][0]["speed"] == 325
        assert updates["session_status"] == "live"


# =============================================================================
# 2. Cache warming and serving cycle
# =============================================================================


class TestCacheWarmingAndServing:
    """Test that the cache layer stores polled data and serves it
    without re-fetching when within TTL."""

    @pytest.mark.asyncio
    async def test_cache_warming_stores_fetched_data(
        self, seeded_db, cache
    ):
        """get_or_fetch should call fetch_fn and store data on cache miss."""
        fetch_fn = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:00:00",
                "speed": 300,
                "rpm": 11000,
                "throttle": 90,
                "brake": 0,
                "drs": 0,
                "n_gear": 7,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Data fetched and returned
        fetch_fn.assert_called_once()
        assert len(data) == 1
        assert data[0]["speed"] == 300
        assert is_stale is False

        # Verify cache metadata was created
        meta = await seeded_db.query(
            "cache_metadata",
            filters={"table_name": "car_data", "session_key": 9159},
        )
        assert len(meta) == 1

    @pytest.mark.asyncio
    async def test_cache_serves_data_without_refetch_within_ttl(
        self, seeded_db, cache
    ):
        """Within TTL, cache should serve data without calling fetch_fn again."""
        # First call: warms the cache
        fetch_fn_1 = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:00:00",
                "speed": 305,
                "rpm": 11200,
                "throttle": 92,
                "brake": 0,
                "drs": 0,
                "n_gear": 7,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn_1,
        )
        fetch_fn_1.assert_called_once()

        # Second call: should serve from cache (within 10s TTL)
        fetch_fn_2 = AsyncMock(return_value=[])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn_2,
        )

        # fetch_fn_2 should NOT have been called
        fetch_fn_2.assert_not_called()
        assert len(data) == 1
        assert data[0]["speed"] == 305
        assert is_stale is False

    @pytest.mark.asyncio
    async def test_cache_refetches_after_ttl_expires(
        self, seeded_db, cache
    ):
        """After TTL expires, cache should trigger a re-fetch."""
        # Pre-populate expired cache metadata
        expired_time = (
            datetime.now(timezone.utc) - timedelta(seconds=20)
        ).isoformat()
        await seeded_db.insert("car_data", {
            "session_key": 9159,
            "driver_number": 1,
            "date": "2024-03-24T14:59:50",
            "speed": 280,
            "rpm": 10000,
            "throttle": 80,
            "brake": 0,
            "drs": 0,
            "n_gear": 6,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })
        await seeded_db.insert("cache_metadata", {
            "table_name": "car_data",
            "session_key": 9159,
            "last_fetched": expired_time,
            "ttl_seconds": 10,
            "is_complete": False,
        })

        # fetch_fn returns fresh data
        fetch_fn = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:01:00",
                "speed": 330,
                "rpm": 12500,
                "throttle": 100,
                "brake": 0,
                "drs": 1,
                "n_gear": 8,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Should have called fetch_fn because TTL expired
        fetch_fn.assert_called_once()
        assert is_stale is False
        assert any(d["speed"] == 330 for d in data)

    @pytest.mark.asyncio
    async def test_completed_session_cache_never_expires(
        self, seeded_db, cache
    ):
        """Completed session data is served permanently without re-fetch."""
        # Mark session as completed
        conn = await seeded_db.connect()
        await conn.execute(
            "UPDATE sessions SET is_complete = TRUE, status = 'completed' "
            "WHERE session_key = 9159"
        )
        await conn.commit()

        # Insert data with very old cache metadata
        await seeded_db.insert("car_data", {
            "session_key": 9159,
            "driver_number": 1,
            "date": "2024-03-24T14:00:00",
            "speed": 290,
            "rpm": 10500,
            "throttle": 85,
            "brake": 0,
            "drs": 0,
            "n_gear": 7,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })
        old_time = (
            datetime.now(timezone.utc) - timedelta(days=30)
        ).isoformat()
        await seeded_db.insert("cache_metadata", {
            "table_name": "car_data",
            "session_key": 9159,
            "last_fetched": old_time,
            "ttl_seconds": -1,
            "is_complete": True,
        })

        fetch_fn = AsyncMock(return_value=[])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Should NOT re-fetch - permanent cache
        fetch_fn.assert_not_called()
        assert len(data) == 1
        assert data[0]["speed"] == 290
        assert is_stale is False

    @pytest.mark.asyncio
    async def test_fetch_failure_serves_stale_data(
        self, seeded_db, cache
    ):
        """If API fetch fails, stale cached data is served instead of error."""
        # Insert stale data with expired metadata
        await seeded_db.insert("car_data", {
            "session_key": 9159,
            "driver_number": 1,
            "date": "2024-03-24T14:50:00",
            "speed": 275,
            "rpm": 9800,
            "throttle": 78,
            "brake": 0,
            "drs": 0,
            "n_gear": 6,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })
        expired_time = (
            datetime.now(timezone.utc) - timedelta(seconds=30)
        ).isoformat()
        await seeded_db.insert("cache_metadata", {
            "table_name": "car_data",
            "session_key": 9159,
            "last_fetched": expired_time,
            "ttl_seconds": 10,
            "is_complete": False,
        })

        # Fetch fails
        fetch_fn = AsyncMock(side_effect=Exception("OpenF1 API timeout"))

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Should return stale data, not crash
        assert len(data) == 1
        assert data[0]["speed"] == 275
        assert is_stale is True


# =============================================================================
# 3. Admin operations (pruning, invalidation)
# =============================================================================


class TestAdminPruningAndInvalidation:
    """Test admin operations interact correctly with cached data."""

    @pytest.mark.asyncio
    async def test_cache_invalidation_forces_refetch(
        self, seeded_db, cache
    ):
        """After admin invalidates cache, next request must re-fetch."""
        # Warm the cache
        fetch_fn_1 = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:00:00",
                "speed": 310,
                "rpm": 11500,
                "throttle": 95,
                "brake": 0,
                "drs": 0,
                "n_gear": 7,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn_1,
        )
        fetch_fn_1.assert_called_once()

        # Invalidate via cache layer (simulating admin action)
        await cache.invalidate("car_data", 9159)

        # Now fetch should be called again since metadata is gone
        fetch_fn_2 = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T15:05:00",
                "speed": 340,
                "rpm": 13000,
                "throttle": 100,
                "brake": 0,
                "drs": 1,
                "n_gear": 8,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn_2,
        )

        fetch_fn_2.assert_called_once()
        assert is_stale is False
        assert any(d["speed"] == 340 for d in data)

    @pytest.mark.asyncio
    async def test_admin_invalidate_cache_via_service(
        self, seeded_db, admin_service, cache
    ):
        """AdminService.invalidate_cache removes cache entry from DB."""
        # Warm cache
        fetch_fn = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 44,
                "date": "2024-03-24T15:00:00",
                "speed": 295,
                "rpm": 10800,
                "throttle": 88,
                "brake": 0,
                "drs": 0,
                "n_gear": 7,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])
        await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 44},
            fetch_fn=fetch_fn,
        )

        # Verify cache exists
        meta = await seeded_db.query(
            "cache_metadata",
            filters={"table_name": "car_data", "session_key": 9159},
        )
        assert len(meta) == 1

        # Admin invalidates it
        result = await admin_service.invalidate_cache("car_data", 9159)
        assert result is True

        # Verify cache metadata is gone
        meta_after = await seeded_db.query(
            "cache_metadata",
            filters={"table_name": "car_data", "session_key": 9159},
        )
        assert len(meta_after) == 0

    @pytest.mark.asyncio
    async def test_pruning_removes_old_sessions(
        self, seeded_db, admin_service
    ):
        """Pruning should remove sessions older than max_age_days."""
        # Add an old meeting and session
        await seeded_db.insert("meetings", {
            "meeting_key": 99,
            "meeting_name": "Very Old GP",
            "year": 2020,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })
        await seeded_db.insert("sessions", {
            "session_key": 5000,
            "meeting_key": 99,
            "session_name": "Race",
            "session_type": "Race",
            "date_start": "2020-01-01T00:00:00",
            "status": "completed",
            "is_complete": True,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })

        # Add data for the old session
        await seeded_db.insert("car_data", {
            "session_key": 5000,
            "driver_number": 1,
            "date": "2020-01-01T14:00:00",
            "speed": 300,
            "rpm": 11000,
            "throttle": 90,
            "brake": 0,
            "drs": 0,
            "n_gear": 7,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })
        await seeded_db.insert("laps", {
            "session_key": 5000,
            "driver_number": 1,
            "lap_number": 1,
            "lap_duration": 92.3,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })
        await seeded_db.insert("cache_metadata", {
            "table_name": "car_data",
            "session_key": 5000,
            "last_fetched": "2020-01-01T14:00:00",
            "ttl_seconds": -1,
            "is_complete": True,
        })

        # Prune with max_age_days=7 (the old session is years old)
        event = await admin_service.prune_data(max_age_days=7)

        assert 5000 in (event.sessions_removed or [])
        assert event.trigger_type == "manual"

        # Verify the old session data was removed
        car_data = await seeded_db.query(
            "car_data", filters={"session_key": 5000}
        )
        assert len(car_data) == 0

        laps_data = await seeded_db.query(
            "laps", filters={"session_key": 5000}
        )
        assert len(laps_data) == 0

        # Verify the recent session (9159) was NOT removed
        recent = await seeded_db.query(
            "sessions", filters={"session_key": 9159}
        )
        assert len(recent) == 1

    @pytest.mark.asyncio
    async def test_pruning_preserves_favorite_sessions(
        self, seeded_db, admin_service
    ):
        """Pruning should preserve sessions linked to favorite drivers."""
        # Set up user preferences with a favorite driver
        await seeded_db.insert("user_preferences", {
            "id": 1,
            "favorite_drivers": "[44]",
            "favorite_teams": "[]",
            "favorite_tracks": "[]",
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })

        # Add an old session with data for the favorite driver
        await seeded_db.insert("meetings", {
            "meeting_key": 88,
            "meeting_name": "Favorite GP",
            "year": 2021,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })
        await seeded_db.insert("sessions", {
            "session_key": 6000,
            "meeting_key": 88,
            "session_name": "Race",
            "session_type": "Race",
            "date_start": "2021-01-01T00:00:00",
            "status": "completed",
            "is_complete": True,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })

        # Add driver 44 (favorite) to this session
        await seeded_db.insert("drivers", {
            "session_key": 6000,
            "driver_number": 44,
            "full_name": "Lewis Hamilton",
            "name_acronym": "HAM",
            "team_name": "Mercedes",
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })

        # Add car data for this session
        await seeded_db.insert("car_data", {
            "session_key": 6000,
            "driver_number": 44,
            "date": "2021-01-01T14:00:00",
            "speed": 315,
            "rpm": 11800,
            "throttle": 97,
            "brake": 0,
            "drs": 0,
            "n_gear": 8,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        })

        # Prune (session 6000 is very old but has favorite driver)
        event = await admin_service.prune_data(max_age_days=7)

        # Session 6000 should NOT be pruned (favorite driver)
        assert 6000 not in (event.sessions_removed or [])

        # Verify data still exists
        car_data = await seeded_db.query(
            "car_data", filters={"session_key": 6000}
        )
        assert len(car_data) == 1

    @pytest.mark.asyncio
    async def test_pruning_records_history(
        self, seeded_db, admin_service
    ):
        """Pruning should record the event in pruning_history table."""
        event = await admin_service.prune_data(max_age_days=30)

        history = await admin_service.get_pruning_history()
        assert len(history) >= 1
        assert history[0].trigger_type == "manual"
        assert history[0].triggered_at is not None

    @pytest.mark.asyncio
    async def test_session_completion_transitions_cache_to_permanent(
        self, seeded_db, cache
    ):
        """When a session is marked complete, all cache entries become permanent."""
        # Warm cache with live TTL
        fetch_fn = AsyncMock(return_value=[
            {
                "session_key": 9159,
                "driver_number": 1,
                "date": "2024-03-24T16:00:00",
                "speed": 312,
                "rpm": 11600,
                "throttle": 96,
                "brake": 0,
                "drs": 0,
                "n_gear": 8,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            },
        ])
        await cache.get_or_fetch(
            table="car_data",
            session_key=9159,
            params={"session_key": 9159, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Mark session as complete
        await cache.mark_complete(9159)

        # Verify cache metadata is now permanent
        meta = await seeded_db.query(
            "cache_metadata",
            filters={"table_name": "car_data", "session_key": 9159},
        )
        assert len(meta) == 1
        assert meta[0]["is_complete"] == 1
        assert meta[0]["ttl_seconds"] == -1

        # Verify session marked complete in sessions table
        sessions = await seeded_db.query(
            "sessions", filters={"session_key": 9159}
        )
        assert sessions[0]["is_complete"] == 1
