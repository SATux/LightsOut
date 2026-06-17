"""Unit tests for Pydantic response/request models."""
from datetime import datetime

import pytest
from pydantic import ValidationError

from app.models.schemas import (
    APIResponse,
    ApiKeyInfo,
    CacheStats,
    CarDataPoint,
    DriverInfo,
    ErrorDetail,
    HealthInfo,
    IntervalData,
    LapData,
    LiveUpdateResponse,
    LocationData,
    MeetingInfo,
    PanelLayout,
    PitStopData,
    PositionData,
    PruningEvent,
    RaceControlMessage,
    ResponseMetadata,
    SessionInfo,
    StintData,
    TeamRadioData,
    UserPreferences,
    WeatherData,
)


class TestAPIResponseEnvelope:
    """Tests for the consistent API response envelope structure."""

    def test_successful_response_has_three_keys(self):
        meta = ResponseMetadata(last_updated=datetime.now())
        resp = APIResponse(data=[{"id": 1}], metadata=meta)
        dumped = resp.model_dump()
        assert set(dumped.keys()) == {"data", "metadata", "error"}

    def test_successful_response_error_is_none(self):
        meta = ResponseMetadata(last_updated=datetime.now())
        resp = APIResponse(data=[], metadata=meta)
        assert resp.error is None

    def test_error_response_includes_code_and_message(self):
        meta = ResponseMetadata(last_updated=datetime.now(), is_stale=True)
        error = ErrorDetail(code="UPSTREAM_UNAVAILABLE", message="API timeout")
        resp = APIResponse(data=[], metadata=meta, error=error)
        assert resp.error.code == "UPSTREAM_UNAVAILABLE"
        assert resp.error.message == "API timeout"

    def test_metadata_defaults(self):
        meta = ResponseMetadata(last_updated=datetime.now())
        assert meta.session_key is None
        assert meta.is_live is False
        assert meta.is_stale is False
        assert meta.page == 1
        assert meta.page_size == 100


class TestCarDataPoint:
    """Tests for telemetry data model."""

    def test_required_fields(self):
        with pytest.raises(ValidationError):
            CarDataPoint()  # missing date and driver_number

    def test_optional_fields_default_to_none(self):
        cdp = CarDataPoint(date=datetime.now(), driver_number=1)
        assert cdp.speed is None
        assert cdp.rpm is None
        assert cdp.throttle is None
        assert cdp.brake is None
        assert cdp.drs is None
        assert cdp.n_gear is None


class TestLapData:
    """Tests for lap timing model."""

    def test_defaults(self):
        lap = LapData(driver_number=1, lap_number=5)
        assert lap.is_pit_out_lap is False
        assert lap.is_personal_best is False
        assert lap.is_valid is True

    def test_all_sectors_optional(self):
        lap = LapData(driver_number=1, lap_number=1)
        assert lap.duration_sector_1 is None
        assert lap.duration_sector_2 is None
        assert lap.duration_sector_3 is None


class TestDriverInfo:
    """Tests for driver information model."""

    def test_required_fields(self):
        with pytest.raises(ValidationError):
            DriverInfo()

    def test_minimal_valid(self):
        driver = DriverInfo(driver_number=44, full_name="Lewis Hamilton")
        assert driver.name_acronym is None
        assert driver.team_name is None


class TestLiveUpdateResponse:
    """Tests for the live updates endpoint response."""

    def test_all_lists_default_empty(self):
        live = LiveUpdateResponse(session_status="live")
        assert live.car_data == []
        assert live.laps == []
        assert live.positions == []
        assert live.intervals == []
        assert live.weather == []
        assert live.race_control == []
        assert live.team_radio == []
        assert live.location == []

    def test_session_status_required(self):
        with pytest.raises(ValidationError):
            LiveUpdateResponse()


class TestMeetingInfo:
    """Tests for meeting model."""

    def test_required_fields(self):
        meeting = MeetingInfo(meeting_key=1234, meeting_name="Test GP", year=2024)
        assert meeting.circuit_key is None
        assert meeting.date_start is None


class TestSessionInfo:
    """Tests for session model."""

    def test_required_fields(self):
        session = SessionInfo(
            session_key=9159, meeting_key=1234,
            session_name="Race", session_type="Race"
        )
        assert session.status is None
        assert session.date_start is None


class TestUserPreferences:
    """Tests for user preferences model."""

    def test_defaults(self):
        prefs = UserPreferences()
        assert prefs.favorite_drivers == []
        assert prefs.favorite_teams == []
        assert prefs.favorite_tracks == []
        assert prefs.default_view_mode == "chart"
        assert prefs.theme == "dark"
        assert prefs.default_session_type == "Race"
        assert prefs.polling_interval_seconds == 5
        assert prefs.flag_notifications == ["all"]


class TestHealthInfo:
    """Tests for health info model."""

    def test_required_and_defaults(self):
        health = HealthInfo(status="healthy")
        assert health.db_available is True
        assert health.polling_active is False
        assert health.api_key_configured is False
