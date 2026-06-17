"""Tests for the OpenF1 HTTP client."""

import httpx
import pytest

from app.config import Settings
from app.data.openf1_client import OpenF1Client
from app.utils.errors import OpenF1Error


def make_mock_transport(
    responses: list[httpx.Response] | None = None,
    handler=None,
):
    """Create a mock transport that returns predefined responses or uses a handler."""
    if handler:
        return httpx.MockTransport(handler)

    call_count = {"value": 0}
    response_list = responses or []

    def _handler(request: httpx.Request) -> httpx.Response:
        idx = min(call_count["value"], len(response_list) - 1)
        call_count["value"] += 1
        return response_list[idx]

    return httpx.MockTransport(_handler)


def make_settings(**overrides) -> Settings:
    """Create test settings with sensible defaults."""
    defaults = {
        "OPENF1_BASE_URL": "http://testserver",
        "API_KEY": None,
    }
    defaults.update(overrides)
    return Settings(**defaults)


def make_client_with_transport(transport: httpx.MockTransport, settings: Settings) -> OpenF1Client:
    """Create an OpenF1Client with a custom transport for testing."""
    client = OpenF1Client(settings=settings)
    # Replace the internal httpx client with one that uses the mock transport
    client._client = httpx.AsyncClient(
        transport=transport,
        base_url=settings.OPENF1_BASE_URL,
        headers=client._client.headers,
        timeout=client._client.timeout,
    )
    return client


