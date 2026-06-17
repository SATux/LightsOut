"""Session service for session/meeting retrieval, live session detection, and default session selection.

Provides business logic for browsing F1 sessions and meetings,
detecting live sessions, and selecting the default session to display.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.data.cache_layer import CacheLayer
from app.data.openf1_client import OpenF1Client
from app.data.repository import Database
from app.utils.logging import get_logger

logger = get_logger(__name__)


class SessionService:
    """Service for session and meeting retrieval with caching and live detection."""

    def __init__(
        self,
        db: Database,
        client: OpenF1Client,
        cache: CacheLayer,
    ) -> None:
        """Initialize the session service.

        Args:
            db: Database instance for direct queries.
            client: OpenF1 HTTP client for fetching fresh data.
            cache: Cache layer for TTL-based caching.
        """
        self._db = db
        self._client = client
        self._cache = cache

    async def get_sessions(
        self,
        year: Optional[int] = None,
        meeting_key: Optional[int] = None,
        session_type: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve sessions with optional filters.

        Fetches sessions from the OpenF1 API (via cache) and stores them locally.
        Filters can be applied for year, meeting_key, and session_type.

        Args:
            year: Optional year filter.
            meeting_key: Optional meeting key filter.
            session_type: Optional session type filter (e.g., "Race", "Qualifying").

        Returns:
            A list of session dictionaries.
        """
        # Fetch from OpenF1 API
        sessions = await self._client.get_sessions(
            year=year,
            meeting_key=meeting_key,
            session_type=session_type,
        )

        # Ensure meetings exist before storing sessions (FK constraint)
        meeting_keys_needed = set(
            s.get("meeting_key") for s in sessions if s.get("meeting_key") is not None
        )
        if meeting_keys_needed:
            try:
                existing_meetings = await self._db.query("meetings")
                existing_keys = set(m.get("meeting_key") for m in existing_meetings)
                missing_keys = meeting_keys_needed - existing_keys
                if missing_keys:
                    # Fetch and store meetings for the missing keys
                    meetings = await self._client.get_meetings(year=year)
                    for meeting in meetings:
                        meeting_data = {
                            "meeting_key": meeting.get("meeting_key"),
                            "meeting_name": meeting.get("meeting_name", ""),
                            "meeting_official_name": meeting.get("meeting_official_name"),
                            "circuit_key": meeting.get("circuit_key"),
                            "circuit_short_name": meeting.get("circuit_short_name"),
                            "country_name": meeting.get("country_name"),
                            "year": meeting.get("year"),
                            "date_start": meeting.get("date_start"),
                        }
                        if meeting_data["meeting_key"] is not None:
                            try:
                                await self._db.insert("meetings", meeting_data)
                            except Exception:
                                pass
            except Exception as e:
                logger.warning("failed_to_ensure_meetings", error=str(e))

        # Store sessions in the database for future queries
        for session in sessions:
            session_data = {
                "session_key": session.get("session_key"),
                "meeting_key": session.get("meeting_key"),
                "session_name": session.get("session_name", ""),
                "session_type": session.get("session_type", ""),
                "date_start": session.get("date_start"),
                "date_end": session.get("date_end"),
                "status": self._determine_status(session),
            }
            # Only insert if we have a valid session_key
            if session_data["session_key"] is not None:
                try:
                    await self._db.insert("sessions", session_data)
                except Exception as e:
                    logger.debug("session_insert_skipped", error=str(e), session_key=session_data["session_key"])

        logger.info(
            "sessions_fetched",
            count=len(sessions),
            year=year,
            meeting_key=meeting_key,
            session_type=session_type,
        )
        return sessions

    async def get_meetings(
        self,
        year: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve meetings (Grand Prix events) with optional year filter.

        Fetches meetings from the OpenF1 API and stores them locally.

        Args:
            year: Optional year filter.

        Returns:
            A list of meeting dictionaries.
        """
        meetings = await self._client.get_meetings(year=year)

        # Store meetings in the database
        for meeting in meetings:
            meeting_data = {
                "meeting_key": meeting.get("meeting_key"),
                "meeting_name": meeting.get("meeting_name", ""),
                "meeting_official_name": meeting.get("meeting_official_name"),
                "circuit_key": meeting.get("circuit_key"),
                "circuit_short_name": meeting.get("circuit_short_name"),
                "country_name": meeting.get("country_name"),
                "year": meeting.get("year"),
                "date_start": meeting.get("date_start"),
            }
            if meeting_data["meeting_key"] is not None:
                await self._db.insert("meetings", meeting_data)

        logger.info("meetings_fetched", count=len(meetings), year=year)
        return meetings

    async def get_default_session(self) -> Optional[Dict[str, Any]]:
        """Select the default session using the priority algorithm.

        Algorithm:
        1. If a live session exists, return it.
        2. Otherwise, return the most recently started completed session.
        3. Otherwise, return the nearest upcoming session.

        Returns:
            The default session dictionary, or None if no sessions are available.
        """
        # Try to get all recent sessions from OpenF1
        sessions = await self._client.get_sessions()

        if not sessions:
            return None

        # Detect live session
        live_session = self.detect_live_session(sessions)
        if live_session is not None:
            logger.info(
                "default_session_live",
                session_key=live_session.get("session_key"),
            )
            return live_session

        # Classify sessions
        now = datetime.now(timezone.utc)
        completed: List[Dict[str, Any]] = []
        upcoming: List[Dict[str, Any]] = []

        for session in sessions:
            status = self._determine_status(session)
            if status == "completed":
                completed.append(session)
            elif status == "upcoming":
                upcoming.append(session)

        # Return most recent completed session
        if completed:
            completed.sort(
                key=lambda s: s.get("date_start") or "",
                reverse=True,
            )
            selected = completed[0]
            logger.info(
                "default_session_completed",
                session_key=selected.get("session_key"),
            )
            return selected

        # Return nearest upcoming session
        if upcoming:
            upcoming.sort(key=lambda s: s.get("date_start") or "")
            selected = upcoming[0]
            logger.info(
                "default_session_upcoming",
                session_key=selected.get("session_key"),
            )
            return selected

        # Fallback: return the last session in the list
        return sessions[-1]

    def detect_live_session(
        self, sessions: List[Dict[str, Any]]
    ) -> Optional[Dict[str, Any]]:
        """Identify a live session from a list of sessions.

        A session is considered live if:
        - Its status field is "Started" or "live"
        - OR its date_start is in the past and date_end is in the future

        Args:
            sessions: List of session dictionaries.

        Returns:
            The live session if found, otherwise None.
        """
        now = datetime.now(timezone.utc)

        for session in sessions:
            # Check explicit status
            status = (session.get("status") or "").lower()
            if status in ("started", "live"):
                return session

            # Check time-based detection
            date_start = session.get("date_start")
            date_end = session.get("date_end")

            if date_start and date_end:
                try:
                    start = datetime.fromisoformat(date_start.replace("Z", "+00:00"))
                    end = datetime.fromisoformat(date_end.replace("Z", "+00:00"))
                    if start <= now <= end:
                        return session
                except (ValueError, TypeError):
                    continue

        return None

    def _determine_status(self, session: Dict[str, Any]) -> str:
        """Determine the status of a session based on available data.

        Args:
            session: A session dictionary from the OpenF1 API.

        Returns:
            One of "live", "completed", or "upcoming".
        """
        # Check explicit status field from OpenF1
        status = (session.get("status") or "").lower()
        if status in ("started", "live"):
            return "live"
        if status in ("finished", "finalised", "completed"):
            return "completed"

        # Fall back to time-based detection
        now = datetime.now(timezone.utc)
        date_start = session.get("date_start")
        date_end = session.get("date_end")

        if date_end:
            try:
                end = datetime.fromisoformat(date_end.replace("Z", "+00:00"))
                if end < now:
                    return "completed"
            except (ValueError, TypeError):
                pass

        if date_start:
            try:
                start = datetime.fromisoformat(date_start.replace("Z", "+00:00"))
                if start > now:
                    return "upcoming"
                # Started but no end time yet
                if date_end:
                    try:
                        end = datetime.fromisoformat(date_end.replace("Z", "+00:00"))
                        if start <= now <= end:
                            return "live"
                    except (ValueError, TypeError):
                        pass
                return "completed"  # date_start in past with no end = likely completed
            except (ValueError, TypeError):
                pass

        return "upcoming"
