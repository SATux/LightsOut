"""Aggregation utility for the F1 Dashboard API.

Provides functions to compute statistical aggregates (min, max, average, count)
for collections of numeric values such as pit durations and lap times.
"""


def aggregate_stats(values: list[float]) -> dict:
    """Compute min, max, average, and count for a list of values.

    Args:
        values: A list of numeric values to aggregate.

    Returns:
        A dictionary with keys:
        - min: The minimum value, or None if empty.
        - max: The maximum value, or None if empty.
        - average: The arithmetic mean, or None if empty.
        - count: The number of input values.
    """
    if not values:
        return {"min": None, "max": None, "average": None, "count": 0}
    return {
        "min": min(values),
        "max": max(values),
        "average": sum(values) / len(values),
        "count": len(values),
    }