@pytest.mark.asyncio
async def test_successful_response_parsing():
    """Test that a successful JSON response is correctly parsed."""
    expected_data = [
        {"driver_number": 1, "name_acronym": "VER"},
        {"driver_number": 44, "name_acronym": "HAM"},
    ]

    transport = make_mock_transport(
        responses=[httpx.Response(200, json=expected_data)]
    )
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        result = await client.get_drivers(session_key=9159)
        assert result == expected_data
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_successful_response_with_query_params():
    """Test that query parameters are correctly passed."""
    expected_data = [{"lap_number": 1, "lap_duration": 92.5}]

    requests_made: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests_made.append(request)
        return httpx.Response(200, json=expected_data)

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        result = await client.get_laps(session_key=9159, driver_number=1, lap_number=5)
        assert result == expected_data
        # Verify query params were sent
        assert "session_key=9159" in str(requests_made[0].url)
        assert "driver_number=1" in str(requests_made[0].url)
        assert "lap_number=5" in str(requests_made[0].url)
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_none_params_are_excluded():
    """Test that None-valued parameters are not sent in the request."""
    requests_made: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests_made.append(request)
        return httpx.Response(200, json=[])

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        await client.get_laps(session_key=9159, driver_number=None, lap_number=None)
        url_str = str(requests_made[0].url)
        assert "driver_number" not in url_str
        assert "lap_number" not in url_str
        assert "session_key=9159" in url_str
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_timeout_raises_openf1_error(monkeypatch):
    """Test that a timeout results in OpenF1Error after retries are exhausted."""
    import app.data.openf1_client as client_module

    # Speed up retries for tests
    monkeypatch.setattr(client_module, "MAX_RETRIES", 1)
    monkeypatch.setattr(client_module, "INITIAL_BACKOFF", 0.01)

    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Connection timed out")

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        with pytest.raises(OpenF1Error) as exc_info:
            await client.get_drivers(session_key=9159)
        assert "failed after" in exc_info.value.message
        assert "/drivers" in exc_info.value.message
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_retry_behavior_on_server_error(monkeypatch):
    """Test that 5xx errors are retried and eventually succeed."""
    import app.data.openf1_client as client_module

    monkeypatch.setattr(client_module, "INITIAL_BACKOFF", 0.01)

    call_count = {"value": 0}
    expected_data = [{"session_key": 9159}]

    def handler(request: httpx.Request) -> httpx.Response:
        call_count["value"] += 1
        if call_count["value"] <= 2:
            return httpx.Response(503, text="Service Unavailable")
        return httpx.Response(200, json=expected_data)

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        result = await client.get_sessions(session_key=9159)
        assert result == expected_data
        assert call_count["value"] == 3  # 2 failures + 1 success
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_retry_exhausted_raises_openf1_error(monkeypatch):
    """Test that exhausted retries on server errors raise OpenF1Error."""
    import app.data.openf1_client as client_module

    monkeypatch.setattr(client_module, "MAX_RETRIES", 2)
    monkeypatch.setattr(client_module, "INITIAL_BACKOFF", 0.01)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="Internal Server Error")

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        with pytest.raises(OpenF1Error) as exc_info:
            await client.get_weather(session_key=9159)
        assert "failed after" in exc_info.value.message
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_client_error_not_retried():
    """Test that 4xx errors (except 429) are not retried."""
    call_count = {"value": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        call_count["value"] += 1
        return httpx.Response(404, text="Not Found")

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        with pytest.raises(OpenF1Error) as exc_info:
            await client.get_drivers(session_key=9999)
        assert "404" in exc_info.value.message
        assert call_count["value"] == 1  # No retries for 4xx
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_429_is_retried(monkeypatch):
    """Test that 429 (rate limit) responses are retried."""
    import app.data.openf1_client as client_module

    monkeypatch.setattr(client_module, "INITIAL_BACKOFF", 0.01)

    call_count = {"value": 0}
    expected_data = [{"driver_number": 1}]

    def handler(request: httpx.Request) -> httpx.Response:
        call_count["value"] += 1
        if call_count["value"] == 1:
            return httpx.Response(429, text="Too Many Requests")
        return httpx.Response(200, json=expected_data)

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        result = await client.get_drivers(session_key=9159)
        assert result == expected_data
        assert call_count["value"] == 2
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_api_key_injected_in_headers():
    """Test that the API key is sent as a Bearer token when configured."""
    requests_made: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests_made.append(request)
        return httpx.Response(200, json=[])

    transport = make_mock_transport(handler=handler)
    settings = make_settings(API_KEY="test-api-key-123")
    client = make_client_with_transport(transport, settings)

    try:
        await client.get_drivers(session_key=9159)
        auth_header = requests_made[0].headers.get("authorization")
        assert auth_header == "Bearer test-api-key-123"
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_no_api_key_no_auth_header():
    """Test that no Authorization header is sent when API key is not configured."""
    requests_made: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests_made.append(request)
        return httpx.Response(200, json=[])

    transport = make_mock_transport(handler=handler)
    settings = make_settings(API_KEY=None)
    client = make_client_with_transport(transport, settings)

    try:
        await client.get_drivers(session_key=9159)
        auth_header = requests_made[0].headers.get("authorization")
        assert auth_header is None
    finally:
        await client.close()


@pytest.mark.asyncio
async def test_all_endpoint_methods_exist():
    """Test that all expected endpoint methods are present on the client."""
    settings = make_settings()
    client = OpenF1Client(settings=settings)

    expected_methods = [
        "get_car_data",
        "get_drivers",
        "get_intervals",
        "get_laps",
        "get_location",
        "get_meetings",
        "get_pit_stops",
        "get_positions",
        "get_race_control",
        "get_sessions",
        "get_stints",
        "get_team_radio",
        "get_weather",
        "close",
    ]

    for method_name in expected_methods:
        assert hasattr(client, method_name), f"Missing method: {method_name}"
        assert callable(getattr(client, method_name))

    await client.close()


@pytest.mark.asyncio
async def test_date_gt_param_sent_correctly():
    """Test that date> parameter is correctly sent in URL."""
    requests_made: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests_made.append(request)
        return httpx.Response(200, json=[])

    transport = make_mock_transport(handler=handler)
    settings = make_settings()
    client = make_client_with_transport(transport, settings)

    try:
        await client.get_car_data(session_key=9159, date_gt="2024-03-24T15:00:00")
        url_str = str(requests_made[0].url)
        # httpx encodes the > character
        assert "date%3E=2024-03-24T15" in url_str or "date>=2024-03-24T15" in url_str
    finally:
        await client.close()
