# Technical Design Document: F1 Dashboard

## Overview

The F1 Dashboard is a full-stack web application providing real-time and historical Formula 1 data visualization. It follows a three-tier architecture: a React single-page application (Frontend), a Python FastAPI server (Backend), and SQLite for persistent storage — all containerized via Docker Compose.

The Backend acts as an intelligent proxy between the Frontend and the [OpenF1 API](https://openf1.org), handling caching, rate limiting, data aggregation, and live polling. The Frontend provides interactive charts, tables, an SVG track map, and configurable dashboard panels.

**Key architectural decisions:**
- HTTP polling (not WebSocket) for live updates at a configurable 5-second default interval
- SQLite for both data cache and application configuration (no external DB dependency)
- Tiered API access: free community tier (rate-limited) vs paid tier (API key unlocks live telemetry)
- Local-only deployment with no authentication required
- SVG-based track visualization rendered from coordinate data

---

## Architecture

### System Context Diagram

```mermaid
graph TB
    User[User Browser] -->|HTTP| Frontend[React Frontend<br/>nginx :3000]
    Frontend -->|REST API| Backend[FastAPI Backend<br/>:8000]
    Backend -->|HTTP REST| OpenF1[OpenF1 API<br/>api.openf1.org]
    Backend -->|Read/Write| SQLite[(SQLite Database)]
```

### Container Architecture

```mermaid
graph TB
    subgraph Docker Compose
        subgraph frontend_container[Frontend Container]
            Nginx[nginx]
            ReactApp[React SPA Build]
        end
        subgraph backend_container[Backend Container]
            FastAPI[FastAPI App]
            Polling[Polling Service]
            Cache[Cache Layer]
            RateLimiter[Rate Limiter]
        end
        subgraph volume[Docker Volume]
            DB[(SQLite DB File)]
        end
    end
    Nginx --> ReactApp
    FastAPI --> Cache
    FastAPI --> RateLimiter
    Polling --> Cache
    Cache --> DB
    RateLimiter --> OpenF1API[OpenF1 API]
```

### Backend Internal Architecture

```mermaid
graph LR
    subgraph API Layer
        Router[FastAPI Routers]
        Middleware[CORS + Error Handling]
    end
    subgraph Service Layer
        SessionSvc[Session Service]
        TelemetrySvc[Telemetry Service]
        TimingSvc[Timing Service]
        LiveSvc[Live Polling Service]
        AdminSvc[Admin Service]
    end
    subgraph Data Layer
        CacheLayer[Cache Layer]
        OpenF1Client[OpenF1 HTTP Client]
        RateLimiter2[Rate Limiter]
        DBRepo[SQLite Repository]
    end

    Router --> SessionSvc
    Router --> TelemetrySvc
    Router --> TimingSvc
    Router --> LiveSvc
    Router --> AdminSvc
    SessionSvc --> CacheLayer
    TelemetrySvc --> CacheLayer
    TimingSvc --> CacheLayer
    LiveSvc --> CacheLayer
    AdminSvc --> DBRepo
    CacheLayer --> DBRepo
    CacheLayer --> OpenF1Client
    OpenF1Client --> RateLimiter2
```

### Data Flow: Live Session Polling

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant BE as Backend
    participant PS as Polling Service
    participant Cache as Cache Layer
    participant API as OpenF1 API

    Note over PS: Background task runs every 5s
    PS->>API: GET /car_data?session_key=X&date>last_ts
    API-->>PS: New telemetry records
    PS->>Cache: Store new records (short TTL)

    FE->>BE: GET /api/live/updates?since=timestamp
    BE->>Cache: Query data newer than timestamp
    Cache-->>BE: Delta records
    BE-->>FE: JSON response with updates + metadata
```

---

## Components and Interfaces

### Backend Components

| Component | Responsibility |
|-----------|---------------|
| **FastAPI Routers** | HTTP endpoint handlers, request validation, response serialization |
| **Session Service** | Session/meeting lookup, live session detection, session state management |
| **Telemetry Service** | Car data retrieval, multi-driver comparison, lap-scoped queries |
| **Timing Service** | Lap times, sector splits, position/interval data |
| **Live Polling Service** | Background task polling OpenF1 during live sessions, delta tracking |
| **Cache Layer** | TTL-based caching logic, cache invalidation, stale data serving |
| **Rate Limiter** | Token bucket algorithm enforcing 3 req/s and 30 req/min for free tier |
| **OpenF1 HTTP Client** | Typed HTTP client for OpenF1 API with retry logic and timeout handling |
| **SQLite Repository** | Database access layer, migrations, query builders, index management |
| **Admin Service** | DB stats, pruning triggers, API key management, health metrics |
| **Preferences Service** | User favorites CRUD, display preferences, panel layout persistence |

### Frontend Components

| Component | Responsibility |
|-----------|---------------|
| **App Shell** | Layout, navigation, responsive breakpoints, theme provider |
| **Session Selector** | Hierarchical year → meeting → session browser |
| **Telemetry Panel** | Time-series charts, multi-driver overlay, channel selection |
| **Timing Panel** | Lap times table, sector splits, color-coded bests |
| **Track Map** | SVG circuit rendering, car position markers, zoom/pan |
| **Strategy Panel** | Pit stops, stint bars, tyre compound visualization |
| **Position Panel** | Running order, intervals, position change chart |
| **Weather Panel** | Current conditions, time-series weather chart |
| **Messages Panel** | Race control feed, flag notifications, team radio player |
| **Settings Panel** | User preferences, favorites, display options, polling config |
| **Admin Panel** | DB stats, pruning controls, API key management, health dashboard |
| **Polling Manager** | Frontend polling orchestration, connectivity state, retry logic |
| **Notification System** | Flag alerts (toast/modal), audio notifications |

### Backend API Contract

All endpoints return a consistent JSON envelope:

```json
{
  "data": [...],
  "metadata": {
    "session_key": 9159,
    "is_live": true,
    "last_updated": "2024-03-24T15:30:00Z",
    "is_stale": false,
    "total_count": 250,
    "page": 1,
    "page_size": 100
  },
  "error": null
}
```

#### Core Endpoints

| Method | Path | Description | Query Params |
|--------|------|-------------|--------------|
| GET | `/api/sessions` | List sessions | `year`, `meeting_key`, `session_type` |
| GET | `/api/meetings` | List meetings/events | `year` |
| GET | `/api/drivers` | List drivers in session | `session_key` |
| GET | `/api/car_data` | Telemetry data | `session_key`, `driver_number`, `lap_number`, `date_gt`, `date_lt` |
| GET | `/api/location` | Car position coordinates | `session_key`, `driver_number`, `date_gt`, `date_lt` |
| GET | `/api/laps` | Lap timing data | `session_key`, `driver_number`, `lap_number` |
| GET | `/api/intervals` | Gap data | `session_key`, `driver_number` |
| GET | `/api/position` | Position history | `session_key`, `driver_number` |
| GET | `/api/pit` | Pit stop data | `session_key`, `driver_number` |
| GET | `/api/stints` | Tyre stint data | `session_key`, `driver_number` |
| GET | `/api/weather` | Weather conditions | `session_key`, `date_gt`, `date_lt` |
| GET | `/api/race_control` | Race control messages | `session_key`, `category`, `driver_number` |
| GET | `/api/team_radio` | Team radio recordings | `session_key`, `driver_number` |

#### Live Updates Endpoint

| Method | Path | Description | Query Params |
|--------|------|-------------|--------------|
| GET | `/api/live/updates` | Incremental updates since timestamp | `since` (ISO timestamp) |

Response includes delta data for all active data types since the provided timestamp.

#### Admin Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/admin/health` | System health metrics |
| GET | `/api/admin/cache/stats` | Cache statistics |
| GET | `/api/admin/cache/sessions` | Cached session list |
| POST | `/api/admin/cache/invalidate` | Invalidate specific cache entries |
| POST | `/api/admin/prune` | Trigger data pruning |
| GET | `/api/admin/prune/history` | Pruning event history |
| GET | `/api/admin/logs` | Recent error logs |
| GET | `/api/admin/export` | Export DB statistics as JSON |
| GET | `/api/admin/api-key` | Get API key status (masked) |
| PUT | `/api/admin/api-key` | Set/update API key |
| DELETE | `/api/admin/api-key` | Remove API key |

#### Preferences Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/preferences` | Get user preferences |
| PUT | `/api/preferences` | Update user preferences |
| GET | `/api/preferences/layout` | Get panel layout config |
| PUT | `/api/preferences/layout` | Save panel layout config |

### Backend Project Structure

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py                 # FastAPI app factory, startup/shutdown events
│   ├── config.py               # Settings from env vars (pydantic-settings)
│   ├── routers/
│   │   ├── sessions.py
│   │   ├── telemetry.py
│   │   ├── timing.py
│   │   ├── live.py
│   │   ├── admin.py
│   │   └── preferences.py
│   ├── services/
│   │   ├── session_service.py
│   │   ├── telemetry_service.py
│   │   ├── timing_service.py
│   │   ├── live_polling_service.py
│   │   ├── admin_service.py
│   │   └── preferences_service.py
│   ├── data/
│   │   ├── cache_layer.py
│   │   ├── openf1_client.py
│   │   ├── rate_limiter.py
│   │   └── repository.py
│   ├── models/
│   │   ├── schemas.py          # Pydantic response/request models
│   │   └── db_models.py        # SQLite table definitions
│   └── utils/
│       ├── logging.py
│       └── errors.py
├── tests/
├── Dockerfile
├── requirements.txt
└── alembic/                    # DB migrations (optional for SQLite)
```

### Frontend Project Structure

```
frontend/
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── api/
│   │   ├── client.ts           # Axios/fetch wrapper
│   │   ├── types.ts            # API response types
│   │   └── hooks/              # React Query hooks per resource
│   ├── components/
│   │   ├── layout/             # AppShell, Sidebar, Navigation
│   │   ├── sessions/           # SessionSelector
│   │   ├── telemetry/          # TelemetryChart, TelemetryTable
│   │   ├── timing/             # LapTimesTable, SectorSplits
│   │   ├── track/              # TrackMap (SVG), CarMarker, Tooltip
│   │   ├── strategy/           # PitStopTable, StintBar, StrategyTimeline
│   │   ├── position/           # StandingsTable, PositionChart
│   │   ├── weather/            # WeatherPanel, WeatherChart
│   │   ├── messages/           # RaceControlFeed, FlagNotification
│   │   ├── radio/              # TeamRadioList, AudioPlayer
│   │   ├── settings/           # PreferencesForm, PollingConfig
│   │   ├── admin/              # AdminDashboard, PruningControls
│   │   └── common/             # Charts, Tables, Notifications, Loaders
│   ├── hooks/
│   │   ├── usePolling.ts       # Polling manager hook
│   │   ├── usePreferences.ts
│   │   └── useNotifications.ts
│   ├── store/                  # Zustand or Context state
│   ├── styles/                 # Global styles, theme, dark mode
│   └── utils/
├── public/
├── Dockerfile
├── nginx.conf
├── package.json
└── vite.config.ts
```

---

## Data Models

### SQLite Schema

#### Sessions & Meetings

```sql
CREATE TABLE meetings (
    meeting_key INTEGER PRIMARY KEY,
    meeting_name TEXT NOT NULL,
    meeting_official_name TEXT,
    circuit_key INTEGER,
    circuit_short_name TEXT,
    country_name TEXT,
    year INTEGER NOT NULL,
    date_start TEXT,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
    session_key INTEGER PRIMARY KEY,
    meeting_key INTEGER NOT NULL REFERENCES meetings(meeting_key),
    session_name TEXT NOT NULL,
    session_type TEXT NOT NULL,
    date_start TEXT,
    date_end TEXT,
    status TEXT DEFAULT 'unknown',  -- upcoming, live, completed
    cached_at TEXT NOT NULL DEFAULT (datetime('now')),
    is_complete BOOLEAN DEFAULT FALSE
);
CREATE INDEX idx_sessions_meeting ON sessions(meeting_key);
CREATE INDEX idx_sessions_status ON sessions(status);
```

#### Drivers

```sql
CREATE TABLE drivers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL REFERENCES sessions(session_key),
    driver_number INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    name_acronym TEXT,
    team_name TEXT,
    team_colour TEXT,
    country_code TEXT,
    headshot_url TEXT,
    cached_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(session_key, driver_number)
);
CREATE INDEX idx_drivers_session ON drivers(session_key);
```

#### Telemetry (Car Data)

```sql
CREATE TABLE car_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    speed INTEGER,
    rpm INTEGER,
    throttle INTEGER,
    brake INTEGER,
    drs INTEGER,
    n_gear INTEGER,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_car_data_session_driver ON car_data(session_key, driver_number);
