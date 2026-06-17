"""FastAPI application factory and main entry point for the F1 Dashboard backend."""

from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.data.repository import close_db, init_db
from app.routers import live, telemetry, timing
from app.utils.errors import register_exception_handlers
from app.utils.logging import configure_logging, get_logger

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Manage application startup and shutdown lifecycle events.

    Startup:
        - Configure structured logging
        - Initialize the SQLite database (create tables/indexes)

    Shutdown:
        - Close database connections
    """
    # Startup
    configure_logging()
    logger.info("app_startup", message="Initializing F1 Dashboard backend")
    await init_db()
    logger.info("app_startup_complete", message="Database initialized successfully")

    yield

    # Shutdown
    logger.info("app_shutdown", message="Shutting down F1 Dashboard backend")
    await close_db()
    logger.info("app_shutdown_complete", message="Database connections closed")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance.

    Returns:
        A fully configured FastAPI application with middleware,
        exception handlers, and routers registered.
    """
    app = FastAPI(
        title="F1 Dashboard API",
        description="Real-time and historical Formula 1 data visualization backend",
        version="0.1.0",
        docs_url="/docs",
        lifespan=lifespan,
    )

    # CORS middleware - allow all origins for local-only deployment
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Register exception handlers
    register_exception_handlers(app)

    # Router includes
    from app.routers.sessions import router as sessions_router
    from app.routers.data_endpoints import router as data_router
    from app.routers.preferences import router as preferences_router
    from app.routers.admin import router as admin_router

    app.include_router(sessions_router, prefix="/api", tags=["sessions"])
    app.include_router(timing.router, prefix="/api", tags=["timing"])
    app.include_router(telemetry.router, prefix="/api", tags=["telemetry"])
    app.include_router(live.router, prefix="/api", tags=["live"])
    app.include_router(data_router, prefix="/api", tags=["data"])
    app.include_router(preferences_router, prefix="/api", tags=["preferences"])
    app.include_router(admin_router, prefix="/api", tags=["admin"])

    # Health check endpoint
    @app.get("/api/health", tags=["health"])
    async def health_check() -> dict:
        """Health check endpoint for container readiness probes."""
        return {"status": "healthy"}

    return app


# Application instance used by uvicorn
app = create_app()
