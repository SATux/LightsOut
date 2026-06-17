"""Tests for custom exception classes and FastAPI exception handlers."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.utils.errors import (
    AppError,
    CacheError,
    DatabaseError,
    NotFoundError,
    OpenF1Error,
    RateLimitError,
    ValidationError,
    register_exception_handlers,
)


class TestExceptionClasses:
    """Tests for custom exception class attributes."""

    def test_app_error_defaults(self):
        """AppError should have sensible defaults."""
        err = AppError()
        assert err.status_code == 500
        assert err.error_code == "INTERNAL_ERROR"
        assert err.message == "An unexpected error occurred."
        assert err.details == {}

    def test_app_error_custom_values(self):
        """AppError should accept custom values."""
        err = AppError(
            message="Custom message",
            error_code="CUSTOM_CODE",
            status_code=418,
            details={"key": "value"},
        )
        assert err.status_code == 418
        assert err.error_code == "CUSTOM_CODE"
        assert err.message == "Custom message"
        assert err.details == {"key": "value"}

    def test_openf1_error_defaults(self):
        """OpenF1Error should map to 502."""
        err = OpenF1Error()
        assert err.status_code == 502
        assert err.error_code == "UPSTREAM_UNAVAILABLE"

    def test_cache_error_defaults(self):
        """CacheError should map to 503."""
        err = CacheError()
        assert err.status_code == 503
        assert err.error_code == "CACHE_ERROR"

    def test_validation_error_defaults(self):
        """ValidationError should map to 400."""
        err = ValidationError()
        assert err.status_code == 400
        assert err.error_code == "VALIDATION_ERROR"

    def test_not_found_error_defaults(self):
        """NotFoundError should map to 404."""
        err = NotFoundError()
        assert err.status_code == 404
        assert err.error_code == "NOT_FOUND"

    def test_rate_limit_error_defaults(self):
        """RateLimitError should map to 429."""
        err = RateLimitError()
        assert err.status_code == 429
        assert err.error_code == "RATE_LIMIT_EXCEEDED"

    def test_database_error_defaults(self):
        """DatabaseError should map to 503."""
        err = DatabaseError()
        assert err.status_code == 503
        assert err.error_code == "DATABASE_UNAVAILABLE"

    def test_custom_message_override(self):
        """Custom messages should override class defaults."""
        err = OpenF1Error(message="Timeout after 30s")
        assert err.message == "Timeout after 30s"
        assert err.status_code == 502  # Status unchanged

    def test_exception_is_exception(self):
        """All errors should be proper exceptions."""
        err = OpenF1Error("test")
        assert isinstance(err, Exception)
        assert isinstance(err, AppError)


class TestExceptionHandlers:
    """Tests for FastAPI exception handler integration."""

    @pytest.fixture
    def app(self):
        """Create a test FastAPI app with exception handlers registered."""
        app = FastAPI()
        register_exception_handlers(app)

        @app.get("/validation-error")
        async def raise_validation_error():
            raise ValidationError(message="Invalid session_key format")

        @app.get("/not-found")
        async def raise_not_found():
            raise NotFoundError(message="Session not found")

        @app.get("/openf1-error")
        async def raise_openf1_error():
            raise OpenF1Error(message="OpenF1 API is temporarily unavailable. Showing cached data.")

        @app.get("/rate-limit")
        async def raise_rate_limit():
            raise RateLimitError()

        @app.get("/database-error")
        async def raise_db_error():
            raise DatabaseError(message="SQLite database is corrupted")

        @app.get("/unhandled")
        async def raise_unhandled():
            raise RuntimeError("Something unexpected")

        return app

    @pytest.fixture
    def client(self, app):
        """Create a test client with raise_server_exceptions=False to test error handlers."""
        return TestClient(app, raise_server_exceptions=False)

    def test_validation_error_returns_400(self, client):
        """Validation errors should return HTTP 400."""
        response = client.get("/validation-error")
        assert response.status_code == 400

    def test_validation_error_envelope_structure(self, client):
        """Validation errors should return the standard envelope."""
        response = client.get("/validation-error")
        body = response.json()
        assert body["data"] == []
        assert "metadata" in body
        assert body["metadata"]["is_stale"] is True
        assert body["metadata"]["is_live"] is False
        assert "last_updated" in body["metadata"]
        assert body["error"]["code"] == "VALIDATION_ERROR"
        assert body["error"]["message"] == "Invalid session_key format"

    def test_not_found_returns_404(self, client):
        """Not found errors should return HTTP 404."""
        response = client.get("/not-found")
        assert response.status_code == 404
        body = response.json()
        assert body["error"]["code"] == "NOT_FOUND"

    def test_openf1_error_returns_502(self, client):
        """OpenF1 errors should return HTTP 502."""
        response = client.get("/openf1-error")
        assert response.status_code == 502
        body = response.json()
        assert body["error"]["code"] == "UPSTREAM_UNAVAILABLE"

    def test_rate_limit_returns_429(self, client):
        """Rate limit errors should return HTTP 429."""
        response = client.get("/rate-limit")
        assert response.status_code == 429
        body = response.json()
        assert body["error"]["code"] == "RATE_LIMIT_EXCEEDED"

    def test_database_error_returns_503(self, client):
        """Database errors should return HTTP 503."""
        response = client.get("/database-error")
        assert response.status_code == 503
        body = response.json()
        assert body["error"]["code"] == "DATABASE_UNAVAILABLE"

    def test_unhandled_error_returns_500(self, client):
        """Unhandled exceptions should return HTTP 500 with generic message."""
        response = client.get("/unhandled")
        assert response.status_code == 500
        body = response.json()
        assert body["error"]["code"] == "INTERNAL_ERROR"
        assert body["error"]["message"] == "An unexpected error occurred."

    def test_error_envelope_always_has_data_array(self, client):
        """Every error response must have data as empty array."""
        for path in ["/validation-error", "/not-found", "/openf1-error", "/rate-limit", "/database-error", "/unhandled"]:
            response = client.get(path)
            body = response.json()
            assert body["data"] == [], f"Failed for {path}"

    def test_error_envelope_always_has_metadata(self, client):
        """Every error response must have metadata with required fields."""
        for path in ["/validation-error", "/not-found", "/openf1-error"]:
            response = client.get(path)
            body = response.json()
            assert "last_updated" in body["metadata"]
            assert "is_stale" in body["metadata"]
            assert "is_live" in body["metadata"]
