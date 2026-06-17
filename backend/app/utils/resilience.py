"""Backend error handling and resilience patterns.

Implements:
- Circuit breaker: 5 consecutive failures → 60s cooldown before retrying
- Graceful degradation: each data type fails independently
- Pass-through mode: bypass SQLite when unavailable
- Stale data preference: always prefer stale cached data over error responses

Requirements: 19.1, 19.4, 19.6
"""

import asyncio
import time
from enum import Enum
from typing import Any, Callable, Dict, List, Optional, Tuple, TypeVar

from app.utils.logging import get_logger

logger = get_logger(__name__)

T = TypeVar("T")


class CircuitState(str, Enum):
    """Circuit breaker states."""

    CLOSED = "closed"  # Normal operation, requests pass through
    OPEN = "open"  # Failures exceeded threshold, requests blocked
    HALF_OPEN = "half_open"  # Cooldown elapsed, testing with one request


class CircuitBreaker:
    """Circuit breaker pattern for upstream service protection.

    After a configurable number of consecutive failures, the circuit opens
    and blocks requests for a cooldown period. After cooldown, it enters
    a half-open state where a single test request is allowed through.

    Args:
        failure_threshold: Number of consecutive failures before opening (default 5).
        cooldown_seconds: Seconds to wait before transitioning to half-open (default 60).
        name: Identifier for logging purposes.
    """

    def __init__(
        self,
        failure_threshold: int = 5,
        cooldown_seconds: float = 60.0,
        name: str = "default",
    ) -> None:
        self._failure_threshold = failure_threshold
        self._cooldown_seconds = cooldown_seconds
        self._name = name

        self._state = CircuitState.CLOSED
        self._consecutive_failures = 0
        self._last_failure_time: Optional[float] = None
        self._lock = asyncio.Lock()

    @property
    def state(self) -> CircuitState:
        """Current circuit breaker state."""
        return self._state

    @property
    def failure_count(self) -> int:
        """Number of consecutive failures."""
        return self._consecutive_failures

    def is_open(self) -> bool:
        """Check if the circuit is currently open (blocking requests).

        Also handles the transition from OPEN → HALF_OPEN when cooldown elapses.
        """
        if self._state == CircuitState.CLOSED:
            return False

        if self._state == CircuitState.OPEN:
            # Check if cooldown period has elapsed
            if self._last_failure_time is not None:
                elapsed = time.monotonic() - self._last_failure_time
                if elapsed >= self._cooldown_seconds:
                    self._state = CircuitState.HALF_OPEN
                    logger.info(
                        "circuit_breaker_half_open",
                        name=self._name,
                        cooldown_elapsed=elapsed,
                    )
                    return False  # Allow one test request
            return True

        # HALF_OPEN: allow one request through
        return False

    def record_success(self) -> None:
        """Record a successful request. Resets failure count and closes circuit."""
        self._consecutive_failures = 0
        if self._state != CircuitState.CLOSED:
            logger.info(
                "circuit_breaker_closed",
                name=self._name,
                previous_state=self._state.value,
            )
            self._state = CircuitState.CLOSED

    def record_failure(self) -> None:
        """Record a failed request. Opens circuit if threshold is reached."""
        self._consecutive_failures += 1
        self._last_failure_time = time.monotonic()

        if self._consecutive_failures >= self._failure_threshold:
            if self._state != CircuitState.OPEN:
                logger.warning(
                    "circuit_breaker_opened",
                    name=self._name,
                    failures=self._consecutive_failures,
                    cooldown_seconds=self._cooldown_seconds,
                )
            self._state = CircuitState.OPEN

    def reset(self) -> None:
        """Reset the circuit breaker to closed state."""
        self._state = CircuitState.CLOSED
        self._consecutive_failures = 0
        self._last_failure_time = None


