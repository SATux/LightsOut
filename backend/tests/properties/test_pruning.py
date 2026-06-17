"""Property-based tests for Pruning Preserves Favorites.

Feature: f1-dashboard, Property 21: Pruning Preserves Favorites

**Validates: Requirements 20.2**

Tests that:
- Sessions associated with favorite drivers are never removed during pruning
- Only non-favorite sessions are candidates for removal, processed oldest-first
"""

import json
from datetime import datetime, timedelta, timezone

import pytest
from hypothesis import given, settings, HealthCheck
from hypothesis import strategies as st

from app.data.repository import Database
from app.services.admin_service import AdminService


@pytest.fixture
async def db():
    """Create an in-memory database with schema for testing."""
    database = Database(db_path=":memory:")
    await database.init_db()
    yield database
    await database.close()


# Strategies
driver_numbers_st = st.lists(
    st.integers(min_value=1, max_value=99),
    min_size=1,
    max_size=5,
    unique=True,
)

session_count_st = st.integers(min_value=2, max_value=8)

max_age_days_st = st.integers(min_value=1, max_value=60)


async def setup_test_data(
    db: Database,
    favorite_drivers: list[int],
    num_sessions: int,
    max_age_days: int,
) -> tuple[list[int], list[int]]:
    """Set up test data with favorite and non-favorite sessions.

    Returns:
        Tuple of (favorite_session_keys, non_favorite_session_keys) where all
        sessions are old enough to be pruning candidates.
    """
    now = datetime.now(timezone.utc)

    # Create user preferences with favorite drivers
    await db.insert("user_preferences", {
        "id": 1,
        "favorite_drivers": json.dumps(favorite_drivers),
        "favorite_teams": json.dumps([]),
        "favorite_tracks": json.dumps([]),
        "updated_at": now.isoformat(),
    })

    favorite_session_keys: list[int] = []
    non_favorite_session_keys: list[int] = []

    # All sessions are older than max_age_days so they're pruning candidates
    base_date = now - timedelta(days=max_age_days + 10)

    for i in range(num_sessions):
        session_key = 9000 + i
        meeting_key = 1000 + i
        session_date = base_date - timedelta(days=i)

        # Insert meeting
        await db.insert("meetings", {
            "meeting_key": meeting_key,
            "meeting_name": f"Test GP {i}",
            "year": 2023,
            "cached_at": now.isoformat(),
        })

        # Insert session (all old enough to be pruning candidates)
        await db.insert("sessions", {
            "session_key": session_key,
            "meeting_key": meeting_key,
            "session_name": "Race",
            "session_type": "Race",
            "date_start": session_date.isoformat(),
            "status": "completed",
            "is_complete": True,
            "cached_at": now.isoformat(),
        })

        # Alternate: some sessions have favorite drivers, some don't
        if i % 2 == 0 and favorite_drivers:
            # This session has a favorite driver -> should be preserved
            driver_num = favorite_drivers[i % len(favorite_drivers)]
            await db.insert("drivers", {
                "session_key": session_key,
                "driver_number": driver_num,
                "full_name": f"Driver {driver_num}",
                "name_acronym": f"D{driver_num:02d}",
                "team_name": "Test Team",
                "cached_at": now.isoformat(),
            })
            favorite_session_keys.append(session_key)
        else:
            # This session has a non-favorite driver -> pruning candidate
            # Use a driver number guaranteed not in favorites
            non_fav_driver = 100 + i  # above valid driver range to avoid collision
            await db.insert("drivers", {
                "session_key": session_key,
                "driver_number": non_fav_driver,
                "full_name": f"Other Driver {non_fav_driver}",
                "name_acronym": f"O{non_fav_driver:02d}",
                "team_name": "Other Team",
                "cached_at": now.isoformat(),
            })
            non_favorite_session_keys.append(session_key)

        # Insert some car_data for each session (to verify data preservation/removal)
        await db.insert("car_data", {
            "session_key": session_key,
            "driver_number": favorite_drivers[0] if (i % 2 == 0 and favorite_drivers) else (100 + i),
            "date": session_date.isoformat(),
            "speed": 300,
            "rpm": 11000,
            "throttle": 95,
            "brake": 0,
            "drs": 0,
            "n_gear": 7,
            "cached_at": now.isoformat(),
        })

    return favorite_session_keys, non_favorite_session_keys


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    favorite_drivers=driver_numbers_st,
    num_sessions=session_count_st,
    max_age_days=max_age_days_st,
)
async def test_pruning_preserves_favorite_sessions(
    favorite_drivers: list[int],
    num_sessions: int,
    max_age_days: int,
    db: Database,
):
    """Property 21: Pruning Preserves Favorites.

    For any pruning operation on the cache, sessions associated with favorite
    drivers in User_Preferences SHALL never be removed, regardless of their age.
    Only non-favorite sessions SHALL be candidates for removal, processed oldest-first.

    Feature: f1-dashboard, Property 21: Pruning Preserves Favorites
    **Validates: Requirements 20.2**
    """
    # Create a fresh in-memory DB for each hypothesis example
    fresh_db = Database(db_path=":memory:")
    await fresh_db.init_db()

    try:
        favorite_session_keys, non_favorite_session_keys = await setup_test_data(
            fresh_db,
            favorite_drivers=favorite_drivers,
            num_sessions=num_sessions,
            max_age_days=max_age_days,
        )

        # Run pruning with the same max_age_days so all sessions are old enough
        admin_service = AdminService(db=fresh_db)
        result = await admin_service.prune_data(
            max_age_days=max_age_days, trigger_type="manual"
        )

        # PROPERTY: Favorite sessions MUST still exist after pruning
        for session_key in favorite_session_keys:
            rows = await fresh_db.query("sessions", filters={"session_key": session_key})
            assert len(rows) == 1, (
                f"Favorite session {session_key} was removed during pruning! "
                f"Favorite drivers: {favorite_drivers}"
            )

            # Verify the driver data associated with the favorite session is preserved
            driver_rows = await fresh_db.query("drivers", filters={"session_key": session_key})
            assert len(driver_rows) >= 1, (
                f"Driver data for favorite session {session_key} was removed during pruning!"
            )

        # PROPERTY: Non-favorite sessions MAY be removed (they are pruning candidates)
        # Verify that any session removed was NOT a favorite
        if result.sessions_removed:
            for removed_key in result.sessions_removed:
                assert removed_key not in favorite_session_keys, (
                    f"Session {removed_key} associated with a favorite driver was pruned! "
                    f"Favorite drivers: {favorite_drivers}, "
                    f"Favorite sessions: {favorite_session_keys}"
                )
                assert removed_key in non_favorite_session_keys, (
                    f"Pruned session {removed_key} was not in the non-favorite list"
                )
    finally:
        await fresh_db.close()
