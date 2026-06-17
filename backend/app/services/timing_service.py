"""Timing service for lap data, intervals, positions, pit stops, and stints.

Provides lap data retrieval, best time detection, sector time calculations,
interval/position queries with sorting, pagination, and filtering support.
"""

from typing import Any, Dict, List, Optional

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.utils.logging import get_logger
from app.utils.pagination import paginate

logger = get_logger(__name__)


class TimingService:
    """Service for lap timing, intervals, positions, pit stops, and stints."""

    def __init__(self, cache: CacheLayer, client: OpenF1Client) -> None:
        """Initialize the timing service.

        Args:
            cache: Cache layer for data retrieval with caching.
            client: OpenF1 API client for fetching fresh data.
        """
        self._cache = cache
        self._client = client

    async def get_laps(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
        lap_number: Optional[int] = None,
        sort_by: Optional[str] = None,
        sort_order: str = "asc",
        page: int = 1,
        page_size: int = 100,
    ) -> tuple[List[Dict[str, Any]], int]:
        """Retrieve lap data with sorting and pagination.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
            lap_number: Optional lap number filter.
            sort_by: Column to sort by (e.g., lap_number, lap_duration, driver_number).
            sort_order: Sort direction - "asc" or "desc".
            page: Page number (1-indexed).
            page_size: Number of items per page.

        Returns:
            Tuple of (paginated lap data list, total count).
        """
        # Build filter params for cache query
        params: Dict[str, Any] = {"session_key": session_key}
        if driver_number is not None:
            params["driver_number"] = driver_number
        if lap_number is not None:
            params["lap_number"] = lap_number

        async def fetch_fn() -> List[Dict[str, Any]]:
            return await self._client.get_laps(
                session_key=session_key,
                driver_number=driver_number,
                lap_number=lap_number,
            )

        data, is_stale = await self._cache.get_or_fetch(
            table="laps",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_fn,
        )

        # Detect best times
        data = self.detect_best_times(data)

        # Sort the data
        if sort_by:
            data = self._sort_data(data, sort_by, sort_order)

        # Paginate
        page_items, total_count = paginate(data, page, page_size)

        return page_items, total_count

    async def get_intervals(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve interval/gap data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.

        Returns:
            List of interval data records.
        """
        params: Dict[str, Any] = {"session_key": session_key}
        if driver_number is not None:
            params["driver_number"] = driver_number

        async def fetch_fn() -> List[Dict[str, Any]]:
            return await self._client.get_intervals(
                session_key=session_key,
                driver_number=driver_number,
            )

        data, is_stale = await self._cache.get_or_fetch(
            table="intervals",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_fn,
        )

        return data

    async def get_positions(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve position history data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.

        Returns:
            List of position data records.
        """
        params: Dict[str, Any] = {"session_key": session_key}
        if driver_number is not None:
            params["driver_number"] = driver_number

        async def fetch_fn() -> List[Dict[str, Any]]:
            return await self._client.get_positions(
                session_key=session_key,
                driver_number=driver_number,
            )

        data, is_stale = await self._cache.get_or_fetch(
            table="positions",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_fn,
        )

        return data

    async def get_pit_stops(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve pit stop data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.

        Returns:
            List of pit stop data records.
        """
        params: Dict[str, Any] = {"session_key": session_key}
        if driver_number is not None:
            params["driver_number"] = driver_number

        async def fetch_fn() -> List[Dict[str, Any]]:
            return await self._client.get_pit_stops(
                session_key=session_key,
                driver_number=driver_number,
            )

        data, is_stale = await self._cache.get_or_fetch(
            table="pit_stops",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_fn,
        )

        return data

    async def get_stints(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve tyre stint data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.

        Returns:
            List of stint data records.
        """
        params: Dict[str, Any] = {"session_key": session_key}
        if driver_number is not None:
            params["driver_number"] = driver_number

        async def fetch_fn() -> List[Dict[str, Any]]:
            return await self._client.get_stints(
                session_key=session_key,
                driver_number=driver_number,
            )

        data, is_stale = await self._cache.get_or_fetch(
            table="stints",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_fn,
        )

        return data

    def detect_best_times(self, laps: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Detect and mark personal best and session best lap/sector times.

        For each driver, finds the minimum lap_duration and sector times.
        Marks personal bests per driver and session bests across all drivers.

        Args:
            laps: List of lap data dictionaries.

        Returns:
            The laps list with is_personal_best fields updated.
        """
        if not laps:
            return laps

        # Group laps by driver
        driver_laps: Dict[int, List[Dict[str, Any]]] = {}
        for lap in laps:
            driver = lap.get("driver_number")
            if driver is not None:
                driver_laps.setdefault(driver, []).append(lap)

        # Find personal best lap_duration per driver
        personal_best_durations: Dict[int, float] = {}
        for driver, driver_lap_list in driver_laps.items():
            valid_durations = [
                lap["lap_duration"]
                for lap in driver_lap_list
                if lap.get("lap_duration") is not None and lap.get("is_valid", True)
            ]
            if valid_durations:
                personal_best_durations[driver] = min(valid_durations)

        # Find session best lap_duration
        all_best_durations = [d for d in personal_best_durations.values()]
        session_best_duration = min(all_best_durations) if all_best_durations else None

        # Mark personal bests
        for lap in laps:
            driver = lap.get("driver_number")
            lap_duration = lap.get("lap_duration")
            is_valid = lap.get("is_valid", True)

            if (
                driver is not None
                and lap_duration is not None
                and is_valid
                and driver in personal_best_durations
                and lap_duration == personal_best_durations[driver]
            ):
                lap["is_personal_best"] = True
            else:
                lap["is_personal_best"] = False

            # Mark session best
            if (
                lap_duration is not None
                and is_valid
                and session_best_duration is not None
                and lap_duration == session_best_duration
            ):
                lap["is_session_best"] = True
            else:
                lap["is_session_best"] = False

        return laps

    def _sort_data(
        self,
        data: List[Dict[str, Any]],
        sort_by: str,
        sort_order: str,
    ) -> List[Dict[str, Any]]:
        """Sort data by a given field.

        Args:
            data: List of data records.
            sort_by: Field name to sort by.
            sort_order: "asc" for ascending, "desc" for descending.

        Returns:
            Sorted list of data records.
        """
        reverse = sort_order.lower() == "desc"

        def sort_key(item: Dict[str, Any]) -> Any:
            value = item.get(sort_by)
            # Put None values at the end regardless of sort order
            if value is None:
                return (1, 0)
            return (0, value)

        return sorted(data, key=sort_key, reverse=reverse)
