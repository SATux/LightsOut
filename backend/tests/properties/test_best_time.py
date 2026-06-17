"""Property-based tests for Best Time Detection.

Feature: f1-dashboard, Property 6: Best Time Detection

**Validates: Requirements 3.3**

Tests that for any collection of lap data for multiple drivers, personal best
detection identifies the minimum lap time per driver, and session best detection
identifies the overall minimum across all drivers. A time marked as personal best
is less than or equal to all other valid times for that driver.
"""

import pytest
from hypothesis import given, settings, assume
from hypothesis import strategies as st
from typing import List, Dict, Any

from app.services.timing_service import TimingService


# --- Strategies ---

driver_number_strategy = st.integers(min_value=1, max_value=99)
lap_duration_strategy = st.floats(min_value=70.0, max_value=120.0)
is_valid_strategy = st.booleans()


def lap_strategy(driver_number: int, lap_number: int) -> st.SearchStrategy[Dict[str, Any]]:
    """Generate a single lap dict for a given driver and lap number."""
    return st.fixed_dictionaries({
        "driver_number": st.just(driver_number),
        "lap_number": st.just(lap_number),
        "lap_duration": st.one_of(
            lap_duration_strategy,
            st.none(),
        ),
        "is_valid": is_valid_strategy,
    })


@st.composite
def laps_for_multiple_drivers(draw):
    """Generate a list of laps for 2-5 drivers with 1-10 laps each."""
    num_drivers = draw(st.integers(min_value=2, max_value=5))
    drivers = draw(
        st.lists(
            driver_number_strategy,
            min_size=num_drivers,
            max_size=num_drivers,
            unique=True,
        )
    )

    laps = []
    for driver in drivers:
        num_laps = draw(st.integers(min_value=1, max_value=10))
        for lap_num in range(1, num_laps + 1):
            lap = draw(lap_strategy(driver, lap_num))
            laps.append(lap)

    return laps


# --- Helper ---

def _create_timing_service() -> TimingService:
    """Create a TimingService instance without dependencies (only using detect_best_times)."""
    # detect_best_times is a pure method that doesn't use self._client or self._cache
    return TimingService.__new__(TimingService)


# --- Tests ---


@settings(max_examples=100)
@given(laps=laps_for_multiple_drivers())
def test_personal_best_is_minimum_duration_per_driver(laps: List[Dict[str, Any]]):
    """Property 6: Best Time Detection - personal best is minimum per driver.

    For each driver, the lap marked as personal best has a duration less than
    or equal to all other valid laps for that driver.

    Feature: f1-dashboard, Property 6: Best Time Detection
    **Validates: Requirements 3.3**
    """
    service = _create_timing_service()
    result = service.detect_best_times(laps)

    # Group by driver
    driver_laps: Dict[int, List[Dict[str, Any]]] = {}
    for lap in result:
        driver = lap["driver_number"]
        driver_laps.setdefault(driver, []).append(lap)

    for driver, driver_lap_list in driver_laps.items():
        # Get valid laps with durations
        valid_laps = [
            lap for lap in driver_lap_list
            if lap.get("lap_duration") is not None and lap.get("is_valid", True)
        ]

        if not valid_laps:
            # No valid laps => no personal best should be marked
            for lap in driver_lap_list:
                assert not lap.get("is_personal_best", False), (
                    f"Driver {driver} has no valid laps but a lap is marked personal best"
                )
            continue

        # Find the minimum duration among valid laps
        min_duration = min(lap["lap_duration"] for lap in valid_laps)

        # Personal best laps for this driver
        personal_bests = [lap for lap in driver_lap_list if lap.get("is_personal_best")]

        # At least one lap should be marked as personal best
        assert len(personal_bests) >= 1, (
            f"Driver {driver} has valid laps but none marked as personal best"
        )

        # Every personal best must have duration equal to the minimum
        for pb_lap in personal_bests:
            assert pb_lap["lap_duration"] == min_duration, (
                f"Driver {driver}: personal best lap has duration "
                f"{pb_lap['lap_duration']} but minimum is {min_duration}"
            )

        # The personal best duration must be <= all other valid durations
        for lap in valid_laps:
            assert min_duration <= lap["lap_duration"], (
                f"Driver {driver}: personal best {min_duration} > valid lap {lap['lap_duration']}"
            )


@settings(max_examples=100)
@given(laps=laps_for_multiple_drivers())
def test_session_best_is_overall_minimum(laps: List[Dict[str, Any]]):
    """Property 6: Best Time Detection - session best is overall minimum.

    The lap(s) marked as session best have a duration equal to the overall
    minimum across all drivers' valid laps.

    Feature: f1-dashboard, Property 6: Best Time Detection
    **Validates: Requirements 3.3**
    """
    service = _create_timing_service()
    result = service.detect_best_times(laps)

    # Gather all valid laps with durations
    all_valid = [
        lap for lap in result
        if lap.get("lap_duration") is not None and lap.get("is_valid", True)
    ]

    if not all_valid:
        # No valid laps => no session best should be marked
        for lap in result:
            assert not lap.get("is_session_best", False), (
                "No valid laps exist but a lap is marked as session best"
            )
        return

    # Find the overall minimum
    overall_min = min(lap["lap_duration"] for lap in all_valid)

    # Session best laps
    session_bests = [lap for lap in result if lap.get("is_session_best")]

    # At least one should be marked session best
    assert len(session_bests) >= 1, (
        "Valid laps exist but none marked as session best"
    )

    # Every session best must have the overall minimum duration
    for sb_lap in session_bests:
        assert sb_lap["lap_duration"] == overall_min, (
            f"Session best has duration {sb_lap['lap_duration']} "
            f"but overall minimum is {overall_min}"
        )

    # The session best must be <= all valid durations
    for lap in all_valid:
        assert overall_min <= lap["lap_duration"], (
            f"Session best {overall_min} > valid lap {lap['lap_duration']}"
        )


@settings(max_examples=100)
@given(laps=laps_for_multiple_drivers())
def test_invalid_laps_never_marked_as_best(laps: List[Dict[str, Any]]):
    """Property 6: Best Time Detection - invalid laps excluded.

    Laps marked as invalid (is_valid=False) or with null duration are never
    marked as personal best or session best.

    Feature: f1-dashboard, Property 6: Best Time Detection
    **Validates: Requirements 3.3**
    """
    service = _create_timing_service()
    result = service.detect_best_times(laps)

    for lap in result:
        is_valid = lap.get("is_valid", True)
        lap_duration = lap.get("lap_duration")

        if not is_valid or lap_duration is None:
            assert not lap.get("is_personal_best", False), (
                f"Invalid/null-duration lap marked as personal best: {lap}"
            )
            assert not lap.get("is_session_best", False), (
                f"Invalid/null-duration lap marked as session best: {lap}"
            )


@settings(max_examples=100)
@given(laps=laps_for_multiple_drivers())
def test_session_best_implies_personal_best(laps: List[Dict[str, Any]]):
    """Property 6: Best Time Detection - session best is also personal best.

    Any lap marked as session best must also be marked as personal best,
    since the overall fastest lap must also be the fastest for that driver.

    Feature: f1-dashboard, Property 6: Best Time Detection
    **Validates: Requirements 3.3**
    """
    service = _create_timing_service()
    result = service.detect_best_times(laps)

    for lap in result:
        if lap.get("is_session_best", False):
            assert lap.get("is_personal_best", False), (
                f"Lap marked as session best but not personal best: {lap}"
            )
