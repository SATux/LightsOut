"""Telemetry service for car data retrieval, multi-driver queries, and lap-scoped filtering.

Provides methods to fetch car telemetry and location data through the cache layer,
with support for filtering by driver, lap number, and date ranges.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import Database
from app.utils.logging import get_logger

logger = get_logger(__name__)


class TelemetryService:
    """Service for car telemetry and location data retrieval."""

    def __init__(
        self,
        db: Database,
        cache: CacheLayer,
        client: OpenF1Client,
    ) -> None:
        """Initialize the telemetry service.

        Args:
            db: Database instance for direct queries.
            cache: Cache layer for cached data access.
            client: OpenF1 HTTP client for API requests.
        """
        self._db = db
        self._cache = cache
        self._client = client

    async def _get_lap_time_range(
        self, session_key: int, driver_number: int, lap_number: int
    ) -> Optional[Dict[str, str]]:
        """Get the start and end timestamps for a specific lap.

        Fetches lap data from cache/API and determines the time window
        for the given lap based on the lap's date_start and the next lap's
        date_start (or uses lap_duration to estimate end time).

        Args:
            session_key: The session identifier.
            driver_number: The driver number.
            lap_number: The lap number to get time range for.

        Returns:
            Dict with 'date_start' and 'date_end' keys, or None if lap not found.
        """
        # Fetch laps for this driver to find the target lap
        params: Dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
        }

        async def fetch_laps() -> List[Dict[str, Any]]:
            return await self._client.get_laps(
                session_key=session_key,
                driver_number=driver_number,
            )

        laps_data, _ = await self._cache.get_or_fetch(
            table="laps",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_laps,
        )

        # Find the target lap
        target_lap = None
        next_lap = None
        for lap in laps_data:
            if lap.get("lap_number") == lap_number:
                target_lap = lap
            elif lap.get("lap_number") == lap_number + 1:
                next_lap = lap

        if target_lap is None or not target_lap.get("date_start"):
            return None

        date_start = target_lap["date_start"]

        # Determine end time: use next lap's start, or estimate from duration
        if next_lap and next_lap.get("date_start"):
            date_end = next_lap["date_start"]
        elif target_lap.get("lap_duration"):
            # Estimate end time from lap duration
            try:
                start_dt = datetime.fromisoformat(date_start)
                if start_dt.tzinfo is None:
                    start_dt = start_dt.replace(tzinfo=timezone.utc)
                from datetime import timedelta

                end_dt = start_dt + timedelta(seconds=target_lap["lap_duration"])
                date_end = end_dt.isoformat()
            except (ValueError, TypeError):
                return None
        else:
            return None

        return {"date_start": date_start, "date_end": date_end}

    async def get_car_data(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
        lap_number: Optional[int] = None,
        date_gt: Optional[str] = None,
        date_lt: Optional[str] = None,
    ) -> tuple[List[Dict[str, Any]], bool]:
        """Retrieve car telemetry data with optional filtering.

        Supports filtering by driver number, lap number (time-scoped),
        and explicit date range. When lap_number is specified, it
        overrides date_gt/date_lt with the lap's time boundaries.

        Args:
            session_key: The session identifier (required).
            driver_number: Optional driver number filter.
            lap_number: Optional lap number for lap-scoped filtering.
            date_gt: Optional date filter (records after this timestamp).
            date_lt: Optional date filter (records before this timestamp).

        Returns:
            Tuple of (data list, is_stale boolean).
        """
        # If lap_number is provided and we have a driver, resolve time range
        if lap_number is not None and driver_number is not None:
            time_range = await self._get_lap_time_range(
                session_key, driver_number, lap_number
            )
            if time_range:
                date_gt = time_range["date_start"]
                date_lt = time_range["date_end"]
            else:
                logger.warning(
                    "lap_time_range_not_found",
                    session_key=session_key,
                    driver_number=driver_number,
                    lap_number=lap_number,
                )

        # Build cache query params
        params: Dict[str, Any] = {"session_key": session_key}
        if driver_number is not None:
            params["driver_number"] = driver_number

        async def fetch_car_data() -> List[Dict[str, Any]]:
            return await self._client.get_car_data(
                session_key=session_key,
                driver_number=driver_number,
                date_gt=date_gt,
            )

        data, is_stale = await self._cache.get_or_fetch(
            table="car_data",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_car_data,
        )

        # Apply date filtering on cached results
        data = self._apply_date_filters(data, date_gt, date_lt)

        return data, is_stale

    async def get_car_data_multi_driver(
        self,
        session_key: int,
        driver_numbers: List[int],
        lap_number: Optional[int] = None,
        date_gt: Optional[str] = None,
        date_lt: Optional[str] = None,
    ) -> tuple[List[Dict[str, Any]], bool]:
        """Retrieve car telemetry data for multiple drivers.

        Fetches data for each driver and combines the results.

        Args:
            session_key: The session identifier.
            driver_numbers: List of driver numbers to query.
            lap_number: Optional lap number for lap-scoped filtering.
            date_gt: Optional date filter (records after this timestamp).
            date_lt: Optional date filter (records before this timestamp).

        Returns:
            Tuple of (combined data list, is_stale boolean).
        """
        all_data: List[Dict[str, Any]] = []
        any_stale = False

        for driver_num in driver_numbers:
            data, is_stale = await self.get_car_data(
                session_key=session_key,
                driver_number=driver_num,
                lap_number=lap_number,
                date_gt=date_gt,
                date_lt=date_lt,
            )
            all_data.extend(data)
            if is_stale:
                any_stale = True

        return all_data, any_stale

    async def get_location(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
        date_gt: Optional[str] = None,
        date_lt: Optional[str] = None,
    ) -> tuple[List[Dict[str, Any]], bool]:
        """Retrieve car position coordinates.

        Args:
            session_key: The session identifier (required).
            driver_number: Optional driver number filter.
            date_gt: Optional date filter (records after this timestamp).
            date_lt: Optional date filter (records before this timestamp).

        Returns:
            Tuple of (data list, is_stale boolean).
        """
        params: Dict[str, Any] = {"session_key": session_key}
        if driver_number is not None:
            params["driver_number"] = driver_number

        async def fetch_location() -> List[Dict[str, Any]]:
            return await self._client.get_location(
                session_key=session_key,
                driver_number=driver_number,
                date_gt=date_gt,
            )

        data, is_stale = await self._cache.get_or_fetch(
            table="location",
            session_key=session_key,
            params=params,
            fetch_fn=fetch_location,
        )

        # Apply date filtering on cached results
        data = self._apply_date_filters(data, date_gt, date_lt)

        return data, is_stale

    async def get_location_multi_driver(
        self,
        session_key: int,
        driver_numbers: List[int],
        date_gt: Optional[str] = None,
        date_lt: Optional[str] = None,
    ) -> tuple[List[Dict[str, Any]], bool]:
        """Retrieve car position coordinates for multiple drivers.

        Args:
            session_key: The session identifier.
            driver_numbers: List of driver numbers to query.
            date_gt: Optional date filter (records after this timestamp).
            date_lt: Optional date filter (records before this timestamp).

        Returns:
            Tuple of (combined data list, is_stale boolean).
        """
        all_data: List[Dict[str, Any]] = []
        any_stale = False

        for driver_num in driver_numbers:
            data, is_stale = await self.get_location(
                session_key=session_key,
                driver_number=driver_num,
                date_gt=date_gt,
                date_lt=date_lt,
            )
            all_data.extend(data)
            if is_stale:
                any_stale = True

        return all_data, any_stale

    def _apply_date_filters(
        self,
        data: List[Dict[str, Any]],
        date_gt: Optional[str] = None,
        date_lt: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Apply date range filtering on a list of data records.

        Filters records to include only those with a 'date' field within
        the specified range (exclusive bounds).

        Args:
            data: List of data records.
            date_gt: Include records with date strictly greater than this.
            date_lt: Include records with date strictly less than this.

        Returns:
            Filtered list of records.
        """
        if not date_gt and not date_lt:
            return data

        filtered: List[Dict[str, Any]] = []
        for record in data:
            record_date = record.get("date")
            if record_date is None:
                continue

            # Ensure consistent string comparison
            if date_gt and record_date <= date_gt:
                continue
            if date_lt and record_date >= date_lt:
                continue

            filtered.append(record)

        return filtered
