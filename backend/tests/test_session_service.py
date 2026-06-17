"""Tests for the Session Service.

Covers:
- Default session selection logic (live > completed > upcoming)
- Session retrieval with filters
- Meeting retrieval
- Live session detection
"""

from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.session_service import SessionService


@pytest.fixture
def mock_db():
    """Create a mock Database instance."""
    db = AsyncMock()
    db.insert = AsyncMock(return_value=1)
    db.query = AsyncMock(return_value=[])
    return db


@pytest.fixture
def mock_client():
    """Create a mock OpenF1Client instance."""
    return AsyncMock()


@pytest.fixture
def mock_cache():
    """Create a mock CacheLayer instance."""
    return AsyncMock()


@pytest.fixture
def service(mock_db, mock_client, mock_cache):
    """Create a SessionService with mocked dependencies."""
    return SessionService(db=mock_db, client=mock_client, cache=mock_cache)


class TestDetectLiveSession:
    """Tests for live session detection logic."""

    def test_detect_live_by_status_started(self, service):
        """Session with status 'Started' is detected as live."""
        sessions = [
            {"session_key": 1, "status": "Started", "date_start": None, "date_end": None},
            {"session_key": 2, "status": "Finished", "date_start": None, "date_end": None},
        ]
        result = service.detect_live_session(sessions)
        assert result is not None
        assert result["session_key"] == 1

    def test_detect_live_by_status_live(self, service):
        """Session with status 'live' is detected as live."""
        sessions = [
            {"session_key": 5, "status": "live", "date_start": None, "date_end": None},
        ]
        result = service.detect_live_session(sessions)
        assert result is not None
        assert result["session_key"] == 5

    def test_detect_live_by_time_window(self, service):
        """Session in progress based on date_start/date_end is detected as live."""
        now = datetime.now(timezone.utc)
        sessions = [
            {
                "session_key": 10,
                "status": None,
                "date_start": (now - timedelta(hours=1)).isoformat(),
                "date_end": (now + timedelta(hours=1)).isoformat(),
            },
        ]
        result = service.detect_live_session(sessions)
        assert result is not None
        assert result["session_key"] == 10

    def test_no_live_session(self, service):
        """No live session found returns None."""
        now = datetime.now(timezone.utc)
        sessions = [
            {
                "session_key": 20,
                "status": "Finished",
                "date_start": (now - timedelta(days=2)).isoformat(),
                "date_end": (now - timedelta(days=2, hours=-2)).isoformat(),
            },
        ]
        result = service.detect_live_session(sessions)
        assert result is None

    def test_empty_sessions_list(self, service):
        """Empty list returns None."""
        result = service.detect_live_session([])
        assert result is None


