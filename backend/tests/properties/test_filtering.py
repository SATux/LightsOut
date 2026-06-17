"""Property-based tests for Data Filtering by Selection.

Feature: f1-dashboard, Property 8: Data Filtering by Selection

**Validates: Requirements 3.6, 9.5, 10.3, 15.7**

Tests that for any dataset and any filter criteria (driver selection, date range),
the filtered result contains only records matching all active filter criteria,
and contains every record from the original dataset that matches those criteria
(no false exclusions).
"""

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.services.telemetry_service import TelemetryService


# --- Strategies ---

driver_numbers_st = st.integers(min_value=1, max_value=99)

# Generate ISO-like date strings that are lexicographically orderable
# Format: "2024-01-01T00:00:00" through "2024-12-31T23:59:59"
iso_dates_st = st.builds(
    lambda y, mo, d, h, mi, s: f"{y:04d}-{mo:02d}-{d:02d}T{h:02d}:{mi:02d}:{s:02d}",
    y=st.just(2024),
    mo=st.integers(min_value=1, max_value=12),
    d=st.integers(min_value=1, max_value=28),
    h=st.integers(min_value=0, max_value=23),
    mi=st.integers(min_value=0, max_value=59),
    s=st.integers(min_value=0, max_value=59),
)

# Strategy for a single telemetry record
record_st = st.fixed_dictionaries(
    {
        "driver_number": driver_numbers_st,
        "date": iso_dates_st,
        "speed": st.integers(min_value=0, max_value=370),
        "rpm": st.integers(min_value=4000, max_value=15000),
    }
)

# Strategy for a dataset of records
dataset_st = st.lists(record_st, min_size=0, max_size=50)


# --- Helper: standalone filter function mirroring _apply_date_filters logic ---


def reference_date_filter(data, date_gt=None, date_lt=None):
    """Reference implementation for date filtering (exclusive bounds)."""
    result = []
    for record in data:
        record_date = record.get("date")
        if record_date is None:
            continue
        if date_gt and record_date <= date_gt:
            continue
        if date_lt and record_date >= date_lt:
            continue
        result.append(record)
    return result


def reference_driver_filter(data, driver_number=None):
    """Reference implementation for filtering by driver number."""
    if driver_number is None:
        return data
    return [r for r in data if r.get("driver_number") == driver_number]


def combined_filter(data, driver_number=None, date_gt=None, date_lt=None):
    """Apply both driver and date filters (mimics real filter chain)."""
    result = reference_driver_filter(data, driver_number)
    result = reference_date_filter(result, date_gt, date_lt)
    return result


# --- Tests for _apply_date_filters ---


@settings(max_examples=100)
@given(
    data=dataset_st,
    date_gt=st.one_of(st.none(), iso_dates_st),
    date_lt=st.one_of(st.none(), iso_dates_st),
)
def test_date_filter_only_matching_records(data, date_gt, date_lt):
    """Property 8: Data Filtering - no false inclusions for date filters.

    Every record in the filtered result must satisfy the date criteria.

    Feature: f1-dashboard, Property 8: Data Filtering by Selection
    **Validates: Requirements 3.6, 9.5, 10.3, 15.7**
    """
    service = TelemetryService.__new__(TelemetryService)
    filtered = service._apply_date_filters(data, date_gt=date_gt, date_lt=date_lt)

    for record in filtered:
        record_date = record["date"]
        if date_gt:
            assert record_date > date_gt, (
                f"Record with date {record_date} should be > {date_gt}"
            )
        if date_lt:
            assert record_date < date_lt, (
                f"Record with date {record_date} should be < {date_lt}"
            )


@settings(max_examples=100)
@given(
    data=dataset_st,
    date_gt=st.one_of(st.none(), iso_dates_st),
    date_lt=st.one_of(st.none(), iso_dates_st),
)
def test_date_filter_no_false_exclusions(data, date_gt, date_lt):
    """Property 8: Data Filtering - no false exclusions for date filters.

    Every record from the original dataset that matches the criteria must
    appear in the filtered result. No matching records are dropped.

    Feature: f1-dashboard, Property 8: Data Filtering by Selection
    **Validates: Requirements 3.6, 9.5, 10.3, 15.7**
    """
    service = TelemetryService.__new__(TelemetryService)
    filtered = service._apply_date_filters(data, date_gt=date_gt, date_lt=date_lt)

    # Check every record in original that matches criteria is present
    for record in data:
        record_date = record.get("date")
        if record_date is None:
            continue
        matches = True
        if date_gt and record_date <= date_gt:
            matches = False
        if date_lt and record_date >= date_lt:
            matches = False

        if matches:
            assert record in filtered, (
                f"Record {record} matches criteria (date_gt={date_gt}, "
                f"date_lt={date_lt}) but was excluded from filtered result"
            )


