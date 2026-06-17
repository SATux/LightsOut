"""Tests for the async SQLite repository and schema initialization."""

import pytest

from app.data.repository import Database


@pytest.fixture
async def db(tmp_path):
    """Create a fresh in-memory-like temporary database for each test."""
    db_path = str(tmp_path / "test.db")
    database = Database(db_path=db_path)
    await database.init_db()
    yield database
    await database.close()


class TestSchemaInitialization:
    """Tests for database schema creation."""

    async def test_init_db_creates_all_tables(self, db: Database):
        """All expected tables should exist after init_db."""
        expected_tables = [
            "meetings",
            "sessions",
            "drivers",
            "car_data",
            "location",
            "laps",
            "intervals",
            "positions",
            "pit_stops",
            "stints",
            "weather",
            "race_control",
            "team_radio",
            "cache_metadata",
            "user_preferences",
            "panel_layout",
            "api_key",
            "pruning_history",
        ]
        rows = await db.query_raw(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        )
        table_names = [row["name"] for row in rows]
        for table in expected_tables:
            assert table in table_names, f"Table '{table}' not found in schema"

    async def test_init_db_creates_indexes(self, db: Database):
        """All expected indexes should exist after init_db."""
        expected_indexes = [
            "idx_sessions_meeting",
            "idx_sessions_status",
            "idx_drivers_session",
            "idx_car_data_session_driver",
            "idx_car_data_date",
            "idx_location_session_driver",
            "idx_location_date",
            "idx_laps_session",
            "idx_laps_driver",
            "idx_intervals_session_driver",
            "idx_positions_session_driver",
            "idx_pit_session_driver",
            "idx_stints_session_driver",
            "idx_weather_session",
            "idx_weather_date",
            "idx_race_control_session",
            "idx_race_control_category",
            "idx_team_radio_session",
            "idx_team_radio_driver",
            "idx_cache_meta_lookup",
        ]
        rows = await db.query_raw(
            "SELECT name FROM sqlite_master WHERE type='index' ORDER BY name"
        )
        index_names = [row["name"] for row in rows]
        for idx in expected_indexes:
            assert idx in index_names, f"Index '{idx}' not found in schema"

    async def test_init_db_is_idempotent(self, db: Database):
        """Calling init_db multiple times should not raise errors."""
        await db.init_db()
        await db.init_db()
        rows = await db.query_raw(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='meetings'"
        )
        assert len(rows) == 1


