"""Structured logging configuration using structlog.

Provides JSON-formatted structured logging with timestamp, log level,
and context processors suitable for production use.
"""

import logging
import sys
from typing import Optional

import structlog


def configure_logging(log_level: Optional[str] = None) -> None:
    """Configure structlog with JSON rendering and context processors.

    Args:
        log_level: Override log level (DEBUG, INFO, WARNING, ERROR).
                   Defaults to INFO if not specified.
    """
    level = log_level or "INFO"
    numeric_level = getattr(logging, level.upper(), logging.INFO)

    # Configure stdlib logging as the base
    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=numeric_level,
        force=True,
    )

    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.stdlib.filter_by_level,
            structlog.stdlib.add_log_level,
            structlog.stdlib.add_logger_name,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.StackInfoRenderer(),
            structlog.processors.UnicodeDecoder(),
            structlog.processors.JSONRenderer(),
        ],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )


def get_logger(name: Optional[str] = None) -> structlog.stdlib.BoundLogger:
    """Get a structured logger instance.

    Args:
        name: Optional logger name. If not provided, structlog will
              determine the name from the calling module.

    Returns:
        A bound structlog logger instance.

    Examples:
        >>> logger = get_logger()
        >>> logger.info("cache_hit", table="car_data", session_key=9159, driver=1)
        >>> logger.warning("stale_data_served", table="laps", age_seconds=45)
        >>> logger.error("openf1_timeout", endpoint="/car_data", timeout_ms=30000)
        >>> logger.critical("sqlite_unavailable", path="/data/f1.db", error="...")
    """
    if name:
        return structlog.get_logger(name)
    return structlog.get_logger()