class TestDefaultSessionSelection:
    """Tests for the default session selection algorithm (live > completed > upcoming)."""

    @pytest.mark.asyncio
    async def test_live_session_takes_priority(self, service, mock_client):
        """If a live session exists, it should be selected as default."""
        sessions = [
            {
                "session_key": 100,
                "meeting_key": 1,
                "session_name": "Race",
                "session_type": "Race",
                "status": "Started",
                "date_start": "2024-03-24T14:00:00+00:00",
                "date_end": "2024-03-24T16:00:00+00:00",
            },
            {
                "session_key": 99,
                "meeting_key": 1,
                "session_name": "Qualifying",
                "session_type": "Qualifying",
                "status": "Finished",
                "date_start": "2024-03-23T14:00:00+00:00",
                "date_end": "2024-03-23T15:00:00+00:00",
            },
        ]
        mock_client.get_sessions.return_value = sessions

        result = await service.get_default_session()
        assert result is not None
        assert result["session_key"] == 100

    @pytest.mark.asyncio
    async def test_most_recent_completed_when_no_live(self, service, mock_client):
        """If no live session, the most recently started completed session is selected."""
        now = datetime.now(timezone.utc)
        sessions = [
            {
                "session_key": 50,
                "meeting_key": 1,
                "session_name": "Practice 1",
                "session_type": "Practice",
                "status": "Finished",
                "date_start": (now - timedelta(days=3)).isoformat(),
                "date_end": (now - timedelta(days=3) + timedelta(hours=1)).isoformat(),
            },
            {
                "session_key": 51,
                "meeting_key": 1,
                "session_name": "Practice 2",
                "session_type": "Practice",
                "status": "Finished",
                "date_start": (now - timedelta(days=2)).isoformat(),
                "date_end": (now - timedelta(days=2) + timedelta(hours=1)).isoformat(),
            },
            {
                "session_key": 52,
                "meeting_key": 1,
                "session_name": "Practice 3",
                "session_type": "Practice",
                "status": "Finished",
                "date_start": (now - timedelta(days=1)).isoformat(),
                "date_end": (now - timedelta(days=1) + timedelta(hours=1)).isoformat(),
            },
        ]
        mock_client.get_sessions.return_value = sessions

        result = await service.get_default_session()
        assert result is not None
        assert result["session_key"] == 52  # Most recent

    @pytest.mark.asyncio
    async def test_nearest_upcoming_when_no_completed(self, service, mock_client):
        """If no live or completed sessions, the nearest upcoming session is selected."""
        now = datetime.now(timezone.utc)
        sessions = [
            {
                "session_key": 200,
                "meeting_key": 2,
                "session_name": "Practice 1",
                "session_type": "Practice",
                "status": None,
                "date_start": (now + timedelta(days=5)).isoformat(),
                "date_end": (now + timedelta(days=5, hours=1)).isoformat(),
            },
            {
                "session_key": 201,
                "meeting_key": 2,
                "session_name": "Qualifying",
                "session_type": "Qualifying",
                "status": None,
                "date_start": (now + timedelta(days=2)).isoformat(),
                "date_end": (now + timedelta(days=2, hours=1)).isoformat(),
            },
        ]
        mock_client.get_sessions.return_value = sessions

        result = await service.get_default_session()
        assert result is not None
        assert result["session_key"] == 201  # Nearest upcoming

    @pytest.mark.asyncio
    async def test_no_sessions_available(self, service, mock_client):
        """If no sessions are available, return None."""
        mock_client.get_sessions.return_value = []

        result = await service.get_default_session()
        assert result is None


class TestGetSessions:
    """Tests for session retrieval with filters."""

    @pytest.mark.asyncio
    async def test_get_sessions_no_filters(self, service, mock_client, mock_db):
        """Sessions are returned when no filters are applied."""
        mock_client.get_sessions.return_value = [
            {
                "session_key": 9001,
                "meeting_key": 100,
                "session_name": "Race",
                "session_type": "Race",
                "date_start": "2024-03-24T14:00:00+00:00",
                "date_end": "2024-03-24T16:00:00+00:00",
                "status": "Finished",
            },
        ]

        result = await service.get_sessions()
        assert len(result) == 1
        assert result[0]["session_key"] == 9001
        mock_client.get_sessions.assert_called_once_with(
            year=None, meeting_key=None, session_type=None
        )

    @pytest.mark.asyncio
    async def test_get_sessions_with_year_filter(self, service, mock_client, mock_db):
        """Sessions are filtered by year."""
        mock_client.get_sessions.return_value = [
            {
                "session_key": 9002,
                "meeting_key": 101,
                "session_name": "Qualifying",
                "session_type": "Qualifying",
                "date_start": "2023-06-15T14:00:00+00:00",
                "date_end": "2023-06-15T15:00:00+00:00",
                "status": "Finished",
            },
        ]

        result = await service.get_sessions(year=2023)
        mock_client.get_sessions.assert_called_once_with(
            year=2023, meeting_key=None, session_type=None
        )
        assert len(result) == 1

    @pytest.mark.asyncio
    async def test_get_sessions_with_all_filters(self, service, mock_client, mock_db):
        """Sessions are filtered by year, meeting_key, and session_type."""
        mock_client.get_sessions.return_value = []

        result = await service.get_sessions(
            year=2024, meeting_key=50, session_type="Race"
        )
        mock_client.get_sessions.assert_called_once_with(
            year=2024, meeting_key=50, session_type="Race"
        )
        assert result == []

    @pytest.mark.asyncio
    async def test_get_sessions_stores_in_db(self, service, mock_client, mock_db):
        """Fetched sessions are stored in the database."""
        mock_client.get_sessions.return_value = [
            {
                "session_key": 9003,
                "meeting_key": 102,
                "session_name": "Sprint",
                "session_type": "Sprint",
                "date_start": "2024-05-01T10:00:00+00:00",
                "date_end": "2024-05-01T11:00:00+00:00",
                "status": "Finished",
            },
        ]

        await service.get_sessions()
        mock_db.insert.assert_called_once()
        call_args = mock_db.insert.call_args
        assert call_args[0][0] == "sessions"
        assert call_args[0][1]["session_key"] == 9003


