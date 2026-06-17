"""TTL-based cache layer backed by SQLite.

Provides intelligent caching with configurable TTLs:
- Live data: short TTL (default 10s)
- Historical data: long TTL (default 24h)
- Completed sessions: permanent (no expiry)

Integrates with resilience patterns:
- Circuit breaker per data type (5 failures → 60s cooldown)
- Graceful degradation (each data type fails independently)
- Pass-through mode when SQLite is unavailable
- Stale data always preferred over error responses
"""

from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple

from app.config import Settings, get_settings
from app.data.repository import Database
from app.utils.logging import get_logger
from app.utils.resilience import (
    DatabasePassThrough,
    GracefulDegradation,
    get_db_pass_through,
    get_graceful_degradation,
)

logger = get_logger(__name__)


class CacheLayer:
    """TTL-based cache backed by SQLite.

    - Live data: short TTL (default 10s)
    - Historical data: long TTL (default 24h)
    - Completed sessions: permanent (no expiry)
    """

    def __init__(
        self,
        db: Database,
        settings: Optional[Settings] = None,
        degradation: Optional[GracefulDegradation] = None,
        db_pass_through: Optional[DatabasePassThrough] = None,
    ) -> None:
        """Initialize the cache layer.

        Args:
            db: Database instance for storage operations.
            settings: Application settings with TTL values.
            degradation: GracefulDegradation instance for circuit breaker per data type.
            db_pass_through: DatabasePassThrough instance for SQLite unavailability handling.
        """
        self._db = db
        self._settings = settings or get_settings()
        self._ttl_live = self._settings.CACHE_TTL_LIVE
        self._ttl_historical = self._settings.CACHE_TTL_HISTORICAL
        self._degradation = degradation or get_graceful_degradation()
        self._db_pass_through = db_pass_through or get_db_pass_through()

    def _now_utc(self) -> datetime:
        """Return current UTC time."""
        return datetime.now(timezone.utc)

    def _parse_timestamp(self, ts: str) -> datetime:
        """Parse an ISO timestamp string to a timezone-aware datetime."""
        dt = datetime.fromisoformat(ts)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt

    async def _get_cache_metadata(
        self, table: str, session_key: int
    ) -> Optional[Dict[str, Any]]:
        """Retrieve cache metadata for a table/session combination.

        Args:
            table: The data table name.
            session_key: The session identifier.

        Returns:
            Cache metadata dict or None if not found.
        """
        rows = await self._db.query(
            "cache_metadata",
            filters={"table_name": table, "session_key": session_key},
        )
        return rows[0] if rows else None

    async def _upsert_cache_metadata(
        self, table: str, session_key: int, ttl_seconds: int, is_complete: bool = False
    ) -> None:
        """Insert or update cache metadata for a table/session combination.

        Args:
            table: The data table name.
            session_key: The session identifier.
            ttl_seconds: The TTL in seconds for this cache entry.
            is_complete: Whether the session is marked complete.
        """
        now_str = self._now_utc().isoformat()
        conn = await self._db.connect()
        await conn.execute(
            """
            INSERT INTO cache_metadata (table_name, session_key, last_fetched, ttl_seconds, is_complete)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(table_name, session_key) DO UPDATE SET
                last_fetched = excluded.last_fetched,
                ttl_seconds = excluded.ttl_seconds,
                is_complete = excluded.is_complete
            """,
            (table, session_key, now_str, ttl_seconds, is_complete),
        )
        await conn.commit()

    async def _is_session_complete(self, session_key: int) -> bool:
        """Check if a session is marked as complete in the sessions table.

        Args:
            session_key: The session identifier.

        Returns:
            True if the session is complete.
        """
        rows = await self._db.query(
            "sessions", filters={"session_key": session_key}
        )
        if rows:
            return bool(rows[0].get("is_complete", False))
        return False

    def _get_ttl(self, is_complete: bool) -> int:
        """Determine the appropriate TTL based on session status.

        Args:
            is_complete: Whether the session is complete.

        Returns:
            TTL in seconds. Returns -1 for permanent (completed sessions).
        """
        if is_complete:
            return -1  # Permanent, never expires
        # For non-complete sessions, use live TTL (short)
        # The distinction between live and historical is based on session completeness
        return self._ttl_live

    def _is_cache_fresh(self, metadata: Dict[str, Any]) -> bool:
        """Determine if cached data is still fresh based on TTL.

        Args:
            metadata: Cache metadata dict with last_fetched, ttl_seconds, is_complete.

        Returns:
            True if cache is still fresh.
        """
        # Completed sessions never expire
        if metadata.get("is_complete"):
            return True

        ttl_seconds = metadata["ttl_seconds"]
        # TTL of -1 means permanent
        if ttl_seconds < 0:
            return True

        last_fetched = self._parse_timestamp(metadata["last_fetched"])
        now = self._now_utc()
        elapsed = (now - last_fetched).total_seconds()
        return elapsed < ttl_seconds

    async def get_or_fetch(
        self,
        table: str,
        session_key: int,
        params: Dict[str, Any],
        fetch_fn: Callable[[], Any],
    ) -> Tuple[List[Dict[str, Any]], bool]:
        """Get data from cache or fetch from the API with resilience patterns.

        Integrates circuit breaker (per data type), graceful degradation,
        pass-through mode, and stale-data-over-errors preference.

        Returns (data, is_stale).
        - If cache hit and fresh: return cached data, is_stale=False.
        - If cache hit but expired: try fetch_fn() via circuit breaker.
          On success: update cache, return (data, False).
          On failure: return (stale_data, True) — stale over errors.
        - If pass-through mode (SQLite unavailable): fetch directly from API.
        - If circuit is open for this data type: return stale data immediately.
        - If no cache and fetch fails: return ([], True).

        Args:
            table: The data table name to query/store.
            session_key: The session identifier.
            params: Filter parameters for querying cached data.
            fetch_fn: Async callable that fetches fresh data from the API.

        Returns:
            Tuple of (data list, is_stale boolean).
        """
        # Pass-through mode: SQLite unavailable, fetch directly from API
        if self._db_pass_through.is_pass_through:
            return await self._handle_pass_through(table, session_key, fetch_fn)

        # Try to read from cache (handle DB failures gracefully)
        metadata = None
        cached_data: Optional[List[Dict[str, Any]]] = None
        try:
            metadata = await self._get_cache_metadata(table, session_key)
        except Exception as db_err:
            logger.error(
                "db_read_failed",
                table=table,
                session_key=session_key,
                error=str(db_err),
            )
            self._db_pass_through.activate_pass_through(
                reason=f"Failed to read cache metadata: {db_err}"
            )
            return await self._handle_pass_through(table, session_key, fetch_fn)

        if metadata is not None:
            # Cache entry exists - try reading cached data
            try:
                cached_data = await self._db.query(table, filters=params)
            except Exception as db_err:
                logger.error(
                    "db_query_failed",
                    table=table,
                    session_key=session_key,
                    error=str(db_err),
                )
                self._db_pass_through.activate_pass_through(
                    reason=f"Failed to query cached data: {db_err}"
                )
                return await self._handle_pass_through(table, session_key, fetch_fn)

            if self._is_cache_fresh(metadata):
                # Cache hit and fresh - serve from cache
                logger.debug(
                    "cache_hit_fresh",
                    table=table,
                    session_key=session_key,
                )
                return cached_data, False
            else:
                # Cache exists but expired - use circuit breaker for fetch
                async def do_fetch():
                    fresh_data = await fetch_fn()
                    await self._store_data(table, session_key, fresh_data)
                    return await self._db.query(table, filters=params)

                async def get_stale():
                    return cached_data

                result, is_stale = await self._degradation.execute_with_fallback(
                    data_type=table,
                    fetch_fn=do_fetch,
                    fallback_fn=get_stale,
                )

                if is_stale:
                    logger.info(
                        "stale_data_preferred_over_error",
                        table=table,
                        session_key=session_key,
                    )

                return result, is_stale
        else:
            # No cache at all - must fetch via circuit breaker
            async def do_initial_fetch():
                fresh_data = await fetch_fn()
                await self._store_data(table, session_key, fresh_data)
                return await self._db.query(table, filters=params)

            result, is_stale = await self._degradation.execute_with_fallback(
                data_type=table,
                fetch_fn=do_initial_fetch,
                fallback_fn=None,
            )

            if is_stale:
                logger.warning(
                    "no_cache_fetch_failed",
                    table=table,
                    session_key=session_key,
                )

            return result, is_stale

    async def _handle_pass_through(
        self,
        table: str,
        session_key: int,
        fetch_fn: Callable[[], Any],
    ) -> Tuple[List[Dict[str, Any]], bool]:
        """Handle a request in pass-through mode (SQLite unavailable).

        Fetches data directly from the OpenF1 API without caching.
        Uses the per-data-type circuit breaker.

        Args:
            table: The data table name (used for circuit breaker identity).
            session_key: The session identifier.
            fetch_fn: Async callable that fetches fresh data from the API.

        Returns:
            Tuple of (data list, is_stale boolean).
        """
        logger.debug(
            "pass_through_fetch",
            table=table,
            session_key=session_key,
        )

        async def do_fetch():
            return await fetch_fn()

        result, is_stale = await self._degradation.execute_with_fallback(
            data_type=table,
            fetch_fn=do_fetch,
            fallback_fn=None,
        )

        # Periodically check if DB is available again
        if self._db_pass_through.should_recheck_db():
            await self._try_restore_db()

        return result, is_stale

    async def _try_restore_db(self) -> None:
        """Attempt to restore database connectivity.

        If the database is reachable, deactivates pass-through mode.
        """
        self._db_pass_through.mark_recheck()
        try:
            conn = await self._db.connect()
            await conn.execute("SELECT 1")
            self._db_pass_through.deactivate_pass_through()
            logger.info("database_connectivity_restored")
        except Exception as e:
            logger.warning(
                "database_still_unavailable",
                error=str(e),
            )

    async def _store_data(
        self, table: str, session_key: int, data: List[Dict[str, Any]]
    ) -> None:
        """Store fetched data in the database and update cache metadata.

        If the database write fails (e.g., SQLite corrupted), activates
        pass-through mode but does not propagate the error since the data
        was already fetched successfully.

        Args:
            table: The data table name.
            session_key: The session identifier.
            data: List of data records to store.
        """
        try:
            if data:
                await self._db.bulk_insert(table, data)

            is_complete = await self._is_session_complete(session_key)
            ttl = self._get_ttl(is_complete)
            await self._upsert_cache_metadata(table, session_key, ttl, is_complete)
        except Exception as e:
            logger.error(
                "store_data_failed",
                table=table,
                session_key=session_key,
                error=str(e),
            )
            self._db_pass_through.activate_pass_through(
                reason=f"Failed to store data: {e}"
            )

    async def invalidate(self, table: str, session_key: int) -> None:
        """Remove cache metadata entry for a table/session, forcing re-fetch on next request.

        Args:
            table: The data table name.
            session_key: The session identifier.
        """
        await self._db.delete(
            "cache_metadata",
            filters={"table_name": table, "session_key": session_key},
        )
        logger.info(
            "cache_invalidated",
            table=table,
            session_key=session_key,
        )

    async def mark_complete(self, session_key: int) -> None:
        """Mark a session as complete, making all its cache entries permanent.

        Updates the sessions table and all cache_metadata entries for this session
        to have permanent TTL (no expiry).

        Args:
            session_key: The session identifier.
        """
        conn = await self._db.connect()

        # Update the sessions table
        await conn.execute(
            "UPDATE sessions SET is_complete = TRUE, status = 'completed' WHERE session_key = ?",
            (session_key,),
        )

        # Update all cache metadata entries for this session to permanent
        await conn.execute(
            "UPDATE cache_metadata SET is_complete = TRUE, ttl_seconds = -1 WHERE session_key = ?",
            (session_key,),
        )

        await conn.commit()
        logger.info("session_marked_complete", session_key=session_key)
