"""Property-based tests for Pagination Correctness.

Feature: f1-dashboard, Property 22: Pagination Correctness

**Validates: Requirements 22.1**

Tests that for any dataset of size N, requesting page P with page_size S returns
exactly min(S, N - (P-1)*S) records (or 0 if P exceeds total pages), and the
union of all pages equals the complete dataset with no duplicates or omissions.
The metadata total_count equals N.
"""

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.utils.pagination import paginate


@settings(max_examples=100)
@given(
    dataset_size=st.integers(min_value=0, max_value=200),
    page_size=st.integers(min_value=1, max_value=100),
    page=st.integers(min_value=1, max_value=50),
)
def test_page_returns_correct_number_of_records(
    dataset_size: int, page_size: int, page: int
):
    """Property 22: Pagination Correctness - page size invariant.

    For any dataset of size N, requesting page P with page_size S returns
    exactly min(S, N - (P-1)*S) records, or 0 if P exceeds total pages.

    Feature: f1-dashboard, Property 22: Pagination Correctness
    **Validates: Requirements 22.1**
    """
    items = list(range(dataset_size))

    page_items, total_count = paginate(items, page=page, page_size=page_size)

    # total_count must equal actual dataset size
    assert total_count == dataset_size

    # Calculate expected page length
    start = (page - 1) * page_size
    if start >= dataset_size:
        expected_len = 0
    else:
        expected_len = min(page_size, dataset_size - start)

    assert len(page_items) == expected_len, (
        f"Page {page} with page_size {page_size} from dataset of {dataset_size}: "
        f"expected {expected_len} items, got {len(page_items)}"
    )


@settings(max_examples=100)
@given(
    dataset_size=st.integers(min_value=0, max_value=200),
    page_size=st.integers(min_value=1, max_value=100),
)
def test_union_of_all_pages_equals_full_dataset(dataset_size: int, page_size: int):
    """Property 22: Pagination Correctness - completeness invariant.

    The union of all pages equals the complete dataset with no duplicates
    or omissions.

    Feature: f1-dashboard, Property 22: Pagination Correctness
    **Validates: Requirements 22.1**
    """
    items = list(range(dataset_size))

    # Calculate total number of pages
    if dataset_size == 0:
        total_pages = 0
    else:
        total_pages = (dataset_size + page_size - 1) // page_size

    # Collect all items from all pages
    all_page_items = []
    for p in range(1, total_pages + 1):
        page_items, total_count = paginate(items, page=p, page_size=page_size)
        assert total_count == dataset_size
        all_page_items.extend(page_items)

    # Union of all pages must equal the full dataset
    assert all_page_items == items, (
        f"Union of all pages does not match original dataset. "
        f"Dataset size: {dataset_size}, page_size: {page_size}, "
        f"got {len(all_page_items)} items instead of {dataset_size}"
    )


@settings(max_examples=100)
@given(
    dataset_size=st.integers(min_value=1, max_value=200),
    page_size=st.integers(min_value=1, max_value=100),
)
def test_no_duplicates_across_pages(dataset_size: int, page_size: int):
    """Property 22: Pagination Correctness - no duplicates invariant.

    No item appears on more than one page when iterating through all pages.

    Feature: f1-dashboard, Property 22: Pagination Correctness
    **Validates: Requirements 22.1**
    """
    # Use unique items to make duplicate detection meaningful
    items = list(range(dataset_size))

    total_pages = (dataset_size + page_size - 1) // page_size

    seen_items = set()
    for p in range(1, total_pages + 1):
        page_items, _ = paginate(items, page=p, page_size=page_size)
        for item in page_items:
            assert item not in seen_items, (
                f"Duplicate item {item} found on page {p}. "
                f"Dataset size: {dataset_size}, page_size: {page_size}"
            )
            seen_items.add(item)

    # All items should have been seen
    assert seen_items == set(items)


@settings(max_examples=100)
@given(
    dataset_size=st.integers(min_value=0, max_value=200),
    page_size=st.integers(min_value=1, max_value=100),
    page=st.integers(min_value=1, max_value=50),
)
def test_total_count_equals_dataset_size(
    dataset_size: int, page_size: int, page: int
):
    """Property 22: Pagination Correctness - metadata invariant.

    The total_count metadata always equals the actual dataset size N,
    regardless of which page is requested.

    Feature: f1-dashboard, Property 22: Pagination Correctness
    **Validates: Requirements 22.1**
    """
    items = list(range(dataset_size))

    _, total_count = paginate(items, page=page, page_size=page_size)

    assert total_count == dataset_size, (
        f"total_count should be {dataset_size}, got {total_count} "
        f"(page={page}, page_size={page_size})"
    )
