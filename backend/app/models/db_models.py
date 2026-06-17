"""SQLite database schema definitions.

Contains all CREATE TABLE and CREATE INDEX statements for the F1 Dashboard database.
"""

# ---------- Sessions & Meetings ----------

CREATE_MEETINGS_TABLE = """
CREATE TABLE IF NOT EXISTS meetings (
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
"""

CREATE_SESSIONS_TABLE = """
CREATE TABLE IF NOT EXISTS sessions (
    session_key INTEGER PRIMARY KEY,
    meeting_key INTEGER NOT NULL REFERENCES meetings(meeting_key),
    session_name TEXT NOT NULL,
    session_type TEXT NOT NULL,
    date_start TEXT,
    date_end TEXT,
    status TEXT DEFAULT 'unknown',
    cached_at TEXT NOT NULL DEFAULT (datetime('now')),
    is_complete BOOLEAN DEFAULT FALSE
);
"""

CREATE_SESSIONS_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_sessions_meeting ON sessions(meeting_key);",
    "CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);",
]

# ---------- Drivers ----------

CREATE_DRIVERS_TABLE = """
CREATE TABLE IF NOT EXISTS drivers (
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
"""

CREATE_DRIVERS_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_drivers_session ON drivers(session_key);",
]

# ---------- Telemetry (Car Data) ----------

CREATE_CAR_DATA_TABLE = """
CREATE TABLE IF NOT EXISTS car_data (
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
"""

CREATE_CAR_DATA_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_car_data_session_driver ON car_data(session_key, driver_number);",
    "CREATE INDEX IF NOT EXISTS idx_car_data_date ON car_data(session_key, driver_number, date);",
]

# ---------- Location Data ----------

CREATE_LOCATION_TABLE = """
CREATE TABLE IF NOT EXISTS location (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    z REAL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_LOCATION_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_location_session_driver ON location(session_key, driver_number);",
    "CREATE INDEX IF NOT EXISTS idx_location_date ON location(session_key, driver_number, date);",
]

# ---------- Laps ----------

CREATE_LAPS_TABLE = """
CREATE TABLE IF NOT EXISTS laps (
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
    segments TEXT,
    is_personal_best BOOLEAN DEFAULT FALSE,
    is_valid BOOLEAN DEFAULT TRUE,
    cached_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(session_key, driver_number, lap_number)
);
"""

CREATE_LAPS_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_laps_session ON laps(session_key);",
    "CREATE INDEX IF NOT EXISTS idx_laps_driver ON laps(session_key, driver_number);",
]

# ---------- Intervals ----------

CREATE_INTERVALS_TABLE = """
CREATE TABLE IF NOT EXISTS intervals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    gap_to_leader REAL,
    interval_to_ahead REAL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_INTERVALS_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_intervals_session_driver ON intervals(session_key, driver_number);",
]

# ---------- Positions ----------

CREATE_POSITIONS_TABLE = """
CREATE TABLE IF NOT EXISTS positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    position INTEGER NOT NULL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_POSITIONS_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_positions_session_driver ON positions(session_key, driver_number);",
]

# ---------- Pit Stops ----------

CREATE_PIT_STOPS_TABLE = """
CREATE TABLE IF NOT EXISTS pit_stops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    pit_duration REAL,
    lap_number INTEGER,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_PIT_STOPS_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_pit_session_driver ON pit_stops(session_key, driver_number);",
]

# ---------- Stints ----------

CREATE_STINTS_TABLE = """
CREATE TABLE IF NOT EXISTS stints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    stint_number INTEGER NOT NULL,
    compound TEXT,
    lap_start INTEGER,
    lap_end INTEGER,
    tyre_age_at_start INTEGER,
    cached_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(session_key, driver_number, stint_number)
);
"""

CREATE_STINTS_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_stints_session_driver ON stints(session_key, driver_number);",
]

# ---------- Weather ----------

CREATE_WEATHER_TABLE = """
CREATE TABLE IF NOT EXISTS weather (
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
"""

CREATE_WEATHER_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_weather_session ON weather(session_key);",
    "CREATE INDEX IF NOT EXISTS idx_weather_date ON weather(session_key, date);",
]

# ---------- Race Control ----------

