"""Pagination utility for the F1 Dashboard API.

Provides a generic paginate function that slices a dataset by page number
and page size, returning the page items and total count metadata.
"""

from typing import List, Tuple, TypeVar

T = TypeVar("T")


def paginate(items: List[T], page: int, page_size: int) -> Tuple[List[T], int]:
    """Paginate a list of items.

    Args:
        items: The full dataset to paginate.
        page: The 1-indexed page number to retrieve.
        page_size: The number of items per page.

    Returns:
        A tuple of (page_items, total_count) where:
        - page_items: The slice of items for the requested page
        - total_count: The total number of items in the dataset

    Raises:
        ValueError: If page < 1 or page_size < 1.
    """
    if page < 1:
        raise ValueError(f"Page must be >= 1, got {page}")
    if page_size < 1:
        raise ValueError(f"Page size must be >= 1, got {page_size}")

    total_count = len(items)
    start = (page - 1) * page_size
    end = start + page_size
    page_items = items[start:end]

    return page_items, total_count
