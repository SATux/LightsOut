"""Tests for backend error handling and resilience patterns.

Tests circuit breaker, graceful degradation, pass-through mode,
and stale-data-over-errors behavior.
"""

import asyncio
import time
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.utils.resilience import (
    CircuitBreaker,
    CircuitState,
    DatabasePassThrough,
    GracefulDegradation,
    reset_resilience,
)


class TestCircuitBreaker:
    """Tests for the CircuitBreaker class."""

    def test_starts_in_closed_state(self):
        """Circuit breaker starts in CLOSED state."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=60.0, name="test")
        assert cb.state == CircuitState.CLOSED
        assert cb.failure_count == 0
        assert cb.is_open() is False

    def test_remains_closed_below_threshold(self):
        """Circuit stays closed when failures are below threshold."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=60.0, name="test")
        for _ in range(4):
            cb.record_failure()
        assert cb.state == CircuitState.CLOSED
        assert cb.failure_count == 4
        assert cb.is_open() is False

    def test_opens_at_threshold(self):
        """Circuit opens when consecutive failures reach threshold."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=60.0, name="test")
        for _ in range(5):
            cb.record_failure()
        assert cb.state == CircuitState.OPEN
        assert cb.failure_count == 5
        assert cb.is_open() is True

    def test_success_resets_failure_count(self):
        """A successful request resets the consecutive failure count."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=60.0, name="test")
        for _ in range(4):
            cb.record_failure()
        cb.record_success()
        assert cb.failure_count == 0
        assert cb.state == CircuitState.CLOSED

    def test_success_closes_open_circuit(self):
        """A success when half-open closes the circuit."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=0.01, name="test")
        for _ in range(5):
            cb.record_failure()
        assert cb.state == CircuitState.OPEN

        # Wait for cooldown
        time.sleep(0.02)
        assert cb.is_open() is False  # Transitions to HALF_OPEN
        assert cb.state == CircuitState.HALF_OPEN

        cb.record_success()
        assert cb.state == CircuitState.CLOSED
        assert cb.failure_count == 0

    def test_transitions_to_half_open_after_cooldown(self):
        """Circuit transitions OPEN → HALF_OPEN after cooldown elapses."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=0.01, name="test")
        for _ in range(5):
            cb.record_failure()
        assert cb.state == CircuitState.OPEN

        time.sleep(0.02)
        # is_open() triggers the transition check
        assert cb.is_open() is False
        assert cb.state == CircuitState.HALF_OPEN

    def test_remains_open_before_cooldown(self):
        """Circuit stays OPEN before cooldown elapses."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=60.0, name="test")
        for _ in range(5):
            cb.record_failure()
        assert cb.is_open() is True

    def test_failure_in_half_open_reopens_circuit(self):
        """A failure in HALF_OPEN state re-opens the circuit."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=0.01, name="test")
        for _ in range(5):
            cb.record_failure()
        time.sleep(0.02)
        cb.is_open()  # Trigger half-open transition
        assert cb.state == CircuitState.HALF_OPEN

        cb.record_failure()
        # After one more failure in half-open, we've now hit threshold + 1
        # which keeps the circuit open
        assert cb.state == CircuitState.OPEN

    def test_reset(self):
        """Reset brings circuit back to closed state."""
        cb = CircuitBreaker(failure_threshold=5, cooldown_seconds=60.0, name="test")
        for _ in range(5):
            cb.record_failure()
        assert cb.state == CircuitState.OPEN
        cb.reset()
        assert cb.state == CircuitState.CLOSED
        assert cb.failure_count == 0


