"""Property-based tests for Live Updates Delta Query.

Feature: f1-dashboard, Property 18: Live Updates Delta Query

**Validates: Requirements 15.2**

Tests that:
- Response contains exactly records with timestamps > T
- Response contains no records with timestamps <= T
- All records in the DB with date > T ARE in the result (completeness)
"""

from datetime import datetime, timedelta, timezone
from typing import List
from unittest.mock import AsyncMock

import pytest
from hypothesis import given, settings, HealthCheck, assume
from hypothesis import strategies as st

from app.data.repository import Database
from app.services.live_polling_service import LivePollingService


# Strategy for generating ISO format timestamps within a bounded range
BASE_DATE = datetime(2024, 3, 24, 14, 0, 0, tzinfo=timezone.utc)


@st.composite
def iso_timestamps(draw, min_offset_seconds=0, max_offset_seconds=7200):
    """Generate ISO-format timestamp strings within a range."""
    offset = draw(st.integers(min_value=min_offset_seconds, max_value=max_offset_seconds))
    dt = BASE_DATE + timedelta(seconds=offset)
    return dt.isoformat()


@st.composite
def weather_records(draw, session_key: int, num_records: int):
    """Generate a list of weather records with various timestamps."""
    records = []
    # Use unique timestamps to avoid INSERT OR REPLACE collisions
    offsets = draw(
        st.lists(
            st.integers(min_value=0, max_value=7200),
            min_size=num_records,
            max_size=num_records,
            unique=True,
        )
    )
    for offset in offsets:
        dt = BASE_DATE + timedelta(seconds=offset)
        record = {
            "session_key": session_key,
            "date": dt.isoformat(),
            "air_temperature": draw(st.floats(min_value=10.0, max_value=45.0)),
            "track_temperature": draw(st.floats(min_value=15.0, max_value=65.0)),
            "humidity": draw(st.floats(min_value=0.0, max_value=100.0)),
            "wind_speed": draw(st.floats(min_value=0.0, max_value=50.0)),
            "wind_direction": draw(st.integers(min_value=0, max_value=359)),
            "pressure": draw(st.floats(min_value=900.0, max_value=1100.0)),
            "rainfall": draw(st.booleans()),
            "cached_at": datetime.now(timezone.utc).isoformat(),
        }
        records.append(record)
    return records


