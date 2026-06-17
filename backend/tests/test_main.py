"""Tests for the FastAPI application factory and health endpoint."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import create_app


@pytest.fixture
def app():
    """Create a fresh app instance for testing."""
    return create_app()


@pytest.fixture
async def client(app):
    """Create an async test client."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_health_endpoint_returns_healthy(client):
    """Test that GET /api/health returns 200 with status healthy."""
    response = await client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data == {"status": "healthy"}


@pytest.mark.asyncio
async def test_health_endpoint_content_type(client):
    """Test that the health endpoint returns JSON content type."""
    response = await client.get("/api/health")
    assert "application/json" in response.headers["content-type"]


@pytest.mark.asyncio
async def test_app_has_docs_url(app):
    """Test that the app is configured with Swagger docs at /docs."""
    assert app.docs_url == "/docs"


@pytest.mark.asyncio
async def test_app_has_cors_middleware(app):
    """Test that CORS middleware is registered on the app."""
    middleware_classes = [m.cls.__name__ for m in app.user_middleware]
    assert "CORSMiddleware" in middleware_classes


@pytest.mark.asyncio
async def test_cors_allows_all_origins(client):
    """Test that CORS headers allow any origin."""
    response = await client.options(
        "/api/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    # When allow_credentials=True, FastAPI echoes the requesting origin
    allow_origin = response.headers.get("access-control-allow-origin")
    assert allow_origin in ("*", "http://localhost:3000")


@pytest.mark.asyncio
async def test_app_metadata(app):
    """Test that the app has correct title and version."""
    assert app.title == "F1 Dashboard API"
    assert app.version == "0.1.0"
