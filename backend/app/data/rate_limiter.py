"""Rate limiter for OpenF1 API using a sliding window algorithm.

Enforces free-tier limits: 3 requests/second, 30 requests/minute.
Paid tier bypasses all rate limiting.
"""

import asyncio
import time
from collections import deque
from typing import Any, Callable, Coroutine, TypeVar

T = TypeVar("T")


class RateLimiter:
    """Sliding window rate limiter for outbound OpenF1 API requests.

    Free tier: max 3 requests per second, max 30 requests per minute.
    Paid tier: no limits applied (all requests proceed immediately).
    """

    def __init__(
        self,
        max_per_second: int = 3,
        max_per_minute: int = 30,
        tier: str = "free",
    ) -> None:
        self.max_per_second = max_per_second
        self.max_per_minute = max_per_minute
        self.tier = tier

        # Sliding window: timestamps of recent requests
        self._timestamps: deque[float] = deque()
        self._lock = asyncio.Lock()

    def _cleanup(self, now: float) -> None:
        """Remove timestamps older than 60 seconds from the window."""
        cutoff = now - 60.0
        while self._timestamps and self._timestamps[0] <= cutoff:
            self._timestamps.popleft()

    def _count_in_last_second(self, now: float) -> int:
        """Count requests in the last 1-second window."""
        cutoff = now - 1.0
        count = 0
        for ts in reversed(self._timestamps):
            if ts > cutoff:
                count += 1
            else:
                break
        return count

    def _count_in_last_minute(self, now: float) -> int:
        """Count requests in the last 60-second window (after cleanup, this is len)."""
        return len(self._timestamps)

    async def acquire(self) -> bool:
        """Check if a request can proceed immediately.

        Returns True if the request is allowed (within both rate limits).
        Returns False if the request would exceed either limit (needs to wait).
        For paid tier, always returns True.
        """
        if self.tier == "paid":
            return True

        async with self._lock:
            now = time.monotonic()
            self._cleanup(now)

            per_second = self._count_in_last_second(now)
            per_minute = self._count_in_last_minute(now)

            if per_second < self.max_per_second and per_minute < self.max_per_minute:
                self._timestamps.append(now)
                return True

            return False

    async def wait_and_execute(
        self, request_fn: Callable[[], Coroutine[Any, Any, T]]
    ) -> T:
        """Wait until rate limit capacity is available, then execute the request.

        Queues the request and waits for the sliding window to have room,
        then calls and returns the result of request_fn().
        """
        if self.tier == "paid":
            return await request_fn()

        while True:
            async with self._lock:
                now = time.monotonic()
                self._cleanup(now)

                per_second = self._count_in_last_second(now)
                per_minute = self._count_in_last_minute(now)

                if per_second < self.max_per_second and per_minute < self.max_per_minute:
                    self._timestamps.append(now)
                    break

                # Calculate wait time based on which limit is hit
                if per_second >= self.max_per_second:
                    # Wait until the oldest request in the last second expires
                    oldest_in_second = None
                    cutoff = now - 1.0
                    for ts in reversed(self._timestamps):
                        if ts > cutoff:
                            oldest_in_second = ts
                        else:
                            break
                    if oldest_in_second is not None:
                        wait_time = oldest_in_second - cutoff + 0.001
                    else:
                        wait_time = 0.05
                elif per_minute >= self.max_per_minute:
                    # Wait until the oldest request in the window expires
                    wait_time = self._timestamps[0] - (now - 60.0) + 0.001
                else:
                    wait_time = 0.05

            await asyncio.sleep(wait_time)

        return await request_fn()