CREATE_RACE_CONTROL_TABLE = """
CREATE TABLE IF NOT EXISTS race_control (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    date TEXT NOT NULL,
    category TEXT,
    flag TEXT,
    message TEXT,
    driver_number INTEGER,
    lap_number INTEGER,
    scope TEXT,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_RACE_CONTROL_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_race_control_session ON race_control(session_key);",
    "CREATE INDEX IF NOT EXISTS idx_race_control_category ON race_control(session_key, category);",
]

# ---------- Team Radio ----------

CREATE_TEAM_RADIO_TABLE = """
CREATE TABLE IF NOT EXISTS team_radio (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver_number INTEGER NOT NULL,
    date TEXT NOT NULL,
    recording_url TEXT NOT NULL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_TEAM_RADIO_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_team_radio_session ON team_radio(session_key);",
    "CREATE INDEX IF NOT EXISTS idx_team_radio_driver ON team_radio(session_key, driver_number);",
]

# ---------- Cache Metadata ----------

CREATE_CACHE_METADATA_TABLE = """
CREATE TABLE IF NOT EXISTS cache_metadata (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    session_key INTEGER NOT NULL,
    last_fetched TEXT NOT NULL,
    ttl_seconds INTEGER NOT NULL,
    is_complete BOOLEAN DEFAULT FALSE,
    UNIQUE(table_name, session_key)
);
"""

CREATE_CACHE_METADATA_INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_cache_meta_lookup ON cache_metadata(table_name, session_key);",
]

# ---------- User Preferences & Configuration ----------

CREATE_USER_PREFERENCES_TABLE = """
CREATE TABLE IF NOT EXISTS user_preferences (
    id INTEGER PRIMARY KEY DEFAULT 1,
    favorite_drivers TEXT,
    favorite_teams TEXT,
    favorite_tracks TEXT,
    default_view_mode TEXT DEFAULT 'chart',
    theme TEXT DEFAULT 'dark',
    default_session_type TEXT DEFAULT 'Race',
    polling_interval_seconds INTEGER DEFAULT 5,
    flag_notifications TEXT DEFAULT '["all"]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_PANEL_LAYOUT_TABLE = """
CREATE TABLE IF NOT EXISTS panel_layout (
    id INTEGER PRIMARY KEY DEFAULT 1,
    layout_config TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

# ---------- API Key & Admin ----------

CREATE_API_KEY_TABLE = """
CREATE TABLE IF NOT EXISTS api_key (
    id INTEGER PRIMARY KEY DEFAULT 1,
    key_value TEXT,
    tier TEXT DEFAULT 'free',
    configured_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""

CREATE_PRUNING_HISTORY_TABLE = """
CREATE TABLE IF NOT EXISTS pruning_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    triggered_at TEXT NOT NULL,
    trigger_type TEXT NOT NULL,
    sessions_removed TEXT,
    data_removed_bytes INTEGER,
    new_db_size_bytes INTEGER
);
"""

# ---------- Aggregated lists for schema initialization ----------

ALL_TABLES = [
    CREATE_MEETINGS_TABLE,
    CREATE_SESSIONS_TABLE,
    CREATE_DRIVERS_TABLE,
    CREATE_CAR_DATA_TABLE,
    CREATE_LOCATION_TABLE,
    CREATE_LAPS_TABLE,
    CREATE_INTERVALS_TABLE,
    CREATE_POSITIONS_TABLE,
    CREATE_PIT_STOPS_TABLE,
    CREATE_STINTS_TABLE,
    CREATE_WEATHER_TABLE,
    CREATE_RACE_CONTROL_TABLE,
    CREATE_TEAM_RADIO_TABLE,
    CREATE_CACHE_METADATA_TABLE,
    CREATE_USER_PREFERENCES_TABLE,
    CREATE_PANEL_LAYOUT_TABLE,
    CREATE_API_KEY_TABLE,
    CREATE_PRUNING_HISTORY_TABLE,
]

ALL_INDEXES = (
    CREATE_SESSIONS_INDEXES
    + CREATE_DRIVERS_INDEXES
    + CREATE_CAR_DATA_INDEXES
    + CREATE_LOCATION_INDEXES
    + CREATE_LAPS_INDEXES
    + CREATE_INTERVALS_INDEXES
    + CREATE_POSITIONS_INDEXES
    + CREATE_PIT_STOPS_INDEXES
    + CREATE_STINTS_INDEXES
    + CREATE_WEATHER_INDEXES
    + CREATE_RACE_CONTROL_INDEXES
    + CREATE_TEAM_RADIO_INDEXES
    + CREATE_CACHE_METADATA_INDEXES
)
