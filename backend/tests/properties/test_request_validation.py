"""Property-based tests for Request Validation.

Feature: f1-dashboard, Property 20: Request Validation

**Validates: Requirements 15.5**

Tests that invalid parameters return HTTP 4xx status codes, ensuring that
invalid input never receives a 2xx response. FastAPI's built-in validation
produces 422 responses for type/range violations which is the expected behavior.
"""

import asyncio

import pytest
from hypothesis import given, settings, HealthCheck
from hypothesis import strategies as st
from httpx import ASGITransport, AsyncClient

from app.main import create_app

# Create app once for all tests
_app = create_app()


def _run_async(coro):
    """Run an async coroutine synchronously for use within Hypothesis tests."""
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


async def _make_request(path: str) -> int:
    """Make a GET request to the given path and return the status code."""
    transport = ASGITransport(app=_app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get(path)
        return response.status_code


# --- Strategies ---

# Non-integer strings for session_key (which expects int)
invalid_session_key_strategy = st.text(
    min_size=1,
    max_size=20,
    alphabet=st.characters(
        whitelist_categories=("L", "P", "S"),
        blacklist_characters="0123456789",
    ),
)

# Invalid page numbers: zero or negative
invalid_page_strategy = st.integers(max_value=0)

# Invalid page_size: zero/negative or exceeding max (1000 for telemetry, 500 for sessions)
invalid_page_size_strategy = st.one_of(
    st.integers(max_value=0),
    st.integers(min_value=1001, max_value=5000),
)


# --- Property Tests ---


@settings(max_examples=100)
@given(session_key=invalid_session_key_strategy)
def test_invalid_session_key_returns_4xx(session_key: str):
    """Property 20: Request Validation - non-integer session_key.

    For any non-integer session_key parameter, the backend SHALL return
    an HTTP 4xx status code. The response should never be 2xx.

    Feature: f1-dashboard, Property 20: Request Validation
    **Validates: Requirements 15.5**
    """
    # URL-encode the session_key to avoid path issues
    from urllib.parse import quote
    encoded = quote(session_key, safe="")
    status_code = _run_async(_make_request(f"/api/car_data?session_key={encoded}"))

    # Must be a 4xx client error
    assert 400 <= status_code < 500, (
        f"Expected 4xx for invalid session_key '{session_key}', got {status_code}"
    )


@settings(max_examples=100)
@given(page=invalid_page_strategy)
def test_invalid_page_number_returns_4xx(page: int):
    """Property 20: Request Validation - negative or zero page number.

    For any non-positive page number, the backend SHALL return an HTTP 4xx
    status code. The response should never be 2xx.

    Feature: f1-dashboard, Property 20: Request Validation
    **Validates: Requirements 15.5**
    """
    status_code = _run_async(_make_request(f"/api/sessions?page={page}"))

    # Must be a 4xx client error
    assert 400 <= status_code < 500, (
        f"Expected 4xx for invalid page={page}, got {status_code}"
    )


@settings(max_examples=100)
@given(page_size=invalid_page_size_strategy)
def test_invalid_page_size_returns_4xx(page_size: int):
    """Property 20: Request Validation - invalid page_size.

    For any page_size that is zero/negative or exceeds the maximum allowed
    (1000 for telemetry endpoints), the backend SHALL return an HTTP 4xx status code.
    The response should never be 2xx.

    Feature: f1-dashboard, Property 20: Request Validation
    **Validates: Requirements 15.5**
    """
    status_code = _run_async(
        _make_request(f"/api/car_data?session_key=9159&page_size={page_size}")
    )

    # Must be a 4xx client error
    assert 400 <= status_code < 500, (
        f"Expected 4xx for invalid page_size={page_size}, got {status_code}"
    )