class TestGracefulDegradation:
    """Tests for the GracefulDegradation class."""

    @pytest.fixture
    def degradation(self):
        return GracefulDegradation(failure_threshold=3, cooldown_seconds=0.05)

    @pytest.mark.asyncio
    async def test_successful_fetch(self, degradation):
        """Successful fetch returns data with is_stale=False."""

        async def fetch():
            return [{"id": 1}]

        result, is_stale = await degradation.execute_with_fallback(
            data_type="weather",
            fetch_fn=fetch,
            fallback_fn=None,
        )
        assert result == [{"id": 1}]
        assert is_stale is False

    @pytest.mark.asyncio
    async def test_failed_fetch_uses_fallback(self, degradation):
        """Failed fetch uses fallback and returns is_stale=True."""

        async def fetch():
            raise RuntimeError("API down")

        async def fallback():
            return [{"id": 1, "stale": True}]

        result, is_stale = await degradation.execute_with_fallback(
            data_type="weather",
            fetch_fn=fetch,
            fallback_fn=fallback,
        )
        assert result == [{"id": 1, "stale": True}]
        assert is_stale is True

    @pytest.mark.asyncio
    async def test_circuit_opens_after_threshold(self, degradation):
        """After threshold failures, circuit opens and skips fetch."""

        call_count = 0

        async def fetch():
            nonlocal call_count
            call_count += 1
            raise RuntimeError("API down")

        async def fallback():
            return [{"stale": True}]

        # Exhaust threshold (3 failures)
        for _ in range(3):
            await degradation.execute_with_fallback(
                data_type="telemetry",
                fetch_fn=fetch,
                fallback_fn=fallback,
            )
        assert call_count == 3

        # Next call should skip fetch (circuit open) and go to fallback directly
        result, is_stale = await degradation.execute_with_fallback(
            data_type="telemetry",
            fetch_fn=fetch,
            fallback_fn=fallback,
        )
        assert call_count == 3  # fetch not called
        assert result == [{"stale": True}]
        assert is_stale is True

    @pytest.mark.asyncio
    async def test_independent_data_types(self, degradation):
        """Failures in one data type don't affect another."""

        async def failing_fetch():
            raise RuntimeError("API error")

        async def successful_fetch():
            return [{"fresh": True}]

        async def fallback():
            return [{"stale": True}]

        # Fail "weather" 3 times to open its circuit
        for _ in range(3):
            await degradation.execute_with_fallback(
                data_type="weather",
                fetch_fn=failing_fetch,
                fallback_fn=fallback,
            )

        # "telemetry" should still work fine
        result, is_stale = await degradation.execute_with_fallback(
            data_type="telemetry",
            fetch_fn=successful_fetch,
            fallback_fn=None,
        )
        assert result == [{"fresh": True}]
        assert is_stale is False

    @pytest.mark.asyncio
    async def test_no_fallback_returns_empty(self, degradation):
        """When fetch fails and no fallback, returns empty list."""

        async def fetch():
            raise RuntimeError("API down")

        result, is_stale = await degradation.execute_with_fallback(
            data_type="radio",
            fetch_fn=fetch,
            fallback_fn=None,
        )
        assert result == []
        assert is_stale is True

    @pytest.mark.asyncio
    async def test_circuit_recovers_after_cooldown(self, degradation):
        """Circuit recovers after cooldown and allows requests again."""

        attempt = 0

        async def fetch():
            nonlocal attempt
            attempt += 1
            if attempt <= 3:
                raise RuntimeError("down")
            return [{"recovered": True}]

        async def fallback():
            return [{"stale": True}]

        # Trigger 3 failures to open circuit
        for _ in range(3):
            await degradation.execute_with_fallback(
                data_type="positions",
                fetch_fn=fetch,
                fallback_fn=fallback,
            )

        # Wait for cooldown
        await asyncio.sleep(0.06)

        # Now fetch should be attempted again (half-open)
        result, is_stale = await degradation.execute_with_fallback(
            data_type="positions",
            fetch_fn=fetch,
            fallback_fn=fallback,
        )
        assert result == [{"recovered": True}]
        assert is_stale is False

    def test_get_status(self, degradation):
        """get_status returns all tracked circuit breaker statuses."""
        # Access two data types to create breakers
        degradation._get_breaker("weather")
        degradation._get_breaker("telemetry")
        status = degradation.get_status()
        assert "weather" in status
        assert "telemetry" in status
        assert status["weather"]["state"] == "closed"

    def test_reset_all(self, degradation):
        """reset_all resets all circuit breakers."""
        breaker = degradation._get_breaker("weather")
        for _ in range(5):
            breaker.record_failure()
        assert breaker.state == CircuitState.OPEN

        degradation.reset_all()
        assert breaker.state == CircuitState.CLOSED

    def test_reset_specific(self, degradation):
        """reset resets a specific data type's circuit breaker."""
        breaker = degradation._get_breaker("weather")
        for _ in range(5):
            breaker.record_failure()
        degradation.reset("weather")
        assert breaker.state == CircuitState.CLOSED