class TestCRUDOperations:
    """Tests for base CRUD operations."""

    async def test_insert_and_query(self, db: Database):
        """Insert a row and retrieve it."""
        row_id = await db.insert("meetings", {
            "meeting_key": 1234,
            "meeting_name": "Australian Grand Prix",
            "year": 2024,
        })
        assert row_id is not None

        results = await db.query("meetings", filters={"meeting_key": 1234})
        assert len(results) == 1
        assert results[0]["meeting_name"] == "Australian Grand Prix"
        assert results[0]["year"] == 2024

    async def test_bulk_insert(self, db: Database):
        """Bulk insert multiple rows."""
        rows = [
            {"meeting_key": 1, "meeting_name": "Bahrain GP", "year": 2024},
            {"meeting_key": 2, "meeting_name": "Saudi Arabian GP", "year": 2024},
            {"meeting_key": 3, "meeting_name": "Australian GP", "year": 2024},
        ]
        count = await db.bulk_insert("meetings", rows)
        assert count == 3

        results = await db.query("meetings", filters={"year": 2024})
        assert len(results) == 3

    async def test_bulk_insert_empty_list(self, db: Database):
        """Bulk inserting an empty list should return 0."""
        count = await db.bulk_insert("meetings", [])
        assert count == 0

    async def test_query_with_order_and_limit(self, db: Database):
        """Query with ordering and limit."""
        rows = [
            {"meeting_key": 1, "meeting_name": "Bahrain GP", "year": 2024},
            {"meeting_key": 2, "meeting_name": "Saudi Arabian GP", "year": 2024},
            {"meeting_key": 3, "meeting_name": "Australian GP", "year": 2024},
        ]
        await db.bulk_insert("meetings", rows)

        results = await db.query(
            "meetings", order_by="meeting_key DESC", limit=2
        )
        assert len(results) == 2
        assert results[0]["meeting_key"] == 3
        assert results[1]["meeting_key"] == 2

    async def test_query_with_offset(self, db: Database):
        """Query with limit and offset for pagination."""
        rows = [
            {"meeting_key": i, "meeting_name": f"GP {i}", "year": 2024}
            for i in range(1, 6)
        ]
        await db.bulk_insert("meetings", rows)

        results = await db.query(
            "meetings", order_by="meeting_key ASC", limit=2, offset=2
        )
        assert len(results) == 2
        assert results[0]["meeting_key"] == 3
        assert results[1]["meeting_key"] == 4

    async def test_delete(self, db: Database):
        """Delete rows matching filters."""
        await db.insert("meetings", {
            "meeting_key": 1, "meeting_name": "Test GP", "year": 2024,
        })
        await db.insert("meetings", {
            "meeting_key": 2, "meeting_name": "Keep GP", "year": 2023,
        })

        deleted_count = await db.delete("meetings", {"year": 2024})
        assert deleted_count == 1

        results = await db.query("meetings")
        assert len(results) == 1
        assert results[0]["meeting_key"] == 2

    async def test_delete_requires_filters(self, db: Database):
        """Delete without filters should raise ValueError."""
        with pytest.raises(ValueError, match="Filters must not be empty"):
            await db.delete("meetings", {})

    async def test_count(self, db: Database):
        """Count rows with and without filters."""
        rows = [
            {"meeting_key": 1, "meeting_name": "GP 1", "year": 2024},
            {"meeting_key": 2, "meeting_name": "GP 2", "year": 2024},
            {"meeting_key": 3, "meeting_name": "GP 3", "year": 2023},
        ]
        await db.bulk_insert("meetings", rows)

        total = await db.count("meetings")
        assert total == 3

        filtered = await db.count("meetings", filters={"year": 2024})
        assert filtered == 2

    async def test_insert_or_replace_on_conflict(self, db: Database):
        """INSERT OR REPLACE should update on primary key conflict."""
        await db.insert("meetings", {
            "meeting_key": 1, "meeting_name": "Original GP", "year": 2024,
        })
        await db.insert("meetings", {
            "meeting_key": 1, "meeting_name": "Updated GP", "year": 2024,
        })

        results = await db.query("meetings", filters={"meeting_key": 1})
        assert len(results) == 1
        assert results[0]["meeting_name"] == "Updated GP"

    async def test_query_raw(self, db: Database):
        """Execute a raw SQL query."""
        await db.insert("meetings", {
            "meeting_key": 1, "meeting_name": "Test GP", "year": 2024,
        })

        results = await db.query_raw(
            "SELECT meeting_name FROM meetings WHERE year = ?", (2024,)
        )
        assert len(results) == 1
        assert results[0]["meeting_name"] == "Test GP"

    async def test_unique_constraint_on_drivers(self, db: Database):
        """UNIQUE constraint on drivers(session_key, driver_number) works."""
        # First insert a meeting and session so FK constraints pass
        await db.insert("meetings", {
            "meeting_key": 100, "meeting_name": "Test GP", "year": 2024,
        })
        await db.insert("sessions", {
            "session_key": 200,
            "meeting_key": 100,
            "session_name": "Race",
            "session_type": "Race",
        })

        await db.insert("drivers", {
            "session_key": 200,
            "driver_number": 1,
            "full_name": "Max Verstappen",
        })
        # Insert same driver again (should replace due to INSERT OR REPLACE)
        await db.insert("drivers", {
            "session_key": 200,
            "driver_number": 1,
            "full_name": "Max Verstappen Updated",
        })

        results = await db.query("drivers", filters={"session_key": 200})
        assert len(results) == 1
        assert results[0]["full_name"] == "Max Verstappen Updated"