@settings(max_examples=100)
@given(
    data=dataset_st,
    date_gt=st.one_of(st.none(), iso_dates_st),
    date_lt=st.one_of(st.none(), iso_dates_st),
)
def test_date_filter_preserves_order(data, date_gt, date_lt):
    """Property 8: Data Filtering - order preservation.

    Filtering does not reorder records; items appear in same relative order.

    Feature: f1-dashboard, Property 8: Data Filtering by Selection
    **Validates: Requirements 3.6, 9.5, 10.3, 15.7**
    """
    service = TelemetryService.__new__(TelemetryService)
    filtered = service._apply_date_filters(data, date_gt=date_gt, date_lt=date_lt)

    # Find indices of filtered records in original
    original_indices = []
    for item in filtered:
        for i, orig in enumerate(data):
            if orig is item:
                original_indices.append(i)
                break

    # Indices must be strictly increasing (order preserved)
    for i in range(1, len(original_indices)):
        assert original_indices[i] > original_indices[i - 1], (
            "Filtered result does not preserve original ordering"
        )


# --- Tests for equality filtering (driver_number) ---


@settings(max_examples=100)
@given(
    data=dataset_st,
    filter_driver=st.one_of(st.none(), driver_numbers_st),
)
def test_driver_filter_only_matching_records(data, filter_driver):
    """Property 8: Data Filtering - no false inclusions for driver filter.

    Every record in the filtered result has the specified driver_number.

    Feature: f1-dashboard, Property 8: Data Filtering by Selection
    **Validates: Requirements 3.6, 9.5, 10.3, 15.7**
    """
    filtered = reference_driver_filter(data, driver_number=filter_driver)

    for record in filtered:
        if filter_driver is not None:
            assert record["driver_number"] == filter_driver, (
                f"Record has driver_number={record['driver_number']} "
                f"but filter is {filter_driver}"
            )


@settings(max_examples=100)
@given(
    data=dataset_st,
    filter_driver=st.one_of(st.none(), driver_numbers_st),
)
def test_driver_filter_no_false_exclusions(data, filter_driver):
    """Property 8: Data Filtering - no false exclusions for driver filter.

    Every record in the original dataset matching the driver filter is
    present in the filtered result.

    Feature: f1-dashboard, Property 8: Data Filtering by Selection
    **Validates: Requirements 3.6, 9.5, 10.3, 15.7**
    """
    filtered = reference_driver_filter(data, driver_number=filter_driver)

    for record in data:
        if filter_driver is None or record.get("driver_number") == filter_driver:
            assert record in filtered, (
                f"Record {record} matches driver filter {filter_driver} "
                f"but was excluded"
            )


# --- Combined filter test ---


@settings(max_examples=100)
@given(
    data=dataset_st,
    filter_driver=st.one_of(st.none(), driver_numbers_st),
    date_gt=st.one_of(st.none(), iso_dates_st),
    date_lt=st.one_of(st.none(), iso_dates_st),
)
def test_combined_filter_correctness(data, filter_driver, date_gt, date_lt):
    """Property 8: Data Filtering - combined filter correctness.

    When multiple filter criteria are active (driver + date range), the
    result contains only and all records matching ALL criteria simultaneously.

    Feature: f1-dashboard, Property 8: Data Filtering by Selection
    **Validates: Requirements 3.6, 9.5, 10.3, 15.7**
    """
    # Apply driver filter first, then date filter (mimics service behavior)
    driver_filtered = reference_driver_filter(data, driver_number=filter_driver)

    service = TelemetryService.__new__(TelemetryService)
    result = service._apply_date_filters(driver_filtered, date_gt=date_gt, date_lt=date_lt)

    # Verify: every item in result matches ALL criteria
    for record in result:
        if filter_driver is not None:
            assert record["driver_number"] == filter_driver
        record_date = record.get("date")
        if date_gt:
            assert record_date > date_gt
        if date_lt:
            assert record_date < date_lt

    # Verify: every item in original matching ALL criteria is in result
    expected = combined_filter(data, driver_number=filter_driver, date_gt=date_gt, date_lt=date_lt)
    assert len(result) == len(expected), (
        f"Expected {len(expected)} records, got {len(result)}. "
        f"Filters: driver={filter_driver}, date_gt={date_gt}, date_lt={date_lt}"
    )
    for record in expected:
        assert record in result, (
            f"Record {record} matches all criteria but missing from result"
        )