class TestDatabasePassThrough:
    """Tests for the DatabasePassThrough class."""

    def test_starts_inactive(self):
        """Pass-through starts inactive."""
        pt = DatabasePassThrough()
        assert pt.is_pass_through is False

    def test_activate(self):
        """Activating pass-through mode."""
        pt = DatabasePassThrough()
        pt.activate_pass_through(reason="DB corrupted")
        assert pt.is_pass_through is True

    def test_deactivate(self):
        """Deactivating pass-through mode."""
        pt = DatabasePassThrough()
        pt.activate_pass_through(reason="test")
        pt.deactivate_pass_through()
        assert pt.is_pass_through is False

    def test_should_recheck_false_when_inactive(self):
        """should_recheck returns False when not in pass-through."""
        pt = DatabasePassThrough()
        assert pt.should_recheck_db() is False

    def test_should_recheck_after_interval(self):
        """should_recheck returns True after recheck interval elapses."""
        pt = DatabasePassThrough()
        pt._recheck_interval = 0.01  # Very short for testing
        pt.activate_pass_through(reason="test")
        time.sleep(0.02)
        assert pt.should_recheck_db() is True

    def test_should_not_recheck_before_interval(self):
        """should_recheck returns False before interval elapses."""
        pt = DatabasePassThrough()
        pt._recheck_interval = 60.0
        pt.activate_pass_through(reason="test")
        assert pt.should_recheck_db() is False

    def test_mark_recheck_resets_timer(self):
        """mark_recheck updates the last check time."""
        pt = DatabasePassThrough()
        pt._recheck_interval = 60.0
        pt.activate_pass_through(reason="test")
        pt.mark_recheck()
        assert pt.should_recheck_db() is False

    def test_idempotent_activation(self):
        """Multiple activate calls don't cause issues."""
        pt = DatabasePassThrough()
        pt.activate_pass_through(reason="first")
        pt.activate_pass_through(reason="second")
        assert pt.is_pass_through is True

    def test_idempotent_deactivation(self):
        """Deactivating when already inactive is a no-op."""
        pt = DatabasePassThrough()
        pt.deactivate_pass_through()  # Should not raise
        assert pt.is_pass_through is False


