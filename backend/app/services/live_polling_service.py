"""Live polling service for real-time session data from OpenF1 API.

Provides a background asyncio task that polls the OpenF1 API at a configurable
interval during live sessions, tracks deltas per data type, manages session
state transitions, and serves incremental updates to clients.

Integrates graceful degradation: each data type is polled independently
and failures in one do not prevent polling of others.
"""

import asyncio
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.config import Settings, get_settings
from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import Database
from app.utils.logging import get_logger
from app.utils.resilience import GracefulDegradation, get_graceful_degradation

logger = get_logger(__name__)

# Data types tracked by the polling service
DATA_TYPES = [
    "car_data",
    "laps",
    "positions",
    "intervals",
    "weather",
    "race_control",
    "team_radio",
    "location",
]


class LivePollingService:
    """Background polling service for live F1 session data.

    Polls the OpenF1 API at a configurable interval, tracks last-fetched
    timestamps per data type for delta queries, stores polled data in the
    cache layer, and provides incremental updates since a given timestamp.
    """

    def __init__(
        self,
        db: Database,
        client: OpenF1Client,
        cache: CacheLayer,
        settings: Optional[Settings] = None,
        degradation: Optional[GracefulDegradation] = None,
    ) -> None:
        """Initialize the live polling service.

        Args:
            db: Database instance for storage operations.
            client: OpenF1 HTTP client for fetching data.
            cache: Cache layer for storing polled data.
            settings: Application settings with polling interval.
            degradation: GracefulDegradation instance for per-data-type resilience.
        """
        self._db = db
        self._client = client
        self._cache = cache
        self._settings = settings or get_settings()
        self._polling_interval = self._settings.POLLING_INTERVAL
        self._degradation = degradation or get_graceful_degradation()

        # State
        self._session_key: Optional[int] = None
        self._is_polling = False
        self._task: Optional[asyncio.Task] = None
        self._session_status: str = "inactive"  # inactive, live, completed
        self._current_lap: Optional[int] = None
        self._session_start_time: Optional[datetime] = None

        # Last poll timestamps per data type for delta tracking
        self._last_poll_timestamps: Dict[str, Optional[str]] = {
            dt: None for dt in DATA_TYPES
        }

    @property
    def is_polling(self) -> bool:
        """Whether the polling task is currently active."""
        return self._is_polling

    @property
    def session_key(self) -> Optional[int]:
        """The currently tracked session key."""
        return self._session_key

    @property
    def session_status(self) -> str:
        """Current session status: inactive, live, or completed."""
        return self._session_status

    async def start_polling(self, session_key: int) -> None:
        """Start the background polling task for a given session.

        If already polling a different session, stops the current one first.

        Args:
            session_key: The session key to poll data for.
        """
        if self._is_polling:
            if self._session_key == session_key:
                logger.info("polling_already_active", session_key=session_key)
                return
            await self.stop_polling()

        self._session_key = session_key
        self._is_polling = True
        self._session_status = "live"
        self._session_start_time = datetime.now(timezone.utc)
        self._last_poll_timestamps = {dt: None for dt in DATA_TYPES}

        self._task = asyncio.create_task(self._poll_loop())
        logger.info(
            "polling_started",
            session_key=session_key,
            interval=self._polling_interval,
        )

    async def stop_polling(self) -> None:
        """Stop the background polling task."""
        self._is_polling = False
        if self._task is not None and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

        logger.info("polling_stopped", session_key=self._session_key)

    async def _poll_loop(self) -> None:
        """Main polling loop that runs as a background asyncio task.

        Polls all data types, storing results via the cache layer.
        Detects session end and transitions state accordingly.
        """
        while self._is_polling:
            try:
                await self._poll_all_data_types()
                await self._check_session_end()
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(
                    "polling_error",
                    session_key=self._session_key,
                    error=str(e),
                )

            # Wait for next polling interval
            try:
                await asyncio.sleep(self._polling_interval)
            except asyncio.CancelledError:
                break

    async def _poll_all_data_types(self) -> None:
        """Poll all data types from the OpenF1 API with delta tracking."""
        if self._session_key is None:
            return

        session_key = self._session_key

        # Poll car_data
        await self._poll_data_type(
            "car_data",
            lambda date_gt: self._client.get_car_data(
                session_key=session_key, date_gt=date_gt
            ),
        )

        # Poll laps
        await self._poll_data_type(
            "laps",
            lambda date_gt: self._client.get_laps(session_key=session_key),
        )

        # Poll positions
        await self._poll_data_type(
            "positions",
            lambda date_gt: self._client.get_positions(session_key=session_key),
        )

        # Poll intervals
        await self._poll_data_type(
            "intervals",
            lambda date_gt: self._client.get_intervals(session_key=session_key),
        )

        # Poll weather
        await self._poll_data_type(
            "weather",
            lambda date_gt: self._client.get_weather(
                session_key=session_key, date_gt=date_gt
            ),
        )

        # Poll race_control
        await self._poll_data_type(
            "race_control",
            lambda date_gt: self._client.get_race_control(session_key=session_key),
        )

        # Poll team_radio
        await self._poll_data_type(
            "team_radio",
            lambda date_gt: self._client.get_team_radio(session_key=session_key),
        )

        # Poll location
        await self._poll_data_type(
            "location",
            lambda date_gt: self._client.get_location(
                session_key=session_key, date_gt=date_gt
            ),
        )

    async def _poll_data_type(
        self,
        data_type: str,
        fetch_fn,
    ) -> None:
        """Poll a single data type with delta tracking and circuit breaker.

        Only fetches records newer than the last poll timestamp.
        Uses per-data-type circuit breaker so failures in one type
        don't block others (graceful degradation).

        Args:
            data_type: The name of the data type (e.g., "car_data").
            fetch_fn: Callable that accepts a date_gt parameter and returns data.
        """
        date_gt = self._last_poll_timestamps.get(data_type)

        async def do_fetch():
            return await fetch_fn(date_gt)

        result, is_stale = await self._degradation.execute_with_fallback(
            data_type=f"poll_{data_type}",
            fetch_fn=do_fetch,
            fallback_fn=None,
        )

        if is_stale:
            # Circuit was open or fetch failed - skip this cycle for this type
            logger.debug(
                "poll_skipped_circuit_open",
                data_type=data_type,
                session_key=self._session_key,
            )
            return

        data = result
        if data:
            try:
                # Store polled data in the database
                await self._db.bulk_insert(data_type, data)
            except Exception as db_err:
                logger.warning(
                    "poll_store_failed",
                    data_type=data_type,
                    session_key=self._session_key,
                    error=str(db_err),
                )
                return

            # Update last poll timestamp from the most recent record
            latest_date = self._extract_latest_date(data)
            if latest_date:
                self._last_poll_timestamps[data_type] = latest_date

            # Update current lap from laps data
            if data_type == "laps":
                self._update_current_lap(data)

            logger.debug(
                "poll_data_received",
                data_type=data_type,
                count=len(data),
                session_key=self._session_key,
            )

    def _extract_latest_date(self, data: List[Dict[str, Any]]) -> Optional[str]:
        """Extract the latest date value from a list of records.

        Looks for a 'date' field in each record and returns the maximum.

        Args:
            data: List of data records.

        Returns:
            ISO timestamp string of the latest date, or None.
        """
        dates = []
        for record in data:
            date_val = record.get("date")
            if date_val:
                dates.append(str(date_val))

        if dates:
            return max(dates)
        return None

    def _update_current_lap(self, laps_data: List[Dict[str, Any]]) -> None:
        """Update the current lap number from laps data.

        Args:
            laps_data: List of lap records.
        """
        max_lap = 0
        for lap in laps_data:
            lap_num = lap.get("lap_number")
            if lap_num is not None and lap_num > max_lap:
                max_lap = lap_num
        if max_lap > 0:
            self._current_lap = max_lap

    async def _check_session_end(self) -> None:
        """Check if the live session has ended and transition state.

        Queries the sessions endpoint to check session status. If the session
        is completed, stops polling and marks the session as completed.
        """
        if self._session_key is None:
            return

        try:
            sessions = await self._client.get_sessions(session_key=self._session_key)
            if sessions:
                session = sessions[0]
                status = (session.get("status") or "").lower()
                if status in ("finished", "finalised", "completed"):
                    logger.info(
                        "session_ended_detected",
                        session_key=self._session_key,
                    )
                    self._session_status = "completed"
                    await self._cache.mark_complete(self._session_key)
                    await self.stop_polling()
        except Exception as e:
            logger.warning(
                "session_end_check_error",
                session_key=self._session_key,
                error=str(e),
            )

    async def get_updates_since(
        self, since: datetime
    ) -> Dict[str, Any]:
        """Get all data newer than the given timestamp.

        Queries the database for records with a date field greater than
        the provided timestamp across all tracked data types.

        Args:
            since: UTC datetime; only records after this time are returned.

        Returns:
            Dictionary matching the LiveUpdateResponse schema with delta data
            for all data types, session status, current lap, and elapsed time.
        """
        since_str = since.isoformat()
        result: Dict[str, Any] = {}

        for data_type in DATA_TYPES:
            records = await self._query_since(data_type, since_str)
            result[data_type] = records

        # Add session metadata
        result["session_status"] = self._session_status
        result["current_lap"] = self._current_lap
        result["elapsed_time"] = self._get_elapsed_time()

        return result

    async def _query_since(
        self, data_type: str, since_str: str
    ) -> List[Dict[str, Any]]:
        """Query records from a data type table newer than the given timestamp.

        Args:
            data_type: The table/data type to query.
            since_str: ISO timestamp string to filter by.

        Returns:
            List of records with date > since_str.
        """
        try:
            sql = f"SELECT * FROM {data_type} WHERE date > ? ORDER BY date ASC"
            records = await self._db.query_raw(sql, (since_str,))
            return records
        except Exception as e:
            logger.warning(
                "query_since_error",
                data_type=data_type,
                since=since_str,
                error=str(e),
            )
            return []

    def _get_elapsed_time(self) -> Optional[str]:
        """Calculate the elapsed time since polling started.

        Returns:
            Elapsed time as an ISO duration string (e.g., "PT1H23M45S"), or None.
        """
        if self._session_start_time is None:
            return None

        elapsed = datetime.now(timezone.utc) - self._session_start_time
        total_seconds = int(elapsed.total_seconds())
        hours = total_seconds // 3600
        minutes = (total_seconds % 3600) // 60
        seconds = total_seconds % 60

        parts = []
        if hours:
            parts.append(f"{hours}H")
        if minutes:
            parts.append(f"{minutes}M")
        parts.append(f"{seconds}S")

        return "PT" + "".join(parts)


# Module-level singleton
_live_polling_service: Optional[LivePollingService] = None


def get_live_polling_service(
    db: Optional[Database] = None,
    client: Optional[OpenF1Client] = None,
    cache: Optional[CacheLayer] = None,
    settings: Optional[Settings] = None,
) -> LivePollingService:
    """Get or create the module-level LivePollingService singleton.

    Args:
        db: Optional Database instance override.
        client: Optional OpenF1Client instance override.
        cache: Optional CacheLayer instance override.
        settings: Optional Settings instance override.

    Returns:
        The LivePollingService singleton instance.
    """
    global _live_polling_service
    if _live_polling_service is None:
        from app.data.repository import get_database

        _db = db or get_database()
        _client = client or OpenF1Client(settings)
        _cache = cache or CacheLayer(db=_db, settings=settings)
        _live_polling_service = LivePollingService(
            db=_db, client=_client, cache=_cache, settings=settings
        )
    return _live_polling_service


def reset_live_polling_service() -> None:
    """Reset the singleton (useful for testing)."""
    global _live_polling_service
    _live_polling_service = None
