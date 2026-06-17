"""Tests for admin service and router endpoints."""

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.data.repository import Database
from app.main import create_app
from app.services.admin_service import AdminService


@pytest_asyncio.fixture
async def db(tmp_path):
    """Create a test database instance."""
    db_path = str(tmp_path / "test_admin.db")
    database = Database(db_path=db_path)
    await database.init_db()
    yield database
    await database.close()


@pytest_asyncio.fixture
async def admin_service(db):
    """Create an AdminService instance with the test database."""
    return AdminService(db)


@pytest_asyncio.fixture
async def client(tmp_path, monkeypatch):
    """Create a test client with an isolated test database."""
    db_path = str(tmp_path / "test_client.db")
    monkeypatch.setenv("DB_PATH", db_path)

    # Reset the module-level singleton
    import app.data.repository as repo_module

    repo_module._db = None

    app = create_app()

    # Initialize the database
    from app.data.repository import init_db

    await init_db(db_path=db_path)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    # Cleanup
    from app.data.repository import close_db

    await close_db()
    repo_module._db = None


# --- Admin Service Unit Tests ---


class TestAdminServiceHealth:
    """Tests for AdminService.get_health()."""

    @pytest.mark.asyncio
    async def test_get_health_returns_healthy(self, admin_service):
        """Health check should return healthy status when DB is available."""
        health = await admin_service.get_health()
        assert health.status == "healthy"
        assert health.db_available is True
        assert health.uptime is not None
        assert health.uptime > 0

    @pytest.mark.asyncio
    async def test_get_health_api_key_not_configured(self, admin_service):
        """Health check should report API key as not configured by default."""
        health = await admin_service.get_health()
        assert health.api_key_configured is False


class TestAdminServiceCacheStats:
    """Tests for AdminService.get_cache_stats()."""

    @pytest.mark.asyncio
    async def test_get_cache_stats_empty(self, admin_service):
        """Cache stats should be zero when no data is cached."""
        stats = await admin_service.get_cache_stats()
        assert stats.total_sessions == 0
        assert stats.oldest_entry is None
        assert stats.newest_entry is None

    @pytest.mark.asyncio
    async def test_get_cache_stats_with_data(self, db, admin_service):
        """Cache stats should reflect cached entries."""
        await db.insert(
            "cache_metadata",
            {
                "table_name": "car_data",
                "session_key": 9001,
                "last_fetched": "2024-01-01T00:00:00",
                "ttl_seconds": 10,
                "is_complete": False,
            },
        )
        stats = await admin_service.get_cache_stats()
        assert stats.total_sessions == 1


class TestAdminServiceCachedSessions:
    """Tests for AdminService.get_cached_sessions()."""

    @pytest.mark.asyncio
    async def test_get_cached_sessions_empty(self, admin_service):
        """Should return empty list when no sessions are cached."""
        sessions = await admin_service.get_cached_sessions()
        assert sessions == []

    @pytest.mark.asyncio
    async def test_get_cached_sessions_returns_entries(self, db, admin_service):
        """Should return cache metadata entries."""
        await db.insert(
            "cache_metadata",
            {
                "table_name": "laps",
                "session_key": 1234,
                "last_fetched": "2024-06-01T12:00:00",
                "ttl_seconds": 86400,
                "is_complete": True,
            },
        )
        sessions = await admin_service.get_cached_sessions()
        assert len(sessions) == 1
        assert sessions[0]["session_key"] == 1234
        assert sessions[0]["table_name"] == "laps"


class TestAdminServiceInvalidateCache:
    """Tests for AdminService.invalidate_cache()."""

    @pytest.mark.asyncio
    async def test_invalidate_existing_cache(self, db, admin_service):
        """Should successfully invalidate an existing cache entry."""
        await db.insert(
            "cache_metadata",
            {
                "table_name": "car_data",
                "session_key": 5000,
                "last_fetched": "2024-01-01T00:00:00",
                "ttl_seconds": 10,
                "is_complete": False,
            },
        )
        result = await admin_service.invalidate_cache("car_data", 5000)
        assert result is True

        # Verify it's gone
        sessions = await admin_service.get_cached_sessions()
        assert len(sessions) == 0

    @pytest.mark.asyncio
    async def test_invalidate_nonexistent_cache(self, admin_service):
        """Should return False when cache entry doesn't exist."""
        result = await admin_service.invalidate_cache("car_data", 9999)
        assert result is False


class TestAdminServicePruning:
    """Tests for AdminService.prune_data()."""

    @pytest.mark.asyncio
    async def test_prune_data_empty_db(self, admin_service):
        """Pruning on empty DB should succeed with no sessions removed."""
        event = await admin_service.prune_data(max_age_days=7)
        assert event.trigger_type == "manual"
        assert event.sessions_removed is None or event.sessions_removed == []

    @pytest.mark.asyncio
    async def test_prune_data_removes_old_sessions(self, db, admin_service):
        """Pruning should remove sessions older than max_age_days."""
        # Insert an old meeting and session
        await db.insert(
            "meetings",
            {
                "meeting_key": 100,
                "meeting_name": "Old GP",
                "year": 2020,
            },
        )
        await db.insert(
            "sessions",
            {
                "session_key": 200,
                "meeting_key": 100,
                "session_name": "Race",
                "session_type": "Race",
                "date_start": "2020-01-01T00:00:00",
            },
        )
        # Insert some data for that session
        await db.insert(
            "laps",
            {
                "session_key": 200,
                "driver_number": 1,
                "lap_number": 1,
                "lap_duration": 90.5,
            },
        )

        event = await admin_service.prune_data(max_age_days=7)
        assert event.trigger_type == "manual"
        assert 200 in (event.sessions_removed or [])

    @pytest.mark.asyncio
    async def test_pruning_history(self, admin_service):
        """Pruning history should contain past pruning events."""
        await admin_service.prune_data(max_age_days=30)
        history = await admin_service.get_pruning_history()
        assert len(history) >= 1
        assert history[0].trigger_type == "manual"


