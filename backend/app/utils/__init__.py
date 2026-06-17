"""Utility modules for the F1 Dashboard backend."""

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
from app.utils.logging import configure_logging, get_logger

__all__ = [
    "AppError",
    "CacheError",
    "DatabaseError",
    "NotFoundError",
    "OpenF1Error",
    "RateLimitError",
    "ValidationError",
    "configure_logging",
    "get_logger",
    "register_exception_handlers",
]
