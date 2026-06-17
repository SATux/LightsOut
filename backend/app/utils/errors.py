"""Custom exception classes and FastAPI exception handler.

Defines application-specific exceptions and a handler that returns
the standard API response envelope with error details.
"""

from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.utils.logging import get_logger

logger = get_logger(__name__)


class AppError(Exception):
    """Base exception for all application errors."""

    status_code: int = 500
    error_code: str = "INTERNAL_ERROR"
    message: str = "An unexpected error occurred."

    def __init__(
        self,
        message: Optional[str] = None,
        error_code: Optional[str] = None,
        status_code: Optional[int] = None,
        details: Optional[dict[str, Any]] = None,
    ):
        self.message = message or self.__class__.message
        self.error_code = error_code or self.__class__.error_code
        self.status_code = status_code or self.__class__.status_code
        self.details = details or {}
        super().__init__(self.message)


class OpenF1Error(AppError):
    """Raised when the OpenF1 API is unavailable or returns an error."""

    status_code = 502
    error_code = "UPSTREAM_UNAVAILABLE"
    message = "OpenF1 API is temporarily unavailable."


class CacheError(AppError):
    """Raised when cache operations fail."""

    status_code = 503
    error_code = "CACHE_ERROR"
    message = "Cache operation failed."


class ValidationError(AppError):
    """Raised when request validation fails."""

    status_code = 400
    error_code = "VALIDATION_ERROR"
    message = "Invalid request parameters."


class NotFoundError(AppError):
    """Raised when a requested resource is not found."""

    status_code = 404
    error_code = "NOT_FOUND"
    message = "The requested resource was not found."


class RateLimitError(AppError):
    """Raised when rate limits are exceeded."""

    status_code = 429
    error_code = "RATE_LIMIT_EXCEEDED"
    message = "Rate limit exceeded. Please try again later."


class DatabaseError(AppError):
    """Raised when the SQLite database is unavailable or corrupted."""

    status_code = 503
    error_code = "DATABASE_UNAVAILABLE"
    message = "Database is temporarily unavailable."


def _build_error_response(
    status_code: int,
    error_code: str,
    message: str,
) -> JSONResponse:
    """Build a standard error envelope response.

    Returns the standard APIResponse format:
    {
        "data": [],
        "metadata": {
            "last_updated": "<ISO timestamp>",
            "is_stale": true,
            "is_live": false
        },
        "error": {
            "code": "<ERROR_CODE>",
            "message": "<Human-readable message>"
        }
    }
    """
    return JSONResponse(
        status_code=status_code,
        content={
            "data": [],
            "metadata": {
                "last_updated": datetime.now(timezone.utc).isoformat(),
                "is_stale": True,
                "is_live": False,
            },
            "error": {
                "code": error_code,
                "message": message,
            },
        },
    )


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """Handle AppError exceptions and return standard error envelope."""
    logger.error(
        "app_error",
        error_code=exc.error_code,
        status_code=exc.status_code,
        message=exc.message,
        path=str(request.url.path),
        method=request.method,
        **exc.details,
    )
    return _build_error_response(
        status_code=exc.status_code,
        error_code=exc.error_code,
        message=exc.message,
    )


async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    """Handle unexpected exceptions and return standard error envelope."""
    logger.error(
        "unhandled_error",
        error_type=type(exc).__name__,
        error_message=str(exc),
        path=str(request.url.path),
        method=request.method,
    )
    return _build_error_response(
        status_code=500,
        error_code="INTERNAL_ERROR",
        message="An unexpected error occurred.",
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register all exception handlers on the FastAPI application.

    Args:
        app: The FastAPI application instance.
    """
    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)