class TestAdminServiceApiKey:
    """Tests for AdminService API key CRUD."""

    @pytest.mark.asyncio
    async def test_get_api_key_info_unconfigured(self, admin_service):
        """Should report default tier when no key is configured."""
        info = await admin_service.get_api_key_info()
        assert info.tier == "free"
        assert info.configured_at is None

    @pytest.mark.asyncio
    async def test_set_api_key(self, admin_service):
        """Setting an API key should store it and return info."""
        info = await admin_service.set_api_key("test-key-123")
        assert info.tier == "free"
        assert info.configured_at is not None

    @pytest.mark.asyncio
    async def test_set_and_get_api_key(self, admin_service):
        """After setting a key, get_api_key_info should reflect it."""
        await admin_service.set_api_key("my-key-456")
        info = await admin_service.get_api_key_info()
        assert info.configured_at is not None

    @pytest.mark.asyncio
    async def test_delete_api_key(self, admin_service):
        """Deleting API key should remove it from the database."""
        await admin_service.set_api_key("key-to-delete")
        result = await admin_service.delete_api_key()
        assert result is True

        # Verify it's gone
        info = await admin_service.get_api_key_info()
        assert info.configured_at is None


class TestAdminServiceLogs:
    """Tests for AdminService.get_recent_logs()."""

    @pytest.mark.asyncio
    async def test_get_recent_logs_returns_empty(self, admin_service):
        """Placeholder implementation should return empty list."""
        logs = await admin_service.get_recent_logs()
        assert logs == []


class TestAdminServiceExport:
    """Tests for AdminService.get_export_data()."""

    @pytest.mark.asyncio
    async def test_export_data_structure(self, admin_service):
        """Export should contain health, cache_stats, and cached_sessions."""
        data = await admin_service.get_export_data()
        assert "exported_at" in data
        assert "health" in data
        assert "cache_stats" in data
        assert "cached_sessions" in data


# --- Router Integration Tests ---


class TestAdminRouter:
    """Integration tests for admin API endpoints."""

    @pytest.mark.asyncio
    async def test_health_endpoint(self, client):
        """GET /api/admin/health should return health info."""
        response = await client.get("/api/admin/health")
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert data["db_available"] is True

    @pytest.mark.asyncio
    async def test_cache_stats_endpoint(self, client):
        """GET /api/admin/cache/stats should return cache statistics."""
        response = await client.get("/api/admin/cache/stats")
        assert response.status_code == 200
        data = response.json()
        assert "total_sessions" in data
        assert "total_size_bytes" in data

    @pytest.mark.asyncio
    async def test_cache_sessions_endpoint(self, client):
        """GET /api/admin/cache/sessions should return cached sessions list."""
        response = await client.get("/api/admin/cache/sessions")
        assert response.status_code == 200
        assert isinstance(response.json(), list)

    @pytest.mark.asyncio
    async def test_invalidate_cache_not_found(self, client):
        """POST /api/admin/cache/invalidate should return 404 for nonexistent entry."""
        response = await client.post(
            "/api/admin/cache/invalidate",
            json={"table": "car_data", "session_key": 9999},
        )
        assert response.status_code == 404

    @pytest.mark.asyncio
    async def test_prune_endpoint(self, client):
        """POST /api/admin/prune should trigger pruning."""
        response = await client.post("/api/admin/prune", json={"max_age_days": 30})
        assert response.status_code == 200
        data = response.json()
        assert data["trigger_type"] == "manual"

    @pytest.mark.asyncio
    async def test_pruning_history_endpoint(self, client):
        """GET /api/admin/prune/history should return list."""
        response = await client.get("/api/admin/prune/history")
        assert response.status_code == 200
        assert isinstance(response.json(), list)

    @pytest.mark.asyncio
    async def test_logs_endpoint(self, client):
        """GET /api/admin/logs should return empty list."""
        response = await client.get("/api/admin/logs")
        assert response.status_code == 200
        assert response.json() == []

    @pytest.mark.asyncio
    async def test_export_endpoint(self, client):
        """GET /api/admin/export should return export data."""
        response = await client.get("/api/admin/export")
        assert response.status_code == 200
        data = response.json()
        assert "exported_at" in data
        assert "health" in data

    @pytest.mark.asyncio
    async def test_api_key_crud(self, client):
        """Full CRUD lifecycle for API key endpoints."""
        # GET - should be unconfigured
        response = await client.get("/api/admin/api-key")
        assert response.status_code == 200
        assert response.json()["configured_at"] is None

        # PUT - set key
        response = await client.put("/api/admin/api-key", json={"key": "test-key"})
        assert response.status_code == 200
        assert response.json()["configured_at"] is not None

        # GET - should now be configured
        response = await client.get("/api/admin/api-key")
        assert response.status_code == 200
        assert response.json()["configured_at"] is not None

        # DELETE - remove key
        response = await client.delete("/api/admin/api-key")
        assert response.status_code == 200
        assert response.json()["status"] == "deleted"

    @pytest.mark.asyncio
    async def test_set_api_key_empty(self, client):
        """PUT /api/admin/api-key with empty key should return 400."""
        response = await client.put("/api/admin/api-key", json={"key": ""})
        assert response.status_code == 400
