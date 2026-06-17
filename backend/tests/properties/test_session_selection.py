"""Property-based tests for Default Session Selection.

Feature: f1-dashboard, Property 2: Default Session Selection

**Validates: Requirements 1.4**

Tests that the default selection algorithm SHALL return:
(a) the live session if one exists, or
(b) the most recently started completed session if no live session exists, or
(c) the nearest upcoming session if no completed sessions exist.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from unittest.mock import AsyncMock, MagicMock

import pytest
from hypothesis import given, settings, assume, HealthCheck
from hypothesis import strategies as st

from app.services.session_service import SessionService


# --- Pure logic extraction for testing ---
# We replicate the selection logic from SessionService.get_default_session
# using the same _determine_status and detect_live_session methods,
# but without async/API calls.


def select_default_session(
    sessions: List[Dict[str, Any]],
    service: SessionService,
) -> Optional[Dict[str, Any]]:
    """Pure version of default session selection algorithm.

    Algorithm:
    1. If a live session exists, return it.
    2. Otherwise, return the most recently started completed session.
    3. Otherwise, return the nearest upcoming session.
    4. If none of the above, return None.
    """
    if not sessions:
        return None

    # Detect live session
    live_session = service.detect_live_session(sessions)
    if live_session is not None:
        return live_session

    # Classify sessions
    completed: List[Dict[str, Any]] = []
    upcoming: List[Dict[str, Any]] = []

    for session in sessions:
        status = service._determine_status(session)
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
        return completed[0]

    # Return nearest upcoming session
    if upcoming:
        upcoming.sort(key=lambda s: s.get("date_start") or "")
        return upcoming[0]

    # Fallback: return last session
    return sessions[-1]


# --- Hypothesis Strategies ---

# Session statuses from OpenF1 API
session_status_strategy = st.sampled_from(
    ["Started", "live", "Finished", "finalised", "completed", None, ""]
)

# Generate datetimes relative to a fixed "now" for deterministic testing
FIXED_NOW = datetime(2024, 6, 15, 14, 0, 0, tzinfo=timezone.utc)

past_datetime_strategy = st.datetimes(
    min_value=datetime(2023, 1, 1),
    max_value=datetime(2024, 6, 15, 13, 59, 0),
    timezones=st.just(timezone.utc),
)

future_datetime_strategy = st.datetimes(
    min_value=datetime(2024, 6, 15, 14, 1, 0),
    max_value=datetime(2025, 12, 31),
    timezones=st.just(timezone.utc),
)


@st.composite
def session_strategy(draw):
    """Generate a random session dict with varied statuses and dates."""
    session_key = draw(st.integers(min_value=1000, max_value=99999))
    status = draw(session_status_strategy)

    # Generate date_start and date_end with some structure
    has_dates = draw(st.booleans())
    if has_dates:
        date_start = draw(
            st.datetimes(
                min_value=datetime(2023, 1, 1),
                max_value=datetime(2025, 12, 31),
                timezones=st.just(timezone.utc),
            )
        )
        # date_end is always after date_start (session duration 1-4 hours)
        duration_hours = draw(st.integers(min_value=1, max_value=4))
        date_end = date_start + timedelta(hours=duration_hours)
        date_start_str = date_start.isoformat()
        date_end_str = date_end.isoformat()
    else:
        date_start_str = None
        date_end_str = None

    return {
        "session_key": session_key,
        "meeting_key": draw(st.integers(min_value=1, max_value=999)),
        "session_name": draw(st.sampled_from(["Race", "Qualifying", "Practice 1"])),
        "session_type": draw(st.sampled_from(["Race", "Qualifying", "Practice"])),
        "date_start": date_start_str,
        "date_end": date_end_str,
        "status": status,
    }


@st.composite
def live_session_strategy(draw):
    """Generate a session that is explicitly live."""
    session_key = draw(st.integers(min_value=1000, max_value=99999))
    status = draw(st.sampled_from(["Started", "live"]))
    # Date within "now" range
    date_start = FIXED_NOW - timedelta(hours=draw(st.integers(min_value=1, max_value=3)))
    date_end = FIXED_NOW + timedelta(hours=draw(st.integers(min_value=1, max_value=3)))

    return {
        "session_key": session_key,
        "meeting_key": draw(st.integers(min_value=1, max_value=999)),
        "session_name": "Race",
        "session_type": "Race",
        "date_start": date_start.isoformat(),
        "date_end": date_end.isoformat(),
        "status": status,
    }


@st.composite
def completed_session_strategy(draw):
    """Generate a session that is explicitly completed."""
    session_key = draw(st.integers(min_value=1000, max_value=99999))
    status = draw(st.sampled_from(["Finished", "finalised", "completed"]))
    # Dates in the past
    date_start = draw(past_datetime_strategy)
    date_end = date_start + timedelta(hours=draw(st.integers(min_value=1, max_value=4)))

    return {
        "session_key": session_key,
        "meeting_key": draw(st.integers(min_value=1, max_value=999)),
        "session_name": draw(st.sampled_from(["Race", "Qualifying", "Practice 1"])),
        "session_type": draw(st.sampled_from(["Race", "Qualifying", "Practice"])),
        "date_start": date_start.isoformat(),
        "date_end": date_end.isoformat(),
        "status": status,
    }


@st.composite
def upcoming_session_strategy(draw):
    """Generate a session that is reliably upcoming (in the future, no live/completed status)."""
    session_key = draw(st.integers(min_value=1000, max_value=99999))
    # Use None status so _determine_status relies on dates
    status = None
    # Dates well in the future so _determine_status classifies as upcoming
    days_ahead = draw(st.integers(min_value=1, max_value=365))
    date_start = datetime.now(timezone.utc) + timedelta(days=days_ahead)
    date_end = date_start + timedelta(hours=draw(st.integers(min_value=1, max_value=4)))

    return {
        "session_key": session_key,
        "meeting_key": draw(st.integers(min_value=1, max_value=999)),
        "session_name": draw(st.sampled_from(["Race", "Qualifying", "Practice 1"])),
        "session_type": draw(st.sampled_from(["Race", "Qualifying", "Practice"])),
        "date_start": date_start.isoformat(),
        "date_end": date_end.isoformat(),
        "status": status,
    }


# --- Helper to create a SessionService without real dependencies ---


def create_service() -> SessionService:
    """Create a SessionService with mocked dependencies for pure logic testing."""
    db = MagicMock()
    client = MagicMock()
    cache = MagicMock()
    return SessionService(db=db, client=client, cache=cache)


# --- Property Tests ---


@settings(max_examples=100, deadline=None)
@given(
    live_session=live_session_strategy(),
    other_sessions=st.lists(session_strategy(), min_size=0, max_size=15),
)
def test_live_session_always_selected_when_present(
    live_session: Dict[str, Any],
    other_sessions: List[Dict[str, Any]],
):
    """Property 2: Default Session Selection - live session priority.

    For any list of sessions containing at least one live session,
    the default selection algorithm SHALL return a live session.

    **Validates: Requirements 1.4**
    """
    service = create_service()

    # Combine the guaranteed live session with random others
    sessions = other_sessions + [live_session]

    result = select_default_session(sessions, service)

    assert result is not None
    # The result must be a session that detect_live_session considers live
    detected_live = service.detect_live_session(sessions)
    assert detected_live is not None
    assert result == detected_live


@settings(max_examples=100, deadline=None)
@given(
    completed_sessions=st.lists(completed_session_strategy(), min_size=1, max_size=10),
    upcoming_sessions=st.lists(upcoming_session_strategy(), min_size=0, max_size=10),
)
def test_most_recent_completed_selected_when_no_live(
    completed_sessions: List[Dict[str, Any]],
    upcoming_sessions: List[Dict[str, Any]],
):
    """Property 2: Default Session Selection - most recent completed fallback.

    For any list of sessions with no live session but at least one completed session,
    the algorithm SHALL return the most recently started completed session.

    **Validates: Requirements 1.4**
    """
    service = create_service()

    # Combine completed and upcoming (no live sessions)
    sessions = completed_sessions + upcoming_sessions

    # Ensure no live session is detected
    assume(service.detect_live_session(sessions) is None)

    result = select_default_session(sessions, service)

    assert result is not None

    # Verify result is a completed session (by _determine_status)
    assert service._determine_status(result) == "completed"

    # Verify it is the most recently started completed session
    all_completed = [
        s for s in sessions if service._determine_status(s) == "completed"
    ]
    all_completed.sort(key=lambda s: s.get("date_start") or "", reverse=True)
    assert result.get("date_start") == all_completed[0].get("date_start")


@settings(max_examples=100, deadline=None)
@given(
    upcoming_sessions=st.lists(upcoming_session_strategy(), min_size=1, max_size=20),
)
def test_nearest_upcoming_selected_when_no_live_or_completed(
    upcoming_sessions: List[Dict[str, Any]],
):
    """Property 2: Default Session Selection - nearest upcoming fallback.

    For any list of sessions with no live and no completed sessions,
    the algorithm SHALL return the nearest upcoming session.

    **Validates: Requirements 1.4**
    """
    service = create_service()

    result = select_default_session(upcoming_sessions, service)

    assert result is not None

    # Verify result is an upcoming session
    assert service._determine_status(result) == "upcoming"

    # Verify it is the nearest upcoming (earliest date_start)
    sorted_upcoming = sorted(
        upcoming_sessions, key=lambda s: s.get("date_start") or ""
    )
    assert result.get("date_start") == sorted_upcoming[0].get("date_start")


@settings(max_examples=100, deadline=None)
@given(
    sessions=st.lists(session_strategy(), min_size=1, max_size=20),
)
def test_selection_priority_order(
    sessions: List[Dict[str, Any]],
):
    """Property 2: Default Session Selection - priority hierarchy.

    For any non-empty list of sessions, the selection result SHALL follow
    the priority: live > completed > upcoming. If the result is completed,
    no live session exists. If the result is upcoming, no live or completed
    sessions exist.

    **Validates: Requirements 1.4**
    """
    service = create_service()

    result = select_default_session(sessions, service)

    assert result is not None

    live = service.detect_live_session(sessions)
    has_completed = any(
        service._determine_status(s) == "completed" for s in sessions
    )

    result_status = service._determine_status(result)

    if live is not None:
        # If there's a live session, it must be selected
        assert result == live
    elif has_completed:
        # No live, but completed exists => result must be completed
        assert result_status == "completed"
    else:
        # No live, no completed => result must be upcoming (or fallback)
        # The fallback case returns sessions[-1] which could have any status
        upcoming = [
            s for s in sessions if service._determine_status(s) == "upcoming"
        ]
        if upcoming:
            assert result_status == "upcoming"


@settings(max_examples=100, deadline=None)
@given(
    sessions=st.lists(session_strategy(), min_size=1, max_size=20),
)
def test_selection_always_returns_element_from_input(
    sessions: List[Dict[str, Any]],
):
    """Property 2: Default Session Selection - result membership.

    For any non-empty list of sessions, the selected session SHALL be
    a member of the input list.

    **Validates: Requirements 1.4**
    """
    service = create_service()

    result = select_default_session(sessions, service)

    assert result is not None
    assert result in sessions
