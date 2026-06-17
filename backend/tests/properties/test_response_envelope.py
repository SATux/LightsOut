"""Property-based tests for Response Envelope Consistency.

Feature: f1-dashboard, Property 19: Response Envelope Consistency

**Validates: Requirements 15.3**

Tests that every API response contains exactly `data` (array), `metadata` (object),
and `error` (null or object) keys, with metadata always containing `last_updated`
and `is_stale` fields.
"""

from datetime import datetime, timezone

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.models.schemas import APIResponse, ErrorDetail, ResponseMetadata
from app.utils.errors import _build_error_response


# --- Strategies ---

data_strategy = st.lists(
    st.dictionaries(
        st.text(min_size=1, max_size=5),
        st.text(min_size=1, max_size=10),
    ),
    max_size=10,
)

is_live_strategy = st.booleans()
is_stale_strategy = st.booleans()

error_code_strategy = st.text(
    min_size=1,
    max_size=30,
    alphabet=st.characters(whitelist_categories=("Lu", "Nd", "Pc")),
)

error_message_strategy = st.text(min_size=1, max_size=100)


@settings(max_examples=100)
@given(
    data=data_strategy,
    is_live=is_live_strategy,
    is_stale=is_stale_strategy,
)
def test_success_response_envelope_has_exactly_three_keys(
    data: list,
    is_live: bool,
    is_stale: bool,
):
    """Property 19: Response Envelope Consistency - success envelope structure.

    For any successful API response, the serialized JSON body contains exactly
    three top-level keys: "data", "metadata", and "error".

    Feature: f1-dashboard, Property 19: Response Envelope Consistency
    **Validates: Requirements 15.3**
    """
    metadata = ResponseMetadata(
        last_updated=datetime.now(timezone.utc),
        is_live=is_live,
        is_stale=is_stale,
    )
    response = APIResponse(data=data, metadata=metadata, error=None)
    serialized = response.model_dump(mode="json")

    # Property 1: Exactly 3 top-level keys
    assert set(serialized.keys()) == {"data", "metadata", "error"}

    # Property 2: "data" is always a list
    assert isinstance(serialized["data"], list)

    # Property 3: "metadata" is an object with at least "last_updated" and "is_stale"
    assert isinstance(serialized["metadata"], dict)
    assert "last_updated" in serialized["metadata"]
    assert "is_stale" in serialized["metadata"]

    # Property 4: "error" is null on success
    assert serialized["error"] is None


@settings(max_examples=100)
@given(
    data=data_strategy,
    is_live=is_live_strategy,
    is_stale=is_stale_strategy,
    error_code=error_code_strategy,
    error_message=error_message_strategy,
)
def test_error_response_envelope_has_exactly_three_keys(
    data: list,
    is_live: bool,
    is_stale: bool,
    error_code: str,
    error_message: str,
):
    """Property 19: Response Envelope Consistency - error envelope structure.

    For any failed API response, the serialized JSON body contains exactly
    three top-level keys with "error" being an object containing "code" and "message".

    Feature: f1-dashboard, Property 19: Response Envelope Consistency
    **Validates: Requirements 15.3**
    """
    metadata = ResponseMetadata(
        last_updated=datetime.now(timezone.utc),
        is_live=is_live,
        is_stale=is_stale,
    )
    error = ErrorDetail(code=error_code, message=error_message)
    response = APIResponse(data=data, metadata=metadata, error=error)
    serialized = response.model_dump(mode="json")

    # Property 1: Exactly 3 top-level keys
    assert set(serialized.keys()) == {"data", "metadata", "error"}

    # Property 2: "data" is always a list
    assert isinstance(serialized["data"], list)

    # Property 3: "metadata" is an object with at least "last_updated" and "is_stale"
    assert isinstance(serialized["metadata"], dict)
    assert "last_updated" in serialized["metadata"]
    assert "is_stale" in serialized["metadata"]

    # Property 4: "error" is an object with "code" and "message" on failure
    assert isinstance(serialized["error"], dict)
    assert "code" in serialized["error"]
    assert "message" in serialized["error"]
    assert serialized["error"]["code"] == error_code
    assert serialized["error"]["message"] == error_message


@settings(max_examples=100)
@given(
    error_code=error_code_strategy,
    error_message=error_message_strategy,
    status_code=st.integers(min_value=400, max_value=599),
)
def test_error_handler_produces_consistent_envelope(
    error_code: str,
    error_message: str,
    status_code: int,
):
    """Property 19: Response Envelope Consistency - exception handler output.

    For any error raised through the FastAPI exception handler, the resulting
    JSON response body follows the same envelope structure.

    Feature: f1-dashboard, Property 19: Response Envelope Consistency
    **Validates: Requirements 15.3**
    """
    response = _build_error_response(
        status_code=status_code,
        error_code=error_code,
        message=error_message,
    )
    content = response.body.decode("utf-8")

    import json

    body = json.loads(content)

    # Property 1: Exactly 3 top-level keys
    assert set(body.keys()) == {"data", "metadata", "error"}

    # Property 2: "data" is always a list
    assert isinstance(body["data"], list)
    assert body["data"] == []

    # Property 3: "metadata" is an object with at least "last_updated" and "is_stale"
    assert isinstance(body["metadata"], dict)
    assert "last_updated" in body["metadata"]
    assert "is_stale" in body["metadata"]

    # Property 4: "error" is an object with "code" and "message" on failure
    assert isinstance(body["error"], dict)
    assert "code" in body["error"]
    assert "message" in body["error"]
    assert body["error"]["code"] == error_code
    assert body["error"]["message"] == error_message

    # Verify the HTTP status code is set correctly
    assert response.status_code == status_code
