"""Tests for the Rate Limiter module."""

import asyncio
import time

import pytest

from app.data.rate_limiter import RateLimiter


@pytest.mark.asyncio
async def test_acquire_returns_true_when_under_limits():
    """acquire() should return True when both per-second and per-minute limits are not reached."""
    limiter = RateLimiter(max_per_second=3, max_per_minute=30, tier="free")

    # First request should always succeed
    result = await limiter.acquire()
    assert result is True


@pytest.mark.asyncio
async def test_acquire_returns_true_for_multiple_requests_under_limit():
    """acquire() should return True for multiple requests within limits."""
    limiter = RateLimiter(max_per_second=3, max_per_minute=30, tier="free")

    # 3 requests should all succeed (at the per-second limit)
    results = []
    for _ in range(3):
        results.append(await limiter.acquire())

    assert all(results)


@pytest.mark.asyncio
async def test_acquire_returns_false_when_per_second_limit_reached():
    """acquire() should return False when 3 requests already made in the last second."""
    limiter = RateLimiter(max_per_second=3, max_per_minute=30, tier="free")

    # Fill up per-second capacity
    for _ in range(3):
        result = await limiter.acquire()
        assert result is True

    # 4th request should be denied
    result = await limiter.acquire()
    assert result is False


@pytest.mark.asyncio
async def test_acquire_returns_false_when_per_minute_limit_reached():
    """acquire() should return False when 30 requests already made in the last minute."""
    # Use a high per-second limit so we only hit the per-minute limit
    limiter = RateLimiter(max_per_second=100, max_per_minute=5, tier="free")

    # Fill up per-minute capacity
    for _ in range(5):
        result = await limiter.acquire()
        assert result is True

    # Next request should be denied
    result = await limiter.acquire()
    assert result is False


@pytest.mark.asyncio
async def test_paid_tier_bypasses_all_limits():
    """Paid tier should always allow requests regardless of rate limits."""
    limiter = RateLimiter(max_per_second=1, max_per_minute=2, tier="paid")

    # Even with very restrictive limits, paid tier bypasses them
    results = []
    for _ in range(10):
        results.append(await limiter.acquire())

    assert all(results)


@pytest.mark.asyncio
async def test_sliding_window_cleanup():
    """Timestamps older than 60 seconds should be removed from the window."""
    limiter = RateLimiter(max_per_second=100, max_per_minute=3, tier="free")

    # Manually inject old timestamps (older than 60s)
    now = time.monotonic()
    async with limiter._lock:
        limiter._timestamps.append(now - 70.0)
        limiter._timestamps.append(now - 65.0)
        limiter._timestamps.append(now - 61.0)

    # These old timestamps should be cleaned up, allowing new requests
    result = await limiter.acquire()
    assert result is True

    # Verify old timestamps were cleaned
    async with limiter._lock:
        current_now = time.monotonic()
        limiter._cleanup(current_now)
        # Only the new timestamp should remain
        assert len(limiter._timestamps) == 1


@pytest.mark.asyncio
async def test_wait_and_execute_returns_result():
    """wait_and_execute should eventually execute and return the function's result."""
    limiter = RateLimiter(max_per_second=3, max_per_minute=30, tier="free")

    async def my_request():
        return "response_data"

    result = await limiter.wait_and_execute(my_request)
    assert result == "response_data"


@pytest.mark.asyncio
async def test_wait_and_execute_paid_tier():
    """wait_and_execute on paid tier should execute immediately without rate limiting."""
    limiter = RateLimiter(max_per_second=1, max_per_minute=1, tier="paid")

    call_count = 0

    async def my_request():
        nonlocal call_count
        call_count += 1
        return call_count

    # Execute multiple requests - all should proceed immediately
    results = []
    for _ in range(5):
        results.append(await limiter.wait_and_execute(my_request))

    assert results == [1, 2, 3, 4, 5]


@pytest.mark.asyncio
async def test_wait_and_execute_waits_when_at_capacity():
    """wait_and_execute should wait when at capacity and then proceed."""
    limiter = RateLimiter(max_per_second=2, max_per_minute=30, tier="free")

    execution_times = []

    async def my_request():
        execution_times.append(time.monotonic())
        return "done"

    # Fill the per-second limit
    await limiter.wait_and_execute(my_request)
    await limiter.wait_and_execute(my_request)

    # Third request should wait and then execute
    await limiter.wait_and_execute(my_request)

    assert len(execution_times) == 3
    # The 3rd execution should have occurred after a delay
    delay = execution_times[2] - execution_times[0]
    assert delay >= 0.5  # Should wait at least some time for the window to slide


@pytest.mark.asyncio
async def test_per_second_window_resets_after_one_second():
    """After 1 second passes, the per-second window should allow new requests."""
    limiter = RateLimiter(max_per_second=2, max_per_minute=30, tier="free")

    # Fill up per-second capacity
    assert await limiter.acquire() is True
    assert await limiter.acquire() is True
    assert await limiter.acquire() is False

    # Wait for the 1-second window to pass
    await asyncio.sleep(1.05)

    # Should be able to make new requests
    assert await limiter.acquire() is True
