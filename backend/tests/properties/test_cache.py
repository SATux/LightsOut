"""Property-based tests for Cache TTL Behavior.

Feature: f1-dashboard, Property 17: Cache TTL Behavior

**Validates: Requirements 11.2, 11.3, 11.4, 11.5**

Tests that:
- If current_time - cached_at < TTL -> cache serves data WITHOUT API call
- If elapsed_time > TTL AND session is NOT completed -> cache triggers fresh fetch
- If session IS completed -> cache serves data regardless of elapsed time (permanent)
"""

from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import pytest
from hypothesis import given, settings, HealthCheck
from hypothesis import strategies as st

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


async def setup_session(db: Database, session_key: int, is_complete: bool) -> None:
    """Insert a meeting and session into the database for testing."""
    # Insert meeting (using upsert-safe INSERT OR REPLACE via repository)
    await db.insert("meetings", {
        "meeting_key": session_key,
        "meeting_name": "Test GP",
        "year": 2024,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })
    await db.insert("sessions", {
        "session_key": session_key,
        "meeting_key": session_key,
        "session_name": "Race",
        "session_type": "Race",
        "status": "completed" if is_complete else "live",
        "is_complete": is_complete,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    })


async def setup_cached_data(
    db: Database,
    session_key: int,
    ttl_seconds: int,
    is_complete: bool,
    last_fetched: datetime,
) -> None:
    """Insert cached data and cache metadata into the database."""
    # Insert some data in the car_data table
    await db.insert("car_data", {
        "session_key": session_key,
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
    # Insert cache metadata
    await db.insert("cache_metadata", {
        "table_name": "car_data",
        "session_key": session_key,
        "last_fetched": last_fetched.isoformat(),
        "ttl_seconds": ttl_seconds,
        "is_complete": is_complete,
    })


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    ttl_seconds=st.integers(min_value=1, max_value=86400),
    elapsed_seconds=st.integers(min_value=0, max_value=172800),
)
async def test_cache_serves_data_within_ttl(
    ttl_seconds: int,
    elapsed_seconds: int,
    db: Database,
):
    """Property 17: Cache TTL Behavior - fresh cache served without API call.

    For any cached data entry where elapsed time < TTL, the cache SHALL serve
    stored data WITHOUT triggering an API call.

    Feature: f1-dashboard, Property 17: Cache TTL Behavior
    **Validates: Requirements 11.2, 11.3, 11.4, 11.5**
    """
    # Only test the case where elapsed < TTL (cache should be fresh)
    if elapsed_seconds >= ttl_seconds:
        return  # Skip: this case is tested by the expired test below

    session_key = 9001

    # Reinitialize database for each test case
    fresh_db = Database(db_path=":memory:")
    await fresh_db.init_db()

    try:
        await setup_session(fresh_db, session_key, is_complete=False)

        # Set last_fetched to `elapsed_seconds` ago
        now = datetime.now(timezone.utc)
        last_fetched = now - timedelta(seconds=elapsed_seconds)

        await setup_cached_data(
            fresh_db,
            session_key=session_key,
            ttl_seconds=ttl_seconds,
            is_complete=False,
            last_fetched=last_fetched,
        )

        app_settings = Settings(
            CACHE_TTL_LIVE=ttl_seconds,
            CACHE_TTL_HISTORICAL=86400,
            DB_PATH=":memory:",
        )
        cache = CacheLayer(db=fresh_db, settings=app_settings)

        fetch_fn = AsyncMock(return_value=[])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=session_key,
            params={"session_key": session_key, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Cache should serve data WITHOUT calling fetch_fn
        fetch_fn.assert_not_called()
        assert is_stale is False
        assert len(data) >= 1
    finally:
        await fresh_db.close()


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    ttl_seconds=st.integers(min_value=1, max_value=86400),
    elapsed_seconds=st.integers(min_value=0, max_value=172800),
)
async def test_cache_triggers_fetch_when_ttl_exceeded(
    ttl_seconds: int,
    elapsed_seconds: int,
    db: Database,
):
    """Property 17: Cache TTL Behavior - expired cache triggers fresh fetch.

    For any cached data entry where elapsed time > TTL AND the session is NOT
    completed, the cache SHALL trigger a fresh fetch from the API.

    Feature: f1-dashboard, Property 17: Cache TTL Behavior
    **Validates: Requirements 11.2, 11.3, 11.4, 11.5**
    """
    # Only test the case where elapsed > TTL (cache should be expired)
    if elapsed_seconds <= ttl_seconds:
        return  # Skip: this case is tested by the fresh test above

    session_key = 9002

    fresh_db = Database(db_path=":memory:")
    await fresh_db.init_db()

    try:
        await setup_session(fresh_db, session_key, is_complete=False)

        now = datetime.now(timezone.utc)
        last_fetched = now - timedelta(seconds=elapsed_seconds)

        await setup_cached_data(
            fresh_db,
            session_key=session_key,
            ttl_seconds=ttl_seconds,
            is_complete=False,
            last_fetched=last_fetched,
        )

        app_settings = Settings(
            CACHE_TTL_LIVE=ttl_seconds,
            CACHE_TTL_HISTORICAL=86400,
            DB_PATH=":memory:",
        )
        cache = CacheLayer(db=fresh_db, settings=app_settings)

        # fetch_fn returns fresh data
        fetch_fn = AsyncMock(return_value=[
            {
                "session_key": session_key,
                "driver_number": 1,
                "date": "2024-03-24T15:01:00",
                "speed": 320,
                "rpm": 12000,
                "throttle": 100,
                "brake": 0,
                "drs": 1,
                "n_gear": 8,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            }
        ])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=session_key,
            params={"session_key": session_key, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Cache should have triggered a fresh fetch
        fetch_fn.assert_called_once()
        assert is_stale is False
    finally:
        await fresh_db.close()


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    ttl_seconds=st.integers(min_value=1, max_value=86400),
    elapsed_seconds=st.integers(min_value=0, max_value=172800),
    is_complete=st.booleans(),
)
async def test_completed_sessions_never_trigger_fetch(
    ttl_seconds: int,
    elapsed_seconds: int,
    is_complete: bool,
    db: Database,
):
    """Property 17: Cache TTL Behavior - completed sessions are permanently cached.

    For any cached data entry where the session IS completed, the cache SHALL
    serve data regardless of elapsed time (permanent cache), never triggering
    a fresh fetch.

    Feature: f1-dashboard, Property 17: Cache TTL Behavior
    **Validates: Requirements 11.2, 11.3, 11.4, 11.5**
    """
    # Only test the completed session case
    if not is_complete:
        return  # Skip: non-complete sessions are tested above

    session_key = 9003

    fresh_db = Database(db_path=":memory:")
    await fresh_db.init_db()

    try:
        await setup_session(fresh_db, session_key, is_complete=True)

        now = datetime.now(timezone.utc)
        last_fetched = now - timedelta(seconds=elapsed_seconds)

        # Completed sessions use TTL of -1 (permanent)
        await setup_cached_data(
            fresh_db,
            session_key=session_key,
            ttl_seconds=-1,
            is_complete=True,
            last_fetched=last_fetched,
        )

        app_settings = Settings(
            CACHE_TTL_LIVE=ttl_seconds,
            CACHE_TTL_HISTORICAL=86400,
            DB_PATH=":memory:",
        )
        cache = CacheLayer(db=fresh_db, settings=app_settings)

        fetch_fn = AsyncMock(return_value=[])

        data, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=session_key,
            params={"session_key": session_key, "driver_number": 1},
            fetch_fn=fetch_fn,
        )

        # Completed sessions should NEVER trigger a fetch
        fetch_fn.assert_not_called()
        assert is_stale is False
        assert len(data) >= 1
    finally:
        await fresh_db.close()
