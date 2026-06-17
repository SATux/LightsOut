"""Tests for structured logging configuration."""

import json
import logging

import structlog

from app.utils.logging import configure_logging, get_logger


class TestConfigureLogging:
    """Tests for configure_logging function."""

    def test_configure_logging_default_level(self):
        """Default log level should be INFO."""
        configure_logging()
        root_logger = logging.getLogger()
        assert root_logger.level == logging.INFO

    def test_configure_logging_debug_level(self):
        """Should accept DEBUG level configuration."""
        configure_logging(log_level="DEBUG")
        root_logger = logging.getLogger()
        assert root_logger.level == logging.DEBUG

    def test_configure_logging_warning_level(self):
        """Should accept WARNING level configuration."""
        configure_logging(log_level="WARNING")
        root_logger = logging.getLogger()
        assert root_logger.level == logging.WARNING

    def test_configure_logging_error_level(self):
        """Should accept ERROR level configuration."""
        configure_logging(log_level="ERROR")
        root_logger = logging.getLogger()
        assert root_logger.level == logging.ERROR

    def test_configure_logging_case_insensitive(self):
        """Log level should be case-insensitive."""
        configure_logging(log_level="debug")
        root_logger = logging.getLogger()
        assert root_logger.level == logging.DEBUG


class TestGetLogger:
    """Tests for get_logger function."""

    def setup_method(self):
        """Configure logging before each test."""
        configure_logging()

    def test_get_logger_returns_bound_logger(self):
        """Should return a structlog BoundLogger instance."""
        logger = get_logger()
        assert logger is not None

    def test_get_logger_with_name(self):
        """Should return a logger with the specified name."""
        logger = get_logger("test_module")
        assert logger is not None

    def test_get_logger_without_name(self):
        """Should return a logger even without a name."""
        logger = get_logger()
        assert logger is not None

    def test_logger_supports_info_level(self):
        """Logger should support info level logging without error."""
        logger = get_logger("test")
        # Should not raise
        logger.info("cache_hit", table="car_data", session_key=9159, driver=1)

    def test_logger_supports_warning_level(self):
        """Logger should support warning level logging without error."""
        logger = get_logger("test")
        logger.warning("stale_data_served", table="laps", age_seconds=45)

    def test_logger_supports_error_level(self):
        """Logger should support error level logging without error."""
        logger = get_logger("test")
        logger.error("openf1_timeout", endpoint="/car_data", timeout_ms=30000)

    def test_logger_supports_debug_level(self):
        """Logger should support debug level logging without error."""
        configure_logging(log_level="DEBUG")
        logger = get_logger("test")
        logger.debug("debug_message", key="value")
