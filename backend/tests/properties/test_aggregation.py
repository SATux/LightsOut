"""Property-based tests for Data Aggregation Correctness.

Feature: f1-dashboard, Property 14: Data Aggregation Correctness

**Validates: Requirements 7.6, 13.3, 22.3**

Tests that for any collection of numeric values (pit durations, lap times),
the computed minimum is ≤ all values, maximum is ≥ all values, average lies
between min and max, and count equals the number of input records.
"""

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.utils.aggregation import aggregate_stats


@settings(max_examples=100)
@given(
    values=st.lists(
        st.floats(min_value=0.0, max_value=1000.0, allow_nan=False, allow_infinity=False),
        min_size=1,
        max_size=100,
    )
)
def test_min_is_less_than_or_equal_to_all_values(values: list[float]):
    """Property 14: Data Aggregation Correctness - min invariant.

    The computed minimum SHALL be less than or equal to all values in the
    input collection.

    Feature: f1-dashboard, Property 14: Data Aggregation Correctness
    **Validates: Requirements 7.6, 13.3, 22.3**
    """
    result = aggregate_stats(values)

    assert result["min"] is not None
    for v in values:
        assert result["min"] <= v, (
            f"min ({result['min']}) should be <= all values, but found {v}"
        )


@settings(max_examples=100)
@given(
    values=st.lists(
        st.floats(min_value=0.0, max_value=1000.0, allow_nan=False, allow_infinity=False),
        min_size=1,
        max_size=100,
    )
)
def test_max_is_greater_than_or_equal_to_all_values(values: list[float]):
    """Property 14: Data Aggregation Correctness - max invariant.

    The computed maximum SHALL be greater than or equal to all values in the
    input collection.

    Feature: f1-dashboard, Property 14: Data Aggregation Correctness
    **Validates: Requirements 7.6, 13.3, 22.3**
    """
    result = aggregate_stats(values)

    assert result["max"] is not None
    for v in values:
        assert result["max"] >= v, (
            f"max ({result['max']}) should be >= all values, but found {v}"
        )


@settings(max_examples=100)
@given(
    values=st.lists(
        st.floats(min_value=0.0, max_value=1000.0, allow_nan=False, allow_infinity=False),
        min_size=1,
        max_size=100,
    )
)
def test_average_lies_between_min_and_max(values: list[float]):
    """Property 14: Data Aggregation Correctness - average bounds invariant.

    The computed average SHALL lie between the minimum and maximum values
    (inclusive).

    Feature: f1-dashboard, Property 14: Data Aggregation Correctness
    **Validates: Requirements 7.6, 13.3, 22.3**
    """
    result = aggregate_stats(values)

    assert result["average"] is not None
    assert result["min"] <= result["average"] <= result["max"], (
        f"average ({result['average']}) should be between "
        f"min ({result['min']}) and max ({result['max']})"
    )


@settings(max_examples=100)
@given(
    values=st.lists(
        st.floats(min_value=0.0, max_value=1000.0, allow_nan=False, allow_infinity=False),
        min_size=1,
        max_size=100,
    )
)
def test_count_equals_input_size(values: list[float]):
    """Property 14: Data Aggregation Correctness - count invariant.

    The computed count SHALL equal the number of input records.

    Feature: f1-dashboard, Property 14: Data Aggregation Correctness
    **Validates: Requirements 7.6, 13.3, 22.3**
    """
    result = aggregate_stats(values)

    assert result["count"] == len(values), (
        f"count ({result['count']}) should equal input size ({len(values)})"
    )
