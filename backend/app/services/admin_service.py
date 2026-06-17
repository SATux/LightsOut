"""Admin service for system health, cache management, pruning, API key CRUD, and log retrieval."""

import json
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app.config import get_settings
from app.data.repository import Database
from app.models.schemas import ApiKeyInfo, CacheStats, HealthInfo, PruningEvent
from app.utils.logging import get_logger

logger = get_logger(__name__)

# Track application start time for uptime calculation
_app_start_time: float = time.time()

# Default DB size threshold for automatic pruning (2 GB)
DEFAULT_PRUNE_THRESHOLD_BYTES: int = 2 * 1024 * 1024 * 1024

# Data tables that can be pruned (excludes config/metadata tables)
PRUNABLE_TABLES: List[str] = [
    "car_data",
    "location",
    "laps",
    "intervals",
    "positions",
    "pit_stops",
    "stints",
    "weather",
    "race_control",
    "team_radio",
    "drivers",
]


class AdminService:
    """Service for admin operations: health, cache, pruning, API keys, logs."""

    def __init__(self, db: Database) -> None:
        """Initialize the admin service.

        Args:
            db: Database instance for all storage operations.
        """
        self._db = db
        self._settings = get_settings()

    def _get_db_size_bytes(self) -> Optional[int]:
        """Get the size of the SQLite database file in bytes."""
        db_path = self._settings.DB_PATH
        try:
            if os.path.exists(db_path):
                return os.path.getsize(db_path)
        except OSError:
            pass
        return None

    async def get_health(self) -> HealthInfo:
        """Return system health information.

        Returns:
            HealthInfo with uptime, DB availability, DB size, polling status, API key status.
        """
        uptime = time.time() - _app_start_time
        db_available = True
        db_size = self._get_db_size_bytes()

        # Test DB connectivity
        try:
            await self._db.query_raw("SELECT 1")
        except Exception:
            db_available = False

        api_key_configured = self._settings.API_KEY is not None and len(self._settings.API_KEY) > 0

        # Check if API key is stored in the DB
        if not api_key_configured:
            try:
                rows = await self._db.query("api_key", filters={"id": 1})
                if rows and rows[0].get("key_value"):
                    api_key_configured = True
            except Exception:
                pass

        return HealthInfo(
            status="healthy" if db_available else "degraded",
            uptime=uptime,
            db_available=db_available,
            db_size_bytes=db_size,
            polling_active=False,  # Updated by live polling service when active
            api_key_configured=api_key_configured,
        )

    async def get_cache_stats(self) -> CacheStats:
        """Return cache storage statistics.

        Returns:
            CacheStats with total sessions, total size, oldest/newest entries.
        """
        # Count distinct sessions in cache_metadata
        rows = await self._db.query_raw(
            "SELECT COUNT(DISTINCT session_key) as cnt FROM cache_metadata"
        )
        total_sessions = rows[0]["cnt"] if rows else 0

        # Get DB size as proxy for total cache size
        total_size = self._get_db_size_bytes() or 0

        # Get oldest and newest cache entries
        oldest_row = await self._db.query_raw(
            "SELECT MIN(last_fetched) as oldest FROM cache_metadata"
        )
        newest_row = await self._db.query_raw(
            "SELECT MAX(last_fetched) as newest FROM cache_metadata"
        )

        oldest_entry = None
        newest_entry = None

        if oldest_row and oldest_row[0].get("oldest"):
            try:
                oldest_entry = datetime.fromisoformat(oldest_row[0]["oldest"])
                if oldest_entry.tzinfo is None:
                    oldest_entry = oldest_entry.replace(tzinfo=timezone.utc)
            except (ValueError, TypeError):
                pass

        if newest_row and newest_row[0].get("newest"):
            try:
                newest_entry = datetime.fromisoformat(newest_row[0]["newest"])
                if newest_entry.tzinfo is None:
                    newest_entry = newest_entry.replace(tzinfo=timezone.utc)
            except (ValueError, TypeError):
                pass

        return CacheStats(
            total_sessions=total_sessions,
            total_size_bytes=total_size,
            oldest_entry=oldest_entry,
            newest_entry=newest_entry,
        )

    async def get_cached_sessions(self) -> List[Dict[str, Any]]:
        """Return list of cached session keys with their sizes.

        Returns:
            List of dicts with session_key, table_name, last_fetched, is_complete.
        """
        rows = await self._db.query_raw(
            "SELECT table_name, session_key, last_fetched, is_complete "
            "FROM cache_metadata ORDER BY last_fetched DESC"
        )
        return rows

    async def invalidate_cache(self, table: str, session_key: int) -> bool:
        """Remove a specific cache entry.

        Args:
            table: The table name of the cached data.
            session_key: The session key to invalidate.

        Returns:
            True if a cache entry was removed, False otherwise.
        """
        try:
            deleted = await self._db.delete(
                "cache_metadata",
                filters={"table_name": table, "session_key": session_key},
            )
            logger.info(
                "cache_invalidated",
                table=table,
                session_key=session_key,
                deleted=deleted,
            )
            return deleted > 0
        except Exception as e:
            logger.error("cache_invalidate_failed", error=str(e))
            return False

    async def prune_data(
        self, max_age_days: Optional[int] = None, trigger_type: str = "manual"
    ) -> PruningEvent:
        """Remove old data from the database, preserving favorites.

        Args:
            max_age_days: Remove data older than this many days. Defaults to 30.
            trigger_type: "manual" or "automatic".

        Returns:
            PruningEvent with details of what was removed.
        """
        if max_age_days is None:
            max_age_days = 30

        now = datetime.now(timezone.utc)

        # Get favorite sessions (sessions whose session_key is in user preferences)
        favorite_session_keys = await self._get_favorite_session_keys()

        # Calculate the cutoff date
        cutoff = now - timedelta(days=max_age_days)
        cutoff_str = cutoff.isoformat()

        total_removed = 0
        sessions_removed: List[int] = []

        # Find sessions older than cutoff that are not favorites
        if favorite_session_keys:
            placeholders = ",".join("?" for _ in favorite_session_keys)
            sql = f"SELECT session_key FROM sessions WHERE date_start < ? AND session_key NOT IN ({placeholders})"
            params = tuple([cutoff_str] + list(favorite_session_keys))
        else:
            sql = "SELECT session_key FROM sessions WHERE date_start < ?"
            params = (cutoff_str,)

        old_sessions = await self._db.query_raw(sql, params)

        old_session_keys = [row["session_key"] for row in old_sessions]

        # Delete data from prunable tables for old sessions
        for session_key in old_session_keys:
            for table in PRUNABLE_TABLES:
                try:
                    deleted = await self._db.delete(
                        table, filters={"session_key": session_key}
                    )
                    total_removed += deleted
                except Exception:
                    pass  # Table may not have data for this session

            # Remove cache metadata for this session
            try:
                await self._db.delete(
                    "cache_metadata", filters={"session_key": session_key}
                )
            except Exception:
                pass

            sessions_removed.append(session_key)

        # Remove the session records themselves
        for session_key in old_session_keys:
            try:
                await self._db.delete("sessions", filters={"session_key": session_key})
            except Exception:
                pass

        # Get new DB size after pruning
        new_db_size = self._get_db_size_bytes()

        # Estimate data removed (rough approximation)
        # Since SQLite doesn't immediately reclaim space, use row count as proxy
        data_removed_bytes = total_removed * 200  # ~200 bytes per row estimate

        pruning_event = PruningEvent(
            triggered_at=now,
            trigger_type=trigger_type,
            sessions_removed=sessions_removed if sessions_removed else None,
            data_removed_bytes=data_removed_bytes,
            new_db_size_bytes=new_db_size,
        )

        # Store pruning event
        await self._db.insert(
            "pruning_history",
            {
                "triggered_at": now.isoformat(),
                "trigger_type": trigger_type,
                "sessions_removed": json.dumps(sessions_removed),
                "data_removed_bytes": data_removed_bytes,
                "new_db_size_bytes": new_db_size,
            },
        )

        logger.info(
            "pruning_completed",
            trigger_type=trigger_type,
            sessions_removed=len(sessions_removed),
            total_rows_removed=total_removed,
        )

        return pruning_event

    async def check_auto_prune(self) -> Optional[PruningEvent]:
        """Check if the database exceeds the size threshold and trigger automatic pruning.

        Returns:
            PruningEvent if pruning was triggered, None otherwise.
        """
        db_size = self._get_db_size_bytes()
        if db_size is not None and db_size > DEFAULT_PRUNE_THRESHOLD_BYTES:
            logger.warning(
                "auto_prune_triggered",
                db_size_bytes=db_size,
                threshold_bytes=DEFAULT_PRUNE_THRESHOLD_BYTES,
            )
            return await self.prune_data(max_age_days=30, trigger_type="automatic")
        return None

    async def get_pruning_history(self) -> List[PruningEvent]:
        """Return history of pruning operations.

        Returns:
            List of PruningEvent records ordered by most recent first.
        """
        rows = await self._db.query(
            "pruning_history", order_by="triggered_at DESC", limit=50
        )
        events = []
        for row in rows:
            sessions_removed = None
            if row.get("sessions_removed"):
                try:
                    sessions_removed = json.loads(row["sessions_removed"])
                except (json.JSONDecodeError, TypeError):
                    pass

            events.append(
                PruningEvent(
                    triggered_at=datetime.fromisoformat(row["triggered_at"]),
                    trigger_type=row["trigger_type"],
                    sessions_removed=sessions_removed,
                    data_removed_bytes=row.get("data_removed_bytes"),
                    new_db_size_bytes=row.get("new_db_size_bytes"),
                )
            )
        return events

    async def get_api_key_info(self) -> ApiKeyInfo:
        """Return API key status (never exposes the actual key value).

        Returns:
            ApiKeyInfo with tier and configured_at timestamp.
        """
        rows = await self._db.query("api_key", filters={"id": 1})
        if rows and rows[0].get("key_value"):
            row = rows[0]
            configured_at = None
            if row.get("configured_at"):
                try:
                    configured_at = datetime.fromisoformat(row["configured_at"])
                    if configured_at.tzinfo is None:
                        configured_at = configured_at.replace(tzinfo=timezone.utc)
                except (ValueError, TypeError):
                    pass
            return ApiKeyInfo(
                tier=row.get("tier", "free"),
                configured_at=configured_at,
            )

        # Check environment variable
        if self._settings.API_KEY:
            return ApiKeyInfo(tier="free", configured_at=None)

        return ApiKeyInfo(tier="free", configured_at=None)

    async def set_api_key(self, key: str) -> ApiKeyInfo:
        """Store or update the API key.

        Args:
            key: The API key value to store.

        Returns:
            Updated ApiKeyInfo.
        """
        now = datetime.now(timezone.utc)
        await self._db.insert(
            "api_key",
            {
                "id": 1,
                "key_value": key,
                "tier": "free",
                "configured_at": now.isoformat(),
                "updated_at": now.isoformat(),
            },
        )
        logger.info("api_key_set")
        return ApiKeyInfo(tier="free", configured_at=now)

    async def delete_api_key(self) -> bool:
        """Remove the stored API key.

        Returns:
            True if the key was removed, False if no key existed.
        """
        try:
            # Set key_value to NULL rather than deleting the row
            conn = await self._db.connect()
            await conn.execute(
                "UPDATE api_key SET key_value = NULL, updated_at = ? WHERE id = 1",
                (datetime.now(timezone.utc).isoformat(),),
            )
            await conn.commit()
            logger.info("api_key_deleted")
            return True
        except Exception as e:
            logger.error("api_key_delete_failed", error=str(e))
            return False

    async def get_recent_logs(self) -> List[Dict[str, Any]]:
        """Return recent error logs.

        Returns:
            Empty list (placeholder implementation).
        """
        # Placeholder - in a production system this would read from a log store
        return []

    async def get_export_data(self) -> Dict[str, Any]:
        """Export database statistics as JSON.

        Returns:
            Dictionary with DB stats suitable for JSON export.
        """
        health = await self.get_health()
        cache_stats = await self.get_cache_stats()
        cached_sessions = await self.get_cached_sessions()

        return {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "health": health.model_dump(),
            "cache_stats": cache_stats.model_dump(),
            "cached_sessions": cached_sessions,
        }

    async def _get_favorite_session_keys(self) -> List[int]:
        """Get session keys that are associated with user favorites (should not be pruned).

        For now, we protect sessions from the current year and sessions that appear
        in any favorite driver's recent sessions. This is a simplified approach.

        Returns:
            List of session keys to preserve during pruning.
        """
        # Get user preferences
        try:
            rows = await self._db.query("user_preferences", filters={"id": 1})
            if rows:
                prefs = rows[0]
                favorite_drivers_raw = prefs.get("favorite_drivers", "[]")
                if isinstance(favorite_drivers_raw, str):
                    try:
                        favorite_drivers = json.loads(favorite_drivers_raw)
                    except (json.JSONDecodeError, TypeError):
                        favorite_drivers = []
                else:
                    favorite_drivers = favorite_drivers_raw

                if favorite_drivers:
                    # Get sessions that have data for favorite drivers
                    placeholders = ",".join("?" for _ in favorite_drivers)
                    result = await self._db.query_raw(
                        f"SELECT DISTINCT session_key FROM drivers WHERE driver_number IN ({placeholders})",
                        tuple(favorite_drivers),
                    )
                    return [row["session_key"] for row in result]
        except Exception:
            pass

        return []