class TestCacheLayerResilience:
    """Integration tests for resilience patterns in the CacheLayer."""

    @pytest.fixture
    def setup(self):
        """Set up mock dependencies for CacheLayer testing."""
        from app.data.cache_layer import CacheLayer

        db = AsyncMock()
        settings = MagicMock()
        settings.CACHE_TTL_LIVE = 10
        settings.CACHE_TTL_HISTORICAL = 86400
        degradation = GracefulDegradation(failure_threshold=3, cooldown_seconds=0.05)
        db_pt = DatabasePassThrough()

        cache = CacheLayer(
            db=db,
            settings=settings,
            degradation=degradation,
            db_pass_through=db_pt,
        )
        return cache, db, degradation, db_pt

    @pytest.mark.asyncio
    async def test_pass_through_when_db_read_fails(self, setup):
        """When DB read fails, activates pass-through and fetches directly."""
        cache, db, degradation, db_pt = setup

        # Make DB query fail
        db.query.side_effect = Exception("DB corrupted")
        # Make the connect call also work for the metadata query path
        # The _get_cache_metadata calls db.query internally
        # But we use query_raw for metadata, let's check what cache uses

        # Actually _get_cache_metadata uses self._db.query("cache_metadata", ...)
        # So db.query raising will trigger pass-through

        async def fetch_fn():
            return [{"speed": 300, "driver_number": 1}]

        result, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9999,
            params={"session_key": 9999},
            fetch_fn=fetch_fn,
        )

        assert db_pt.is_pass_through is True
        assert result == [{"speed": 300, "driver_number": 1}]

    @pytest.mark.asyncio
    async def test_stale_data_preferred_over_error(self, setup):
        """When fetch fails but stale cache exists, stale data is returned."""
        cache, db, degradation, db_pt = setup

        # Simulate expired cache metadata
        db.query.return_value = [
            {
                "table_name": "weather",
                "session_key": 9999,
                "last_fetched": "2020-01-01T00:00:00+00:00",
                "ttl_seconds": 10,
                "is_complete": False,
            }
        ]
        # On subsequent queries, return stale data
        stale_records = [{"air_temperature": 25.0, "session_key": 9999}]
        db.query.side_effect = [
            # First call: _get_cache_metadata
            [
                {
                    "table_name": "weather",
                    "session_key": 9999,
                    "last_fetched": "2020-01-01T00:00:00+00:00",
                    "ttl_seconds": 10,
                    "is_complete": False,
                }
            ],
            # Second call: read stale data
            stale_records,
        ]

        async def failing_fetch():
            raise RuntimeError("OpenF1 API timeout")

        result, is_stale = await cache.get_or_fetch(
            table="weather",
            session_key=9999,
            params={"session_key": 9999},
            fetch_fn=failing_fetch,
        )

        assert result == stale_records
        assert is_stale is True

    @pytest.mark.asyncio
    async def test_fresh_cache_served_without_fetch(self, setup):
        """Fresh cache data is served without calling fetch_fn."""
        cache, db, degradation, db_pt = setup
        from datetime import datetime, timezone

        fresh_metadata = {
            "table_name": "laps",
            "session_key": 9999,
            "last_fetched": datetime.now(timezone.utc).isoformat(),
            "ttl_seconds": 10,
            "is_complete": False,
        }
        cached_data = [{"lap_number": 1, "lap_duration": 85.5}]

        db.query.side_effect = [
            [fresh_metadata],  # _get_cache_metadata
            cached_data,  # query cached data
        ]

        fetch_called = False

        async def fetch_fn():
            nonlocal fetch_called
            fetch_called = True
            return []

        result, is_stale = await cache.get_or_fetch(
            table="laps",
            session_key=9999,
            params={"session_key": 9999},
            fetch_fn=fetch_fn,
        )

        assert result == cached_data
        assert is_stale is False
        assert fetch_called is False

    @pytest.mark.asyncio
    async def test_circuit_opens_after_repeated_failures(self, setup):
        """After repeated failures, circuit opens and returns stale/empty."""
        cache, db, degradation, db_pt = setup

        expired_metadata = {
            "table_name": "car_data",
            "session_key": 9999,
            "last_fetched": "2020-01-01T00:00:00+00:00",
            "ttl_seconds": 10,
            "is_complete": False,
        }
        stale_records = [{"speed": 200}]

        # Each call to get_or_fetch reads metadata, then queries stale data
        db.query.side_effect = [
            [expired_metadata], stale_records,  # call 1
            [expired_metadata], stale_records,  # call 2
            [expired_metadata], stale_records,  # call 3 (circuit opens)
            [expired_metadata], stale_records,  # call 4 (circuit already open)
        ]

        call_count = 0

        async def failing_fetch():
            nonlocal call_count
            call_count += 1
            raise RuntimeError("timeout")

        # 3 failures to open circuit
        for _ in range(3):
            result, is_stale = await cache.get_or_fetch(
                table="car_data",
                session_key=9999,
                params={"session_key": 9999},
                fetch_fn=failing_fetch,
            )
            assert result == stale_records
            assert is_stale is True

        # 4th call - circuit is open, fetch should not be called
        result, is_stale = await cache.get_or_fetch(
            table="car_data",
            session_key=9999,
            params={"session_key": 9999},
            fetch_fn=failing_fetch,
        )
        assert call_count == 3  # fetch only called 3 times, not 4
        assert result == stale_records
        assert is_stale is True
