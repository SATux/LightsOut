"""Property-based tests for Rate Limiter Enforcement.

Feature: f1-dashboard, Property 25: Rate Limiter Enforcement

**Validates: Requirements 23.6, 23.7**

Tests that for any sequence of outbound API requests, no more than 3 fall within
any 1-second window and no more than 30 within any 60-second window when
operating under the free tier.
"""

import asyncio
import time

import pytest
from hypothesis import given, settings, HealthCheck
from hypothesis import strategies as st

from app.data.rate_limiter import RateLimiter


def check_sliding_window_invariants(
    timestamps: list[float],
    max_per_second: int,
    max_per_minute: int,
) -> None:
    """Verify that no sliding window is violated in the recorded timestamps.

    For every timestamp, check:
    1. No more than max_per_second timestamps within any 1-second window
    2. No more than max_per_minute timestamps within any 60-second window
    """
    sorted_ts = sorted(timestamps)

    for i, t in enumerate(sorted_ts):
        # Count how many timestamps fall within [t, t + 1.0)
        count_in_second = sum(
            1 for other in sorted_ts[i:] if other - t < 1.0
        )
        assert count_in_second <= max_per_second, (
            f"Per-second limit violated: {count_in_second} requests in a 1s window "
            f"starting at index {i} (max allowed: {max_per_second})"
        )

        # Count how many timestamps fall within [t, t + 60.0)
        count_in_minute = sum(
            1 for other in sorted_ts[i:] if other - t < 60.0
        )
        assert count_in_minute <= max_per_minute, (
            f"Per-minute limit violated: {count_in_minute} requests in a 60s window "
            f"starting at index {i} (max allowed: {max_per_minute})"
        )


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    num_attempts=st.integers(min_value=1, max_value=20),
)
async def test_rate_limiter_per_second_enforcement(num_attempts: int):
    """Property 25: Rate Limiter Enforcement - per-second window.

    For any number of rapid request attempts using acquire(), the rate limiter
    ensures no more than max_per_second requests are admitted within a 1-second
    window.

    Feature: f1-dashboard, Property 25: Rate Limiter Enforcement
    **Validates: Requirements 23.6, 23.7**
    """
    max_per_second = 3
    max_per_minute = 30
    limiter = RateLimiter(
        max_per_second=max_per_second,
        max_per_minute=max_per_minute,
        tier="free",
    )

    # Rapidly attempt to acquire, recording timestamps of successful acquires
    admitted_timestamps: list[float] = []

    for _ in range(num_attempts):
        acquired = await limiter.acquire()
        if acquired:
            admitted_timestamps.append(time.monotonic())

    # The admitted requests must respect the per-second limit
    # Since all attempts happen within a very short time span (< 1s),
    # we should never have more than max_per_second admitted
    assert len(admitted_timestamps) <= max_per_second, (
        f"Admitted {len(admitted_timestamps)} requests, "
        f"but max_per_second is {max_per_second}"
    )

    # Verify sliding window invariants on admitted timestamps
    if admitted_timestamps:
        check_sliding_window_invariants(
            admitted_timestamps, max_per_second, max_per_minute
        )


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    num_attempts=st.integers(min_value=1, max_value=40),
)
async def test_rate_limiter_per_minute_enforcement(num_attempts: int):
    """Property 25: Rate Limiter Enforcement - per-minute window.

    For any number of request attempts with a low per-minute limit, no more
    than max_per_minute are admitted within the 60-second window.

    Feature: f1-dashboard, Property 25: Rate Limiter Enforcement
    **Validates: Requirements 23.6, 23.7**
    """
    # Use a high per-second but low per-minute to focus on minute enforcement
    max_per_second = 100
    max_per_minute = 5
    limiter = RateLimiter(
        max_per_second=max_per_second,
        max_per_minute=max_per_minute,
        tier="free",
    )

    admitted_timestamps: list[float] = []

    for _ in range(num_attempts):
        acquired = await limiter.acquire()
        if acquired:
            admitted_timestamps.append(time.monotonic())

    # The admitted requests must respect the per-minute limit
    assert len(admitted_timestamps) <= max_per_minute, (
        f"Admitted {len(admitted_timestamps)} requests, "
        f"but max_per_minute is {max_per_minute}"
    )

    # Verify sliding window invariants on admitted timestamps
    if admitted_timestamps:
        check_sliding_window_invariants(
            admitted_timestamps, max_per_second, max_per_minute
        )


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    request_count=st.integers(min_value=1, max_value=6),
)
async def test_wait_and_execute_respects_rate_limits(request_count: int):
    """Property 25: Rate Limiter Enforcement - wait_and_execute invariant.

    For any sequence of requests executed through wait_and_execute(), all
    resulting timestamps satisfy the sliding window constraints.

    Feature: f1-dashboard, Property 25: Rate Limiter Enforcement
    **Validates: Requirements 23.6, 23.7**
    """
    max_per_second = 3
    max_per_minute = 30
    limiter = RateLimiter(
        max_per_second=max_per_second,
        max_per_minute=max_per_minute,
        tier="free",
    )

    execution_timestamps: list[float] = []

    async def tracked_request():
        ts = time.monotonic()
        execution_timestamps.append(ts)
        return ts

    # Execute all requests sequentially through wait_and_execute
    for _ in range(request_count):
        await limiter.wait_and_execute(tracked_request)

    # All requests should have completed
    assert len(execution_timestamps) == request_count

    # Verify the sliding window invariants hold for actual execution timestamps
    check_sliding_window_invariants(
        execution_timestamps, max_per_second, max_per_minute
    )


@pytest.mark.asyncio
@settings(
    max_examples=100,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    num_requests=st.integers(min_value=1, max_value=15),
)
async def test_paid_tier_bypasses_rate_limits(num_requests: int):
    """Property 25: Rate Limiter Enforcement - paid tier bypass.

    For any sequence of requests under paid tier, all requests execute without
    rate limit constraints (no waiting, no window enforcement).

    Feature: f1-dashboard, Property 25: Rate Limiter Enforcement
    **Validates: Requirements 23.6, 23.7**
    """
    # Very restrictive limits that would block free tier immediately
    limiter = RateLimiter(
        max_per_second=1,
        max_per_minute=2,
        tier="paid",
    )

    execution_timestamps: list[float] = []

    async def tracked_request():
        ts = time.monotonic()
        execution_timestamps.append(ts)
        return ts

    # Execute all concurrently - paid tier should not block
    tasks = [
        limiter.wait_and_execute(tracked_request)
        for _ in range(num_requests)
    ]
    await asyncio.gather(*tasks)

    # All requests should have executed
    assert len(execution_timestamps) == num_requests

    # For paid tier, all requests should execute nearly instantly
    if len(execution_timestamps) > 1:
        total_duration = max(execution_timestamps) - min(execution_timestamps)
        # With paid tier, even 15 requests should complete very quickly
        # since there's no rate limiting delay
        assert total_duration < 1.0, (
            f"Paid tier took {total_duration:.2f}s for {num_requests} requests - "
            f"rate limiting should be bypassed"
        )