CREATE INDEX idx_car_data_date ON car_data(session_key, driver_number, date);
```

#### Location Data

```sql
CREATE TABLE location (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    z REAL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_location_session_driver ON location(session_key, driver_number);
CREATE INDEX idx_location_date ON location(session_key, driver_number, date);
```

#### Laps

```sql
CREATE TABLE laps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    lap_number INTEGER NOT NULL,
    lap_duration REAL,
    duration_sector_1 REAL,
    duration_sector_2 REAL,
    duration_sector_3 REAL,
    is_pit_out_lap BOOLEAN,
    st_speed REAL,
    date_start TEXT,
    segments TEXT,  -- JSON array of segment durations
    is_personal_best BOOLEAN DEFAULT FALSE,
    is_valid BOOLEAN DEFAULT TRUE,
    cached_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(session_key, driver_number, lap_number)
);
CREATE INDEX idx_laps_session ON laps(session_key);
CREATE INDEX idx_laps_driver ON laps(session_key, driver_number);
```

#### Intervals & Positions

```sql
CREATE TABLE intervals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    gap_to_leader REAL,
    interval_to_ahead REAL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_intervals_session_driver ON intervals(session_key, driver_number);

CREATE TABLE positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    position INTEGER NOT NULL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_positions_session_driver ON positions(session_key, driver_number);
```

#### Pit Stops & Stints

```sql
CREATE TABLE pit_stops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    pit_duration REAL,
    lap_number INTEGER,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_pit_session_driver ON pit_stops(session_key, driver_number);