@pytest.fixture
async def db():
    """Create an in-memory database with schema for testing."""
    database = Database(db_path=":memory:")
    await database.init_db()
    yield database
    await database.close()


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    num_records=st.integers(min_value=1, max_value=20),
    query_offset_seconds=st.integers(min_value=0, max_value=7200),
    data=st.data(),
)
async def test_delta_query_returns_only_records_after_threshold(
    num_records: int,
    query_offset_seconds: int,
    data,
    db: Database,
):
    """Property 18: Live Updates Delta Query - records with timestamps > T only.

    For any timestamp T and any dataset with records having various timestamps,
    the _query_since method SHALL return exactly those records with timestamps
    strictly greater than T, and SHALL contain no records with timestamps less
    than or equal to T.

    Feature: f1-dashboard, Property 18: Live Updates Delta Query
    **Validates: Requirements 15.2**
    """
    session_key = 9100

    # Create a fresh in-memory database for each test case
    fresh_db = Database(db_path=":memory:")
    await fresh_db.init_db()

    try:
        # Generate records with various timestamps
        records = data.draw(weather_records(session_key=session_key, num_records=num_records))

        # Insert records into the database
        await fresh_db.bulk_insert("weather", records)

        # Define the query threshold T
        threshold_dt = BASE_DATE + timedelta(seconds=query_offset_seconds)
        threshold_str = threshold_dt.isoformat()

        # Create a LivePollingService with the test database
        client_mock = AsyncMock()
        cache_mock = AsyncMock()
        service = LivePollingService(
            db=fresh_db, client=client_mock, cache=cache_mock
        )

        # Execute the delta query
        result = await service._query_since("weather", threshold_str)

        # Verify Property 1: All returned records have date > T
        for record in result:
            assert record["date"] > threshold_str, (
                f"Record date {record['date']} is not > threshold {threshold_str}"
            )

        # Verify Property 2: No records with date <= T are in the result
        result_dates = {record["date"] for record in result}
        for record in records:
            if record["date"] <= threshold_str:
                assert record["date"] not in result_dates, (
                    f"Record with date {record['date']} <= T={threshold_str} found in result"
                )

        # Verify Property 3: All records in DB with date > T ARE in the result (completeness)
        expected_dates = {r["date"] for r in records if r["date"] > threshold_str}
        actual_dates = {r["date"] for r in result}
        assert expected_dates == actual_dates, (
            f"Missing records: {expected_dates - actual_dates}, "
            f"Extra records: {actual_dates - expected_dates}"
        )
    finally:
        await fresh_db.close()


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    num_records=st.integers(min_value=1, max_value=20),
    data=st.data(),
)
async def test_delta_query_empty_result_when_threshold_after_all_records(
    num_records: int,
    data,
    db: Database,
):
    """Property 18: Live Updates Delta Query - empty result for threshold after all data.

    When T is greater than or equal to all record timestamps, the response
    SHALL be an empty list.

    Feature: f1-dashboard, Property 18: Live Updates Delta Query
    **Validates: Requirements 15.2**
    """
    session_key = 9101

    fresh_db = Database(db_path=":memory:")
    await fresh_db.init_db()

    try:
        # Generate records with timestamps in [BASE_DATE, BASE_DATE + 3600s]
        records = data.draw(weather_records(session_key=session_key, num_records=num_records))

        await fresh_db.bulk_insert("weather", records)

        # Set threshold AFTER all possible records (max offset is 7200s, so 7201s is beyond)
        threshold_dt = BASE_DATE + timedelta(seconds=7201)
        threshold_str = threshold_dt.isoformat()

        client_mock = AsyncMock()
        cache_mock = AsyncMock()
        service = LivePollingService(
            db=fresh_db, client=client_mock, cache=cache_mock
        )

        result = await service._query_since("weather", threshold_str)

        # All records should be before threshold, so result must be empty
        assert result == [], (
            f"Expected empty result but got {len(result)} records "
            f"when threshold is after all data"
        )
    finally:
        await fresh_db.close()


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    num_records=st.integers(min_value=1, max_value=20),
    data=st.data(),
)
async def test_delta_query_all_records_when_threshold_before_all(
    num_records: int,
    data,
    db: Database,
):
    """Property 18: Live Updates Delta Query - all records when T before all data.

    When T is strictly before all record timestamps, the response SHALL
    contain all records from the database.

    Feature: f1-dashboard, Property 18: Live Updates Delta Query
    **Validates: Requirements 15.2**
    """
    session_key = 9102

    fresh_db = Database(db_path=":memory:")
    await fresh_db.init_db()

    try:
        # Generate records - their timestamps start at BASE_DATE + offset
        # where offset is in [0, 7200]. We use a threshold BEFORE BASE_DATE.
        # But to ensure all records are > threshold, only generate records with offset > 0
        offsets = data.draw(
            st.lists(
                st.integers(min_value=1, max_value=7200),
                min_size=num_records,
                max_size=num_records,
                unique=True,
            )
        )
        records = []
        for offset in offsets:
            dt = BASE_DATE + timedelta(seconds=offset)
            records.append({
                "session_key": session_key,
                "date": dt.isoformat(),
                "air_temperature": 25.0,
                "track_temperature": 35.0,
                "humidity": 50.0,
                "wind_speed": 10.0,
                "wind_direction": 180,
                "pressure": 1013.0,
                "rainfall": False,
                "cached_at": datetime.now(timezone.utc).isoformat(),
            })

        await fresh_db.bulk_insert("weather", records)

        # Set threshold BEFORE all records (1 second before BASE_DATE)
        threshold_dt = BASE_DATE - timedelta(seconds=1)
        threshold_str = threshold_dt.isoformat()

        client_mock = AsyncMock()
        cache_mock = AsyncMock()
        service = LivePollingService(
            db=fresh_db, client=client_mock, cache=cache_mock
        )

        result = await service._query_since("weather", threshold_str)

        # All records should be after threshold
        assert len(result) == num_records, (
            f"Expected {num_records} records but got {len(result)} "
            f"when threshold is before all data"
        )

        # Verify all dates are present
        expected_dates = {r["date"] for r in records}
        actual_dates = {r["date"] for r in result}
        assert expected_dates == actual_dates
    finally:
        await fresh_db.close()
