"""Pydantic response and request models for the F1 Dashboard API.

Defines the consistent API response envelope and all domain-specific
data models used across backend endpoints.
"""

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel


# --- Response Envelope ---


class ResponseMetadata(BaseModel):
    """Metadata included in every API response."""

    session_key: Optional[int] = None
    is_live: bool = False
    last_updated: datetime
    is_stale: bool = False
    total_count: Optional[int] = None
    page: int = 1
    page_size: int = 100


class ErrorDetail(BaseModel):
    """Error information returned when a request fails."""

    code: str
    message: str


class APIResponse(BaseModel):
    """Consistent JSON envelope for all API responses.

    Every endpoint returns this structure with:
    - data: payload array
    - metadata: session info, timestamps, pagination
    - error: null on success, ErrorDetail on failure
    """

    data: List[Any]
    metadata: ResponseMetadata
    error: Optional[ErrorDetail] = None


# --- Domain Models: Telemetry ---


class CarDataPoint(BaseModel):
    """A single telemetry sample from a car."""

    date: datetime
    driver_number: int
    speed: Optional[int] = None
    rpm: Optional[int] = None
    throttle: Optional[int] = None
    brake: Optional[int] = None
    drs: Optional[int] = None
    n_gear: Optional[int] = None


# --- Domain Models: Timing ---


class LapData(BaseModel):
    """Lap timing and sector split data for a driver."""

    driver_number: int
    lap_number: int
    lap_duration: Optional[float] = None
    duration_sector_1: Optional[float] = None
    duration_sector_2: Optional[float] = None
    duration_sector_3: Optional[float] = None
    is_pit_out_lap: bool = False
    is_personal_best: bool = False
    is_valid: bool = True


# --- Domain Models: Drivers ---


class DriverInfo(BaseModel):
    """Driver identification and team information."""

    driver_number: int
    full_name: str
    name_acronym: Optional[str] = None
    team_name: Optional[str] = None
    team_colour: Optional[str] = None
    country_code: Optional[str] = None
    headshot_url: Optional[str] = None


# --- Domain Models: Weather ---


class WeatherData(BaseModel):
    """Weather conditions at a point in time during a session."""

    date: datetime
    air_temperature: Optional[float] = None
    track_temperature: Optional[float] = None
    humidity: Optional[float] = None
    wind_speed: Optional[float] = None
    wind_direction: Optional[int] = None
    pressure: Optional[float] = None
    rainfall: bool = False


# --- Domain Models: Sessions & Meetings ---


class MeetingInfo(BaseModel):
    """A Formula 1 event weekend (Grand Prix)."""

    meeting_key: int
    meeting_name: str
    meeting_official_name: Optional[str] = None
    circuit_key: Optional[int] = None
    circuit_short_name: Optional[str] = None
    country_name: Optional[str] = None
    year: int
    date_start: Optional[str] = None


class SessionInfo(BaseModel):
    """A specific session within a meeting."""

    session_key: int
    meeting_key: int
    session_name: str
    session_type: str
    date_start: Optional[str] = None
    date_end: Optional[str] = None
    status: Optional[str] = None


# --- Domain Models: Position & Intervals ---


class IntervalData(BaseModel):
    """Time gaps between a driver and others."""

    driver_number: int
    date: datetime
    gap_to_leader: Optional[float] = None
    interval_to_ahead: Optional[float] = None


class PositionData(BaseModel):
    """A driver's position at a point in time."""

    driver_number: int
    date: datetime
    position: int


# --- Domain Models: Pit Stops & Stints ---


class PitStopData(BaseModel):
    """Pit stop timing information."""

    driver_number: int
    date: datetime
    pit_duration: Optional[float] = None
    lap_number: Optional[int] = None


class StintData(BaseModel):
    """Tyre stint information for a driver."""

    driver_number: int
    stint_number: int
    compound: Optional[str] = None
    lap_start: Optional[int] = None
    lap_end: Optional[int] = None
    tyre_age_at_start: Optional[int] = None


# --- Domain Models: Race Control & Comms ---


class RaceControlMessage(BaseModel):
    """An official race control message."""

    date: datetime
    category: Optional[str] = None
    flag: Optional[str] = None
    message: Optional[str] = None
    driver_number: Optional[int] = None
    lap_number: Optional[int] = None
    scope: Optional[str] = None


class TeamRadioData(BaseModel):
    """A team radio recording entry."""

    driver_number: int
    date: datetime
    recording_url: str


# --- Domain Models: Location ---


class LocationData(BaseModel):
    """Car positional data on the track coordinate system."""

    driver_number: int
    date: datetime
    x: float
    y: float
    z: Optional[float] = None


# --- Domain Models: Live Updates ---


class LiveUpdateResponse(BaseModel):
    """Response for /api/live/updates endpoint.

    Contains delta data for all active data types since the provided timestamp.
    """

    car_data: List[CarDataPoint] = []
    laps: List[LapData] = []
    positions: List[PositionData] = []
    intervals: List[IntervalData] = []
    weather: List[WeatherData] = []
    race_control: List[RaceControlMessage] = []
    team_radio: List[TeamRadioData] = []
    location: List[LocationData] = []
    session_status: str  # live, completed
    current_lap: Optional[int] = None
    elapsed_time: Optional[str] = None


# --- Domain Models: User Preferences ---


class UserPreferences(BaseModel):
    """User-configurable preferences stored in the database."""

    favorite_drivers: List[int] = []
    favorite_teams: List[str] = []
    favorite_tracks: List[str] = []
    default_view_mode: str = "chart"
    theme: str = "dark"
    default_session_type: str = "Race"
    polling_interval_seconds: int = 5
    flag_notifications: List[str] = ["all"]


class PanelLayout(BaseModel):
    """Dashboard panel layout configuration."""

    layout_config: dict = {}


# --- Domain Models: Admin ---


class ApiKeyInfo(BaseModel):
    """API key status information (key value is never exposed)."""

    tier: str = "free"
    configured_at: Optional[datetime] = None


class PruningEvent(BaseModel):
    """Record of a data pruning operation."""

    triggered_at: datetime
    trigger_type: str  # automatic, manual
    sessions_removed: Optional[List[int]] = None
    data_removed_bytes: Optional[int] = None
    new_db_size_bytes: Optional[int] = None


class CacheStats(BaseModel):
    """Cache storage statistics."""

    total_sessions: int
    total_size_bytes: int
    oldest_entry: Optional[datetime] = None
    newest_entry: Optional[datetime] = None


class HealthInfo(BaseModel):
    """System health metrics."""

    status: str
    uptime: Optional[float] = None
    db_available: bool = True
    db_size_bytes: Optional[int] = None
    polling_active: bool = False
    api_key_configured: bool = False