CREATE TABLE stints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    stint_number INTEGER NOT NULL,
    compound TEXT,  -- SOFT, MEDIUM, HARD, INTERMEDIATE, WET
    lap_start INTEGER,
    lap_end INTEGER,
    tyre_age_at_start INTEGER,
    cached_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(session_key, driver_number, stint_number)
);
CREATE INDEX idx_stints_session_driver ON stints(session_key, driver_number);
```

#### Weather

```sql
CREATE TABLE weather (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    date TEXT NOT NULL,
    air_temperature REAL,
    track_temperature REAL,
    humidity REAL,
    wind_speed REAL,
    wind_direction INTEGER,
    pressure REAL,
    rainfall BOOLEAN,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_weather_session ON weather(session_key);
CREATE INDEX idx_weather_date ON weather(session_key, date);
```

#### Race Control & Team Radio

```sql
CREATE TABLE race_control (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    date TEXT NOT NULL,
    category TEXT,  -- Flag, SafetyCar, etc.
    flag TEXT,
    message TEXT,
    driver_number INTEGER,
    lap_number INTEGER,
    scope TEXT,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_race_control_session ON race_control(session_key);
CREATE INDEX idx_race_control_category ON race_control(session_key, category);

CREATE TABLE team_radio (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    recording_url TEXT NOT NULL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_team_radio_session ON team_radio(session_key);
CREATE INDEX idx_team_radio_driver ON team_radio(session_key, driver_number);
```

#### Cache Metadata

```sql
CREATE TABLE cache_metadata (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    session_key INTEGER NOT NULL,
    last_fetched TEXT NOT NULL,
    ttl_seconds INTEGER NOT NULL,
    is_complete BOOLEAN DEFAULT FALSE,
    UNIQUE(table_name, session_key)
);
CREATE INDEX idx_cache_meta_lookup ON cache_metadata(table_name, session_key);
```

#### User Preferences & Configuration

```sql
CREATE TABLE user_preferences (
    id INTEGER PRIMARY KEY DEFAULT 1,  -- Single-user app
    favorite_drivers TEXT,  -- JSON array of driver numbers
    favorite_teams TEXT,    -- JSON array of team names
    favorite_tracks TEXT,   -- JSON array of circuit names
    default_view_mode TEXT DEFAULT 'chart',  -- chart | table
    theme TEXT DEFAULT 'dark',  -- dark | light
    default_session_type TEXT DEFAULT 'Race',
    polling_interval_seconds INTEGER DEFAULT 5,
    flag_notifications TEXT DEFAULT '["all"]',  -- JSON array of enabled flag types
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE panel_layout (
    id INTEGER PRIMARY KEY DEFAULT 1,
    layout_config TEXT NOT NULL,  -- JSON object of panel positions/sizes
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

#### API Key & Admin

```sql
CREATE TABLE api_key (
    id INTEGER PRIMARY KEY DEFAULT 1,
    key_value TEXT,  -- Encrypted or plain (local-only deployment)
    tier TEXT DEFAULT 'free',  -- free | paid
    configured_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE pruning_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    triggered_at TEXT NOT NULL,
    trigger_type TEXT NOT NULL,  -- automatic | manual
    sessions_removed TEXT,  -- JSON array of session keys
    data_removed_bytes INTEGER,
    new_db_size_bytes INTEGER
);
```

### Pydantic Response Models (Key Examples)

```python
from pydantic import BaseModel
from typing import Optional, List, Any
from datetime import datetime

class ResponseMetadata(BaseModel):
    session_key: Optional[int] = None
    is_live: bool = False
    last_updated: datetime
    is_stale: bool = False
    total_count: Optional[int] = None
    page: int = 1
    page_size: int = 100

class ErrorDetail(BaseModel):
    code: str
    message: str

class APIResponse(BaseModel):
    data: List[Any]
    metadata: ResponseMetadata
    error: Optional[ErrorDetail] = None

class CarDataPoint(BaseModel):
    date: datetime
    driver_number: int
    speed: Optional[int] = None
    rpm: Optional[int] = None
    throttle: Optional[int] = None
    brake: Optional[int] = None
    drs: Optional[int] = None
    n_gear: Optional[int] = None

class LapData(BaseModel):
    driver_number: int
    lap_number: int
    lap_duration: Optional[float] = None
    duration_sector_1: Optional[float] = None
    duration_sector_2: Optional[float] = None
    duration_sector_3: Optional[float] = None
    is_pit_out_lap: bool = False
    is_personal_best: bool = False
    is_valid: bool = True

class DriverInfo(BaseModel):
    driver_number: int
    full_name: str
    name_acronym: Optional[str] = None
    team_name: Optional[str] = None
    team_colour: Optional[str] = None
    country_code: Optional[str] = None
    headshot_url: Optional[str] = None

class WeatherData(BaseModel):
    date: datetime
    air_temperature: Optional[float] = None
    track_temperature: Optional[float] = None
    humidity: Optional[float] = None
    wind_speed: Optional[float] = None
    wind_direction: Optional[int] = None
    pressure: Optional[float] = None
    rainfall: bool = False

class LiveUpdateResponse(BaseModel):
    """Response for /api/live/updates endpoint"""
    car_data: List[CarDataPoint] = []
    laps: List[LapData] = []
    positions: List[dict] = []
    intervals: List[dict] = []
    weather: List[WeatherData] = []
    race_control: List[dict] = []
    team_radio: List[dict] = []
    location: List[dict] = []
    session_status: str  # live, completed
    current_lap: Optional[int] = None
    elapsed_time: Optional[str] = None
```

### Rate Limiter Design

The rate limiter uses a sliding window algorithm with two windows:

```python
class RateLimiter:
    """
    Token bucket rate limiter for OpenF1 API.
    Free tier: 3 req/s, 30 req/min.
    Paid tier: no limits applied.
    """
    max_per_second: int = 3
    max_per_minute: int = 30
    queue: asyncio.Queue  # Queued requests when at capacity

    async def acquire(self) -> bool:
        """Returns True if request can proceed, False if queued."""

    async def wait_and_execute(self, request_fn):
        """Queue request and execute when capacity available."""
```

### Cache Layer Design

```python
class CacheLayer:
    """
    TTL-based cache backed by SQLite.
    - Live data: short TTL (default 10s)
    - Historical data: long TTL (default 24h)
    - Completed sessions: permanent (no expiry)
    """

    async def get_or_fetch(
        self,
        table: str,
        session_key: int,
        params: dict,
        fetch_fn: Callable
    ) -> tuple[list, bool]:
        """
        Returns (data, is_stale).
        If cache hit and fresh: return cached data.
        If cache hit but expired: fetch new, update cache.
        If cache miss: fetch, store, return.
        If fetch fails: return stale cache if available.
        """
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Session Hierarchy Grouping

*For any* list of session objects with year, meeting_key, and session_type fields, the grouping algorithm SHALL produce a hierarchy where every session appears exactly once, grouped under its correct year and meeting, with no orphaned or duplicated entries.

**Validates: Requirements 1.1**

### Property 2: Default Session Selection

*For any* list of sessions with varying statuses (live, completed, upcoming) and dates, the default selection algorithm SHALL return: (a) the live session if one exists, or (b) the most recently started completed session if no live session exists, or (c) the nearest upcoming session if no completed sessions exist.

**Validates: Requirements 1.4**

### Property 3: Multi-Driver Telemetry Overlay

*For any* set of 1-4 drivers with telemetry data in the same session, the overlay dataset SHALL contain all data points from each selected driver with correct driver attribution, and the total point count SHALL equal the sum of individual driver point counts.

**Validates: Requirements 2.4**

### Property 4: Lap-Scoped Data Filtering

*For any* telemetry dataset and selected lap number, filtering by lap SHALL return only data points whose timestamps fall within that lap's start and end time boundaries, with no points from other laps included.

**Validates: Requirements 2.8**

### Property 5: Sector Times Invariant

*For any* lap with non-null sector durations (sector_1, sector_2, sector_3) and a non-null total lap_duration, the sum of the three sector durations SHALL equal the total lap duration within a tolerance of ±0.01 seconds.

**Validates: Requirements 3.2**

### Property 6: Best Time Detection

*For any* collection of lap data for multiple drivers in a session, the personal best detection SHALL identify the minimum sector/lap time per driver, and the session best detection SHALL identify the overall minimum across all drivers. A time marked as personal best SHALL be less than or equal to all other times for that driver in that sector.

**Validates: Requirements 3.3**

### Property 7: Table Sorting Correctness

*For any* tabular dataset and any sortable column (driver name, lap number, lap time, pit duration), sorting in ascending order SHALL produce a sequence where each element is less than or equal to the next element according to that column's comparison function, and sorting SHALL be stable (preserve relative order of equal elements).

**Validates: Requirements 3.4, 7.4, 17.4**

### Property 8: Data Filtering by Selection

*For any* dataset and any filter criteria (driver selection, team selection, category, date range), the filtered result SHALL contain only records matching all active filter criteria, and SHALL contain every record from the original dataset that matches those criteria (no false exclusions).

**Validates: Requirements 3.6, 9.5, 10.3, 12.3, 15.7, 18.5**

### Property 9: SVG Track Path from Coordinates

*For any* sequence of location coordinates (x, y), the generated SVG path data SHALL reference every coordinate point in sequential order, producing a continuous path that visits all points.

**Validates: Requirements 5.1**

### Property 10: Car Marker Rendering from Position Data

*For any* set of drivers with current location data, the SVG output SHALL contain exactly one marker element per driver, each labeled with the correct driver_number and positioned at the driver's coordinate values.

**Validates: Requirements 5.2**

### Property 11: Consistent Value-to-Style Mapping

*For any* driver, the team color applied SHALL be identical across all views (track markers, timing tables, radio entries, strategy bars). *For any* tyre compound, the color mapping SHALL be deterministic (SOFT→red, MEDIUM→yellow, HARD→white, INTERMEDIATE→green, WET→blue). *For any* race control category, the icon and color SHALL be consistently mapped.

**Validates: Requirements 5.3, 7.5, 9.2, 13.2**

### Property 12: Position Change Direction Detection

*For any* two consecutive position entries for a driver, the gain/loss indicator SHALL show green (gain) when position decreased numerically (moved up), red (loss) when position increased numerically (moved down), and no indicator when position is unchanged.

**Validates: Requirements 6.5**

### Property 13: Strategy Timeline Coverage

*For any* driver's stint data in a completed race, the strategy timeline bar segments SHALL cover all laps from lap 1 to the final lap without gaps between stints and without overlapping lap ranges.

**Validates: Requirements 7.3**

### Property 14: Data Aggregation Correctness

*For any* collection of numeric values (pit durations, lap times), the computed minimum SHALL be less than or equal to all values, the computed maximum SHALL be greater than or equal to all values, the computed average SHALL lie between minimum and maximum, and the count SHALL equal the number of input records.

**Validates: Requirements 7.6, 13.3, 22.3**

### Property 15: Chronological Message Ordering

*For any* list of race control messages with timestamps, the message feed SHALL display them in strictly non-decreasing timestamp order (oldest first for historical, newest first for live feed prepend).

**Validates: Requirements 9.1**

### Property 16: Notification Configuration Filtering

*For any* flag event and any notification configuration (enabled flag types), a notification SHALL fire if and only if the flag type is in the enabled set.

**Validates: Requirements 9.7**

### Property 17: Cache TTL Behavior

*For any* cached data entry, if the current time minus the cached_at timestamp is less than the applicable TTL (10s for live, 24h for historical, infinite for completed sessions), the cache SHALL return the stored data without an API call. If the elapsed time exceeds the TTL (and session is not completed), the cache SHALL trigger a fresh fetch.

**Validates: Requirements 11.2, 11.3, 11.4, 11.5**

### Property 18: Live Updates Delta Query

*For any* timestamp T and any dataset with records having various timestamps, the /api/live/updates response SHALL contain exactly those records with timestamps strictly greater than T, and SHALL contain no records with timestamps less than or equal to T.

**Validates: Requirements 15.2**

### Property 19: Response Envelope Consistency

*For any* successful or failed API response from any backend endpoint, the JSON body SHALL contain exactly three top-level keys: `data` (array), `metadata` (object with `last_updated` and `is_stale` fields), and `error` (null on success, object with `code` and `message` on failure).

**Validates: Requirements 15.3**

### Property 20: Request Validation

*For any* request with invalid parameters (non-integer session_key, negative page number, non-existent driver_number), the backend SHALL return an HTTP 4xx status code with a non-null error object containing a descriptive message, and the `data` array SHALL be empty.

**Validates: Requirements 15.5**

### Property 21: Pruning Preserves Favorites

*For any* pruning operation on the cache, sessions associated with favorite drivers, teams, or tracks in User_Preferences SHALL never be removed, regardless of their age. Only non-favorite sessions SHALL be candidates for removal, processed oldest-first.

**Validates: Requirements 20.2**

### Property 22: Pagination Correctness

*For any* dataset of size N, requesting page P with page_size S SHALL return exactly min(S, N - (P-1)*S) records (or 0 if P exceeds total pages), and the union of all pages SHALL equal the complete dataset with no duplicates or omissions. The metadata `total_count` SHALL equal N.

**Validates: Requirements 22.1**

### Property 23: Downsampling Preserves Peaks

*For any* telemetry dataset exceeding 10,000 points, the downsampled output SHALL preserve all local minimum and maximum values from the original dataset, and the output size SHALL be less than or equal to the target display resolution. No peak value present in the original SHALL be absent from the downsampled result.

**Validates: Requirements 22.2**

### Property 24: Feature Gating by API Key

*For any* API key configuration state (present and valid, or absent), the set of enabled features SHALL be deterministic: with a valid key, live telemetry (car_data, location streaming) is enabled; without a key, those features are disabled and only free-tier endpoints are accessible.

**Validates: Requirements 23.3, 23.4**

### Property 25: Rate Limiter Enforcement

*For any* sequence of outbound API requests with timestamps, the rate limiter SHALL ensure that no more than 3 requests have timestamps within any 1-second sliding window, and no more than 30 requests have timestamps within any 60-second sliding window, when operating under the free tier.

**Validates: Requirements 23.6, 23.7**

### Property 26: Polling Interval Bounds Validation

*For any* user-provided polling interval value, the system SHALL accept values in the range [3, 30] seconds and reject values outside this range, maintaining the previous valid value on rejection.

**Validates: Requirements 12.6**

---

## Error Handling

### Backend Error Strategy

| Failure Mode | Behavior | HTTP Status |
|-------------|----------|-------------|
| OpenF1 API timeout (>30s) | Return stale cache + `is_stale: true` | 200 (data) or 502 (no cache) |
| OpenF1 API rate limit (429) | Serve stale cache, queue retry after 60s | 200 (with stale flag) |
| OpenF1 API 4xx/5xx | Serve stale cache if available, log error | 200 (stale) or 502 |
| Invalid request parameters | Validation error with descriptive message | 400 |
| Resource not found | Empty data array with metadata | 404 |
| SQLite unavailable/corrupt | Pass-through mode (direct API fetch), critical log | 200 (degraded) or 503 |
| Internal server error | Generic error response, detailed log | 500 |

### Backend Error Response Format

```json
{
  "data": [],
  "metadata": {
    "last_updated": "2024-03-24T15:30:00Z",
    "is_stale": true,
    "is_live": false
  },
  "error": {
    "code": "UPSTREAM_UNAVAILABLE",
    "message": "OpenF1 API is temporarily unavailable. Showing cached data."
  }
}
```

### Frontend Error Strategy

| Failure Mode | Behavior |
|-------------|----------|
| Backend unreachable | Non-blocking toast notification, retain last-known state, retry after 10s |
| Single panel data fails | Error message in affected panel only, other panels continue |
| Network connectivity lost | Persistent warning banner, continue displaying cached state |
| Polling failure | Exponential backoff (10s, 20s, 40s, max 60s), connectivity indicator turns amber/red |
| WebSocket not available | N/A (HTTP polling only, no WebSocket dependency) |

### Logging Strategy

```python
# Structured logging with severity levels
import structlog

logger = structlog.get_logger()

# Examples:
logger.info("cache_hit", table="car_data", session_key=9159, driver=1)
logger.warning("stale_data_served", table="laps", age_seconds=45)
logger.error("openf1_timeout", endpoint="/car_data", timeout_ms=30000)
logger.critical("sqlite_unavailable", path="/data/f1.db", error=str(e))
```

### Resilience Patterns

- **Circuit Breaker**: After 5 consecutive OpenF1 API failures, stop attempting requests for 60s, serve only cache
- **Graceful Degradation**: Each data type fails independently; telemetry failure doesn't affect timing
- **Request Timeout**: 30s hard timeout on all outbound HTTP requests
- **Retry with Backoff**: Failed fetches retry with exponential backoff (1s, 2s, 4s, max 30s)
- **Stale Data Priority**: Always prefer serving stale data over returning an error to the user

---

## Testing Strategy

### Dual Testing Approach

The F1 Dashboard uses a complementary testing strategy combining property-based tests for universal correctness guarantees with example-based tests for specific scenarios and integration points.

### Property-Based Testing

**Library**: [Hypothesis](https://hypothesis.readthedocs.io/) (Python backend), [fast-check](https://fast-check.dev/) (TypeScript frontend)

**Configuration**:
- Minimum 100 iterations per property test
- Each property test tagged with: `Feature: f1-dashboard, Property {N}: {title}`
- Custom generators for domain types (sessions, drivers, telemetry points, lap data)

**Backend Properties to Test** (via Hypothesis):
- Cache TTL logic (Property 17)
- Rate limiter sliding window (Property 25)
- Pagination correctness (Property 22)
- Live updates delta query (Property 18)
- Response envelope consistency (Property 19)
- Request validation (Property 20)
- Data aggregation (Property 14)
- Best time detection (Property 6)
- Pruning preserves favorites (Property 21)
- Default session selection (Property 2)
- Filtering logic (Property 8)
- Sorting correctness (Property 7)

**Frontend Properties to Test** (via fast-check):
- Session hierarchy grouping (Property 1)
- Multi-driver overlay (Property 3)
- Lap-scoped filtering (Property 4)
- Sector times invariant (Property 5)
- Position change detection (Property 12)
- SVG track path generation (Property 9)
- Car marker rendering (Property 10)
- Value-to-style mapping (Property 11)
- Strategy timeline coverage (Property 13)
- Chronological ordering (Property 15)
- Notification config filtering (Property 16)
- Downsampling preserves peaks (Property 23)
- Feature gating (Property 24)
- Polling interval validation (Property 26)

### Unit Testing (Example-Based)

**Backend** (pytest):
- API endpoint response structure for specific scenarios
- Cache invalidation on session completion
- Rate limit queuing behavior
- API key CRUD operations
- Error handling for each failure mode
- OpenF1 client response parsing

**Frontend** (Vitest + React Testing Library):
- Component rendering for each panel type
- User interactions (toggle, zoom, filter, select)
- Loading states and skeleton screens
- Responsive layout breakpoint behavior
- Accessibility (ARIA labels, keyboard navigation)
- Audio player for team radio

### Integration Testing

- Docker Compose full-stack startup (smoke test)
- Backend → SQLite read/write cycle
- Backend → mocked OpenF1 API request/response
- Frontend → Backend polling cycle
- Cache warming and serving
- Admin operations (pruning, invalidation)

### Accessibility Testing

- axe-core automated WCAG AA audit on all views
- Keyboard navigation coverage for all interactive elements
- Screen reader compatibility for data tables and charts
- Color contrast validation for dark/light themes
- Note: Full WCAG compliance requires manual testing with assistive technologies and expert accessibility review

### Performance Testing

- Telemetry chart rendering with 10,000+ data points
- SQLite query performance with indexed columns under load
- Frontend panel lazy loading verification
- Downsampling algorithm correctness under large datasets

### Test Organization

```
backend/tests/
├── properties/          # Hypothesis property tests
│   ├── test_cache.py
│   ├── test_rate_limiter.py
│   ├── test_pagination.py
│   ├── test_aggregation.py
│   ├── test_filtering.py
│   └── test_sorting.py
├── unit/               # Example-based unit tests
│   ├── test_routers/
│   ├── test_services/
│   └── test_data/
└── integration/        # Integration tests
    ├── test_docker.py
    └── test_openf1_client.py

frontend/src/__tests__/
├── properties/          # fast-check property tests
│   ├── hierarchy.test.ts
│   ├── telemetry.test.ts
│   ├── trackMap.test.ts
│   ├── timing.test.ts
│   └── notifications.test.ts
├── components/         # Component unit tests
├── hooks/              # Hook tests
└── integration/        # Frontend integration tests
```