class TestGetMeetings:
    """Tests for meeting retrieval."""

    @pytest.mark.asyncio
    async def test_get_meetings_no_filter(self, service, mock_client, mock_db):
        """Meetings are returned when no year filter is applied."""
        mock_client.get_meetings.return_value = [
            {
                "meeting_key": 1000,
                "meeting_name": "Australian Grand Prix",
                "meeting_official_name": "Formula 1 Rolex Australian Grand Prix 2024",
                "circuit_key": 1,
                "circuit_short_name": "Melbourne",
                "country_name": "Australia",
                "year": 2024,
                "date_start": "2024-03-22T00:00:00+00:00",
            },
        ]

        result = await service.get_meetings()
        assert len(result) == 1
        assert result[0]["meeting_name"] == "Australian Grand Prix"
        mock_client.get_meetings.assert_called_once_with(year=None)

    @pytest.mark.asyncio
    async def test_get_meetings_with_year_filter(self, service, mock_client, mock_db):
        """Meetings are filtered by year."""
        mock_client.get_meetings.return_value = [
            {
                "meeting_key": 1001,
                "meeting_name": "Bahrain Grand Prix",
                "year": 2023,
                "date_start": "2023-03-03T00:00:00+00:00",
            },
        ]

        result = await service.get_meetings(year=2023)
        mock_client.get_meetings.assert_called_once_with(year=2023)
        assert len(result) == 1

    @pytest.mark.asyncio
    async def test_get_meetings_stores_in_db(self, service, mock_client, mock_db):
        """Fetched meetings are stored in the database."""
        mock_client.get_meetings.return_value = [
            {
                "meeting_key": 1002,
                "meeting_name": "Monaco Grand Prix",
                "meeting_official_name": "Formula 1 Grand Prix de Monaco 2024",
                "circuit_key": 5,
                "circuit_short_name": "Monaco",
                "country_name": "Monaco",
                "year": 2024,
                "date_start": "2024-05-24T00:00:00+00:00",
            },
        ]

        await service.get_meetings()
        mock_db.insert.assert_called_once()
        call_args = mock_db.insert.call_args
        assert call_args[0][0] == "meetings"
        assert call_args[0][1]["meeting_key"] == 1002

    @pytest.mark.asyncio
    async def test_get_meetings_empty_result(self, service, mock_client, mock_db):
        """Empty results when no meetings found."""
        mock_client.get_meetings.return_value = []

        result = await service.get_meetings(year=2020)
        assert result == []
        mock_db.insert.assert_not_called()


class TestDetermineStatus:
    """Tests for the internal _determine_status method."""

    def test_status_started(self, service):
        """Session with 'Started' status returns 'live'."""
        session = {"status": "Started", "date_start": None, "date_end": None}
        assert service._determine_status(session) == "live"

    def test_status_finished(self, service):
        """Session with 'Finished' status returns 'completed'."""
        session = {"status": "Finished", "date_start": None, "date_end": None}
        assert service._determine_status(session) == "completed"

    def test_status_finalised(self, service):
        """Session with 'Finalised' status returns 'completed'."""
        session = {"status": "Finalised", "date_start": None, "date_end": None}
        assert service._determine_status(session) == "completed"

    def test_date_end_in_past(self, service):
        """Session with date_end in the past returns 'completed'."""
        now = datetime.now(timezone.utc)
        session = {
            "status": None,
            "date_start": (now - timedelta(hours=3)).isoformat(),
            "date_end": (now - timedelta(hours=1)).isoformat(),
        }
        assert service._determine_status(session) == "completed"

    def test_date_start_in_future(self, service):
        """Session with date_start in the future returns 'upcoming'."""
        now = datetime.now(timezone.utc)
        session = {
            "status": None,
            "date_start": (now + timedelta(days=1)).isoformat(),
            "date_end": (now + timedelta(days=1, hours=2)).isoformat(),
        }
        assert service._determine_status(session) == "upcoming"
