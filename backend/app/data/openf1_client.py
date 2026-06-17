"""Typed async HTTP client for the OpenF1 API.

Provides methods for each OpenF1 endpoint with configurable timeout,
retry with exponential backoff, and optional API key header injection.
"""

import asyncio
from typing import Any, Optional

import httpx

from app.config import Settings, get_settings
from app.utils.errors import OpenF1Error
from app.utils.logging import get_logger

logger = get_logger(__name__)

# Retry configuration
MAX_RETRIES = 3
INITIAL_BACKOFF = 1.0  # seconds
MAX_BACKOFF = 30.0  # seconds
BACKOFF_MULTIPLIER = 2.0
REQUEST_TIMEOUT = 30.0  # seconds


class OpenF1Client:
    """Async HTTP client for the OpenF1 API with retry and timeout handling."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        """Initialize the client with settings.

        Args:
            settings: Application settings. Uses default settings if not provided.
        """
        self._settings = settings or get_settings()
        headers: dict[str, str] = {}
        if self._settings.API_KEY:
            headers["Authorization"] = f"Bearer {self._settings.API_KEY}"

        self._client = httpx.AsyncClient(
            base_url=self._settings.OPENF1_BASE_URL,
            headers=headers,
            timeout=httpx.Timeout(REQUEST_TIMEOUT),
        )

    async def _request(
        self, endpoint: str, params: Optional[dict[str, Any]] = None
    ) -> list[dict[str, Any]]:
        """Make a GET request with retry and exponential backoff.

        Args:
            endpoint: The API endpoint path (e.g., "/drivers").
            params: Optional query parameters.

        Returns:
            The JSON response as a list of dicts.

        Raises:
            OpenF1Error: On timeout, HTTP error, or exhausted retries.
        """
        # Filter out None values from params
        clean_params: dict[str, Any] = {}
        if params:
            clean_params = {k: v for k, v in params.items() if v is not None}

        backoff = INITIAL_BACKOFF
        last_exception: Optional[Exception] = None

        for attempt in range(MAX_RETRIES + 1):
            try:
                response = await self._client.get(endpoint, params=clean_params)
                response.raise_for_status()
                return response.json()

            except httpx.TimeoutException as exc:
                last_exception = exc
                logger.warning(
                    "openf1_timeout",
                    endpoint=endpoint,
                    attempt=attempt + 1,
                    max_retries=MAX_RETRIES,
                )

            except httpx.HTTPStatusError as exc:
                last_exception = exc
                # Don't retry client errors (4xx) except 429
                if 400 <= exc.response.status_code < 500 and exc.response.status_code != 429:
                    raise OpenF1Error(
                        message=f"OpenF1 API error: {exc.response.status_code} for {endpoint}",
                        details={"endpoint": endpoint, "status_code": exc.response.status_code},
                    ) from exc
                logger.warning(
                    "openf1_http_error",
                    endpoint=endpoint,
                    status_code=exc.response.status_code,
                    attempt=attempt + 1,
                    max_retries=MAX_RETRIES,
                )

            except httpx.HTTPError as exc:
                last_exception = exc
                logger.warning(
                    "openf1_request_error",
                    endpoint=endpoint,
                    error=str(exc),
                    attempt=attempt + 1,
                    max_retries=MAX_RETRIES,
                )

            # If we haven't exhausted retries, wait with backoff
            if attempt < MAX_RETRIES:
                await asyncio.sleep(backoff)
                backoff = min(backoff * BACKOFF_MULTIPLIER, MAX_BACKOFF)

        # All retries exhausted
        error_msg = f"OpenF1 API request failed after {MAX_RETRIES + 1} attempts for {endpoint}"
        if last_exception:
            error_msg += f": {last_exception}"
        raise OpenF1Error(
            message=error_msg,
            details={"endpoint": endpoint, "last_error": str(last_exception)},
        )

    async def get_car_data(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
        date_gt: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        """Fetch car telemetry data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
            date_gt: Optional date filter (records after this timestamp).
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
            "date>": date_gt,
        }
        return await self._request("/car_data", params)

    async def get_drivers(
        self,
        session_key: int,
    ) -> list[dict[str, Any]]:
        """Fetch driver information for a session.

        Args:
            session_key: The session identifier.
        """
        params: dict[str, Any] = {"session_key": session_key}
        return await self._request("/drivers", params)

    async def get_intervals(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch interval/gap data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
        }
        return await self._request("/intervals", params)

    async def get_laps(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
        lap_number: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch lap timing data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
            lap_number: Optional lap number filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
            "lap_number": lap_number,
        }
        return await self._request("/laps", params)

    async def get_location(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
        date_gt: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        """Fetch car position coordinates.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
            date_gt: Optional date filter (records after this timestamp).
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
            "date>": date_gt,
        }
        return await self._request("/location", params)

    async def get_meetings(
        self,
        year: Optional[int] = None,
        meeting_key: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch meeting/event information.

        Args:
            year: Optional year filter.
            meeting_key: Optional meeting key filter.
        """
        params: dict[str, Any] = {
            "year": year,
            "meeting_key": meeting_key,
        }
        return await self._request("/meetings", params)

    async def get_pit_stops(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch pit stop data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
        }
        return await self._request("/pit", params)

    async def get_positions(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch position history data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
        }
        return await self._request("/position", params)

    async def get_race_control(
        self,
        session_key: int,
        category: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        """Fetch race control messages.

        Args:
            session_key: The session identifier.
            category: Optional message category filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "category": category,
        }
        return await self._request("/race_control", params)

    async def get_sessions(
        self,
        session_key: Optional[int] = None,
        meeting_key: Optional[int] = None,
        session_type: Optional[str] = None,
        year: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch session information.

        Args:
            session_key: Optional session key filter.
            meeting_key: Optional meeting key filter.
            session_type: Optional session type filter (e.g., "Race", "Qualifying").
            year: Optional year filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "meeting_key": meeting_key,
            "session_type": session_type,
            "year": year,
        }
        return await self._request("/sessions", params)

    async def get_stints(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch tyre stint data.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
        }
        return await self._request("/stints", params)

    async def get_team_radio(
        self,
        session_key: int,
        driver_number: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        """Fetch team radio recordings.

        Args:
            session_key: The session identifier.
            driver_number: Optional driver number filter.
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "driver_number": driver_number,
        }
        return await self._request("/team_radio", params)

    async def get_weather(
        self,
        session_key: int,
        date_gt: Optional[str] = None,
    ) -> list[dict[str, Any]]:
        """Fetch weather condition data.

        Args:
            session_key: The session identifier.
            date_gt: Optional date filter (records after this timestamp).
        """
        params: dict[str, Any] = {
            "session_key": session_key,
            "date>": date_gt,
        }
        return await self._request("/weather", params)

    async def close(self) -> None:
        """Close the underlying HTTP client and release resources."""
        await self._client.aclose()
