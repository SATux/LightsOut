"""Tests for the Cache Layer module."""

import asyncio
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, patch

import pytest

from app.config import Settings
from app.data.cache_layer import CacheLayer
from app.data.repository import Database


@pytest.fixture
async def db():
    """Create an in-memory database with schema for testing."""
    database = Database(db_path=":memory:")
    await database.init_db()
    yield database
    await database.close()


@pytest.fixture
def settings():
    """Create test settings with known TTL values."""
    return Settings(
        CACHE_TTL_LIVE=10,
        CACHE_TTL_HISTORICAL=86400,
        DB_PATH=":memory:",
    )


@pytest.fixture
async def cache(db, settings):
    """Create a CacheLayer instance for testing."""
    return CacheLayer(db=db, settings=settings)


@pytest.fixture
async def db_with_session(db):
    """Create a database with a session and meeting for testing."""
    # Insert a meeting first (foreign key requirement)
    await db.insert("meetings", {
        "meeting_key": 1,
        "meeting_name": "Test GP",
        "year": 2024,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    # Insert a live (non-complete) session
    await db.insert("sessions", {
        "session_key": 9159,
        "meeting_key": 1,
        "session_name": "Race",
        "session_type": "Race",
        "status": "live",
        "is_complete": False,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    return db


@pytest.fixture
async def cache_with_session(db_with_session, settings):
    """Create a CacheLayer with an active session."""
    return CacheLayer(db=db_with_session, settings=settings)


# ---------- Test cache miss calls fetch and stores result ----------


@pytest.mark.asyncio
async def test_cache_miss_calls_fetch_and_stores_result(cache_with_session, db_with_session):
    """When no cache exists, get_or_fetch should call fetch_fn and store data."""
    fetch_fn = AsyncMock(return_value=[
        {
            "session_key": 9159,
            "driver_number": 1,
            "date": "2024-03-24T15:00:00",
            "speed": 320,
            "rpm": 12000,
            "throttle": 100,
            "brake": 0,
            "drs": 1,
            "n_gear": 8,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        }
    ])

    data, is_stale = await cache_with_session.get_or_fetch(
        table="car_data",
        session_key=9159,
        params={"session_key": 9159, "driver_number": 1},
        fetch_fn=fetch_fn,
    )

    # fetch_fn should have been called
    fetch_fn.assert_called_once()
    # Data should be returned
    assert len(data) == 1
    assert data[0]["speed"] == 320
    assert is_stale is False

    # Verify data was stored in the database
    stored = await db_with_session.query("car_data", filters={"session_key": 9159})
    assert len(stored) == 1


# ---------- Test cache hit returns data without calling fetch ----------


@pytest.mark.asyncio
async def test_cache_hit_returns_data_without_calling_fetch(cache_with_session, db_with_session):
    """When cache is fresh, get_or_fetch should return cached data without calling fetch_fn."""
    # Pre-populate cache with data and metadata
    await db_with_session.insert("car_data", {
        "session_key": 9159,
        "driver_number": 1,
        "date": "2024-03-24T15:00:00",
        "speed": 300,
        "rpm": 11000,
        "throttle": 95,
        "brake": 0,
        "drs": 0,
        "n_gear": 7,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    # Insert fresh cache metadata (just now)
    await db_with_session.insert("cache_metadata", {
        "table_name": "car_data",
        "session_key": 9159,
        "last_fetched": datetime.now(timezone.utc).isoformat(),
        "ttl_seconds": 10,
        "is_complete": False,
    })

    fetch_fn = AsyncMock(return_value=[])

    data, is_stale = await cache_with_session.get_or_fetch(
        table="car_data",
        session_key=9159,
        params={"session_key": 9159, "driver_number": 1},
        fetch_fn=fetch_fn,
    )

    # fetch_fn should NOT have been called
    fetch_fn.assert_not_called()
    # Data should be returned from cache
    assert len(data) == 1
    assert data[0]["speed"] == 300
    assert is_stale is False


# ---------- Test expired cache triggers re-fetch ----------


@pytest.mark.asyncio
async def test_expired_cache_triggers_refetch(cache_with_session, db_with_session):
    """When cache TTL is expired, get_or_fetch should call fetch_fn for fresh data."""
    # Pre-populate cache with old data
    await db_with_session.insert("car_data", {
        "session_key": 9159,
        "driver_number": 1,
        "date": "2024-03-24T15:00:00",
        "speed": 280,
        "rpm": 10000,
        "throttle": 80,
        "brake": 0,
        "drs": 0,
        "n_gear": 6,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    # Insert EXPIRED cache metadata (fetched 20s ago, TTL is 10s)
    expired_time = (datetime.now(timezone.utc) - timedelta(seconds=20)).isoformat()
    await db_with_session.insert("cache_metadata", {
        "table_name": "car_data",
        "session_key": 9159,
        "last_fetched": expired_time,
        "ttl_seconds": 10,
        "is_complete": False,
    })

    # fetch_fn returns new data
    fetch_fn = AsyncMock(return_value=[
        {
            "session_key": 9159,
            "driver_number": 1,
            "date": "2024-03-24T15:00:10",
            "speed": 330,
            "rpm": 12500,
            "throttle": 100,
            "brake": 0,
            "drs": 1,
            "n_gear": 8,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        }
    ])

    data, is_stale = await cache_with_session.get_or_fetch(
        table="car_data",
        session_key=9159,
        params={"session_key": 9159, "driver_number": 1},
        fetch_fn=fetch_fn,
    )

    # fetch_fn should have been called
    fetch_fn.assert_called_once()
    # Should return the fresh data
    assert is_stale is False
    # Data should contain the new record (and possibly old one via INSERT OR REPLACE)
    assert any(d["speed"] == 330 for d in data)


# ---------- Test fetch failure returns stale data ----------


@pytest.mark.asyncio
async def test_fetch_failure_returns_stale_data(cache_with_session, db_with_session):
    """When fetch fails and stale data exists, get_or_fetch should return stale data."""
    # Pre-populate cache with stale data
    await db_with_session.insert("car_data", {
        "session_key": 9159,
        "driver_number": 1,
        "date": "2024-03-24T15:00:00",
        "speed": 290,
        "rpm": 10500,
        "throttle": 85,
        "brake": 0,
        "drs": 0,
        "n_gear": 7,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    # Insert EXPIRED cache metadata
    expired_time = (datetime.now(timezone.utc) - timedelta(seconds=20)).isoformat()
    await db_with_session.insert("cache_metadata", {
        "table_name": "car_data",
        "session_key": 9159,
        "last_fetched": expired_time,
        "ttl_seconds": 10,
        "is_complete": False,
    })

    # fetch_fn raises an error
    fetch_fn = AsyncMock(side_effect=Exception("API unavailable"))

    data, is_stale = await cache_with_session.get_or_fetch(
        table="car_data",
        session_key=9159,
        params={"session_key": 9159, "driver_number": 1},
        fetch_fn=fetch_fn,
    )

    # fetch_fn should have been called
    fetch_fn.assert_called_once()
    # Should return stale data
    assert len(data) == 1
    assert data[0]["speed"] == 290
    assert is_stale is True


# ---------- Test no cache and fetch fails returns empty (stale over errors) ----------


@pytest.mark.asyncio
async def test_no_cache_and_fetch_fails_returns_empty(cache_with_session):
    """When no cache exists and fetch fails, returns empty data with is_stale=True.

    This implements the 'stale data preferred over error responses' pattern.
    Instead of raising an exception, the system gracefully returns empty data
    so that callers can continue operating.
    """
    fetch_fn = AsyncMock(side_effect=Exception("API unavailable"))

    data, is_stale = await cache_with_session.get_or_fetch(
        table="car_data",
        session_key=9159,
        params={"session_key": 9159, "driver_number": 1},
        fetch_fn=fetch_fn,
    )

    assert data == []
    assert is_stale is True


# ---------- Test completed sessions never expire ----------


@pytest.mark.asyncio
async def test_completed_sessions_never_expire(db, settings):
    """Cache entries for completed sessions should never expire regardless of time elapsed."""
    # Create a complete session
    await db.insert("meetings", {
        "meeting_key": 2,
        "meeting_name": "Completed GP",
        "year": 2024,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    await db.insert("sessions", {
        "session_key": 9200,
        "meeting_key": 2,
        "session_name": "Race",
        "session_type": "Race",
        "status": "completed",
        "is_complete": True,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })

    cache = CacheLayer(db=db, settings=settings)

    # Pre-populate cache with old data and metadata marked as complete
    await db.insert("car_data", {
        "session_key": 9200,
        "driver_number": 44,
        "date": "2024-01-01T12:00:00",
        "speed": 310,
        "rpm": 11500,
        "throttle": 90,
        "brake": 0,
        "drs": 0,
        "n_gear": 8,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    # Cache metadata fetched a long time ago, but marked complete
    old_time = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    await db.insert("cache_metadata", {
        "table_name": "car_data",
        "session_key": 9200,
        "last_fetched": old_time,
        "ttl_seconds": -1,
        "is_complete": True,
    })

    fetch_fn = AsyncMock(return_value=[])

    data, is_stale = await cache.get_or_fetch(
        table="car_data",
        session_key=9200,
        params={"session_key": 9200, "driver_number": 44},
        fetch_fn=fetch_fn,
    )

    # fetch_fn should NOT have been called (completed = permanent cache)
    fetch_fn.assert_not_called()
    # Data should be served from cache
    assert len(data) == 1
    assert data[0]["speed"] == 310
    assert is_stale is False


# ---------- Test cache invalidation ----------


@pytest.mark.asyncio
async def test_cache_invalidation(cache_with_session, db_with_session):
    """After invalidation, the next get_or_fetch should call fetch_fn again."""
    # Pre-populate cache
    await db_with_session.insert("car_data", {
        "session_key": 9159,
        "driver_number": 1,
        "date": "2024-03-24T15:00:00",
        "speed": 300,
        "rpm": 11000,
        "throttle": 95,
        "brake": 0,
        "drs": 0,
        "n_gear": 7,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    await db_with_session.insert("cache_metadata", {
        "table_name": "car_data",
        "session_key": 9159,
        "last_fetched": datetime.now(timezone.utc).isoformat(),
        "ttl_seconds": 10,
        "is_complete": False,
    })

    # Invalidate the cache
    await cache_with_session.invalidate("car_data", 9159)

    # Verify metadata is gone
    meta = await db_with_session.query(
        "cache_metadata", filters={"table_name": "car_data", "session_key": 9159}
    )
    assert len(meta) == 0

    # Now get_or_fetch should call fetch_fn since no metadata exists
    fetch_fn = AsyncMock(return_value=[
        {
            "session_key": 9159,
            "driver_number": 1,
            "date": "2024-03-24T15:01:00",
            "speed": 315,
            "rpm": 11800,
            "throttle": 98,
            "brake": 0,
            "drs": 1,
            "n_gear": 8,
            "cached_at": datetime.now(timezone.utc).isoformat(),
        }
    ])

    data, is_stale = await cache_with_session.get_or_fetch(
        table="car_data",
        session_key=9159,
        params={"session_key": 9159, "driver_number": 1},
        fetch_fn=fetch_fn,
    )

    fetch_fn.assert_called_once()
    assert is_stale is False


# ---------- Test mark_complete makes cache permanent ----------


@pytest.mark.asyncio
async def test_mark_complete_makes_cache_permanent(cache_with_session, db_with_session):
    """mark_complete should update session and all cache metadata to permanent."""
    # Insert cache metadata for the session
    await db_with_session.insert("cache_metadata", {
        "table_name": "car_data",
        "session_key": 9159,
        "last_fetched": datetime.now(timezone.utc).isoformat(),
        "ttl_seconds": 10,
        "is_complete": False,
    })
    await db_with_session.insert("cache_metadata", {
        "table_name": "laps",
        "session_key": 9159,
        "last_fetched": datetime.now(timezone.utc).isoformat(),
        "ttl_seconds": 10,
        "is_complete": False,
    })

    # Mark complete
    await cache_with_session.mark_complete(9159)

    # Verify session is marked complete
    sessions = await db_with_session.query("sessions", filters={"session_key": 9159})
    assert sessions[0]["is_complete"] == 1  # SQLite stores True as 1

    # Verify cache metadata is permanent
    meta = await db_with_session.query("cache_metadata", filters={"session_key": 9159})
    for entry in meta:
        assert entry["is_complete"] == 1
        assert entry["ttl_seconds"] == -1