class GracefulDegradation:
    """Graceful degradation manager ensuring each data type fails independently.

    Maintains per-data-type circuit breakers so that a failure in one data
    type (e.g., weather) does not affect fetching others (e.g., telemetry).

    Also tracks stale data availability per data type and prefers returning
    stale data over error responses.

    Args:
        failure_threshold: Failures before a data type circuit opens.
        cooldown_seconds: Cooldown before retrying a failed data type.
    """

    def __init__(
        self,
        failure_threshold: int = 5,
        cooldown_seconds: float = 60.0,
    ) -> None:
        self._failure_threshold = failure_threshold
        self._cooldown_seconds = cooldown_seconds
        self._breakers: Dict[str, CircuitBreaker] = {}

    def _get_breaker(self, data_type: str) -> CircuitBreaker:
        """Get or create a circuit breaker for the given data type.

        Args:
            data_type: The data type identifier (e.g., "car_data", "weather").

        Returns:
            The circuit breaker instance for that data type.
        """
        if data_type not in self._breakers:
            self._breakers[data_type] = CircuitBreaker(
                failure_threshold=self._failure_threshold,
                cooldown_seconds=self._cooldown_seconds,
                name=data_type,
            )
        return self._breakers[data_type]

    async def execute_with_fallback(
        self,
        data_type: str,
        fetch_fn: Callable[[], Any],
        fallback_fn: Optional[Callable[[], Any]] = None,
    ) -> Tuple[Any, bool]:
        """Execute a fetch operation with circuit breaker and fallback.

        If the circuit is open, skips the fetch and uses fallback directly.
        If the fetch fails, records the failure and uses fallback.
        On success, records success and returns data.

        Args:
            data_type: Identifier for the data type being fetched.
            fetch_fn: Async callable that fetches fresh data.
            fallback_fn: Optional async callable that returns stale/cached data.
                         Should return (data, is_stale) tuple.

        Returns:
            Tuple of (data, is_stale). data may be empty list if both
            fetch and fallback fail.
        """
        breaker = self._get_breaker(data_type)

        # If circuit is open, go directly to fallback
        if breaker.is_open():
            logger.debug(
                "circuit_open_using_fallback",
                data_type=data_type,
            )
            if fallback_fn:
                try:
                    return await fallback_fn(), True
                except Exception as e:
                    logger.warning(
                        "fallback_also_failed",
                        data_type=data_type,
                        error=str(e),
                    )
            return [], True

        # Try the primary fetch
        try:
            result = await fetch_fn()
            breaker.record_success()
            return result, False
        except Exception as e:
            breaker.record_failure()
            logger.warning(
                "fetch_failed_trying_fallback",
                data_type=data_type,
                error=str(e),
                failure_count=breaker.failure_count,
                circuit_state=breaker.state.value,
            )

            # Try fallback (stale data)
            if fallback_fn:
                try:
                    stale_data = await fallback_fn()
                    return stale_data, True
                except Exception as fallback_err:
                    logger.warning(
                        "fallback_also_failed",
                        data_type=data_type,
                        error=str(fallback_err),
                    )

            return [], True

    def get_status(self) -> Dict[str, Dict[str, Any]]:
        """Get the current status of all circuit breakers.

        Returns:
            Dictionary mapping data types to their circuit breaker status.
        """
        return {
            name: {
                "state": breaker.state.value,
                "failure_count": breaker.failure_count,
            }
            for name, breaker in self._breakers.items()
        }

    def reset_all(self) -> None:
        """Reset all circuit breakers to closed state."""
        for breaker in self._breakers.values():
            breaker.reset()

    def reset(self, data_type: str) -> None:
        """Reset a specific data type's circuit breaker.

        Args:
            data_type: The data type to reset.
        """
        if data_type in self._breakers:
            self._breakers[data_type].reset()


class DatabasePassThrough:
    """Pass-through mode manager for SQLite unavailability.

    When SQLite is unavailable (corrupted or inaccessible), this component
    allows the backend to operate in pass-through mode, fetching directly
    from the OpenF1 API without caching.

    Requirements: 19.6 - If SQLite is corrupted/unavailable, operate in
    pass-through mode fetching directly from OpenF1 API.
    """

    def __init__(self) -> None:
        self._is_pass_through = False
        self._last_check_time: Optional[float] = None
        self._recheck_interval = 30.0  # seconds before re-checking DB availability

    @property
    def is_pass_through(self) -> bool:
        """Whether the system is currently in pass-through mode."""
        return self._is_pass_through

    def activate_pass_through(self, reason: str = "") -> None:
        """Activate pass-through mode due to database unavailability.

        Args:
            reason: Description of why pass-through was activated.
        """
        if not self._is_pass_through:
            logger.critical(
                "pass_through_mode_activated",
                reason=reason,
            )
            self._is_pass_through = True
            self._last_check_time = time.monotonic()

    def deactivate_pass_through(self) -> None:
        """Deactivate pass-through mode (database is available again)."""
        if self._is_pass_through:
            logger.info("pass_through_mode_deactivated")
            self._is_pass_through = False
            self._last_check_time = None

    def should_recheck_db(self) -> bool:
        """Check if enough time has elapsed to re-test database availability.

        Returns:
            True if the recheck interval has elapsed since last check.
        """
        if not self._is_pass_through:
            return False
        if self._last_check_time is None:
            return True
        elapsed = time.monotonic() - self._last_check_time
        return elapsed >= self._recheck_interval

    def mark_recheck(self) -> None:
        """Update the last recheck timestamp."""
        self._last_check_time = time.monotonic()


# Module-level singletons
_degradation: Optional[GracefulDegradation] = None
_db_pass_through: Optional[DatabasePassThrough] = None


def get_graceful_degradation(
    failure_threshold: int = 5,
    cooldown_seconds: float = 60.0,
) -> GracefulDegradation:
    """Get or create the module-level GracefulDegradation singleton.

    Args:
        failure_threshold: Failures before a data type circuit opens.
        cooldown_seconds: Cooldown before retrying a failed data type.

    Returns:
        The GracefulDegradation singleton instance.
    """
    global _degradation
    if _degradation is None:
        _degradation = GracefulDegradation(
            failure_threshold=failure_threshold,
            cooldown_seconds=cooldown_seconds,
        )
    return _degradation


def get_db_pass_through() -> DatabasePassThrough:
    """Get or create the module-level DatabasePassThrough singleton.

    Returns:
        The DatabasePassThrough singleton instance.
    """
    global _db_pass_through
    if _db_pass_through is None:
        _db_pass_through = DatabasePassThrough()
    return _db_pass_through


def reset_resilience() -> None:
    """Reset all resilience singletons (useful for testing)."""
    global _degradation, _db_pass_through
    _degradation = None
    _db_pass_through = None
