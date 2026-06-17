# Requirements Document

## Introduction

The F1 Dashboard is a full-stack web application that provides real-time and historical Formula 1 telemetry, timing, and session data visualization. It uses the OpenF1 API (https://openf1.org) as its primary data source, with a Python/FastAPI backend, React frontend, SQLite database for persistent storage and configuration, and Docker containerization. The application supports graphical (charts) and tabular data display, live SVG track visualization with car positions, user-configurable preferences, an admin dashboard for data management, and notifications for race flags. Live data is delivered via polling at a 5-second interval (no WebSocket). The application requires no authentication and is designed for local deployment only. The OpenF1_API operates under a tiered access model: a free community tier with rate-limited access (3 requests/second, 30 requests/minute), and a paid tier requiring an API_Key that unlocks live telemetry data. The Admin_Dashboard provides API_Key management, and the UI adapts its available features based on whether a valid API_Key is configured.

## Glossary

- **Dashboard**: The main web application interface presenting F1 data to the user
- **Backend**: The Python FastAPI server that proxies, caches, and serves OpenF1_API data to the Frontend
- **Frontend**: The React single-page application providing the user interface, supporting desktop, tablet, and mobile viewports
- **OpenF1_API**: The external REST API at https://api.openf1.org providing Formula 1 telemetry and timing data with endpoints for car_data, drivers, intervals, laps, location, meetings, pit, position, race_control, sessions, stints, team_radio, and weather
- **Telemetry**: Car performance data including speed (km/h), RPM, throttle percentage (0-100), brake application (boolean/percentage), DRS status (0-14 encoded states), and gear selection, sampled at approximately 3.7 Hz
- **Location_Data**: Car positional data with x, y, z coordinates relative to the track coordinate system, sampled at approximately 3.7 Hz
- **Session**: A distinct F1 event period (Practice 1, Practice 2, Practice 3, Qualifying, Sprint Qualifying, Sprint, Race)
- **Meeting**: A Formula 1 event weekend (Grand Prix) containing multiple sessions at a specific circuit
- **Cache_Layer**: The backend component responsible for storing API responses in SQLite to reduce redundant calls to the OpenF1_API
- **Track_Visualization**: An SVG-based graphical 2D rendering of a circuit layout with car positions plotted using Location_Data coordinates
- **Polling_Service**: The backend component that polls the OpenF1_API at a configurable interval (default 5 seconds) during live sessions and delivers updates to Frontend clients via HTTP polling
- **User_Preferences**: User-configurable settings stored in SQLite including favorite drivers, teams, tracks, and display preferences
- **Admin_Dashboard**: A management interface for viewing database statistics, triggering data pruning, and managing cached data
- **Stint**: A continuous period of driving on a single set of tyres between pit stops, with compound type and tyre age tracked
- **Race_Control_Message**: Official messages from race direction including flags, penalties, safety car notifications, and track status changes
- **Interval_Data**: Time gaps between drivers during a session, including gap to leader and gap to car ahead
- **Position_Data**: Chronological position entries tracking each driver's race/session position over time
- **Driver_Number**: The unique racing number identifying a driver within a session (1-99)
- **Data_Pruning**: The process of removing old or less-relevant cached data from the SQLite database when storage reaches the configured threshold (default 2 GB)
- **Flag_Notification**: A visual and optional audio alert triggered when race control issues a flag status change (red flag, yellow flag, safety car, virtual safety car)
- **API_Key**: A secret token provided by OpenF1 for paid-tier access, stored securely in the Backend and managed via the Admin_Dashboard, which unlocks live telemetry data endpoints
- **Rate_Limiter**: The Backend component that enforces request rate limits for the free/community OpenF1_API tier, restricting outbound API calls to a maximum of 3 requests per second and 30 requests per minute

## Requirements

### Requirement 1: Session Browsing and Selection

**User Story:** As a fan, I want to browse and select F1 sessions by year, event, and session type, so that I can view data from any available session.

#### Acceptance Criteria

1. THE Dashboard SHALL display a hierarchical session selector organized by season year, Meeting (Grand Prix name and circuit), and session type (Practice 1, Practice 2, Practice 3, Qualifying, Sprint Qualifying, Sprint, Race)
2. WHEN the user selects a session, THE Backend SHALL retrieve session metadata from the OpenF1_API including session key, session name, date/time, and circuit information and present it in the Frontend
3. THE Backend SHALL provide a list of all available seasons and Meetings from the OpenF1_API via the meetings and sessions endpoints
4. WHEN no session is explicitly selected, THE Dashboard SHALL detect and display the most recent or currently live session by default
5. THE Dashboard SHALL display session status indicators (upcoming, live, completed) for each available session
6. WHEN a session is live, THE Dashboard SHALL display the live session prominently with a visual indicator at the top of the session selector

### Requirement 2: Car Telemetry Display

**User Story:** As a fan, I want to view detailed car telemetry data for any driver in a session, so that I can analyze driving performance.

#### Acceptance Criteria

1. WHEN a session and driver are selected, THE Dashboard SHALL display Telemetry data including speed (km/h), RPM, throttle position (0-100%), brake application, DRS status, and gear selection
2. THE Dashboard SHALL provide a time-series line chart view for each Telemetry channel with time on the x-axis
3. THE Dashboard SHALL provide a tabular view of Telemetry data with columns for timestamp, speed, RPM, throttle, brake, DRS, and gear
4. WHEN the user selects multiple drivers (up to 4 simultaneously), THE Dashboard SHALL overlay their Telemetry data on the same chart for comparison using distinct colors per driver
5. THE Dashboard SHALL allow the user to toggle between chart view and table view for Telemetry data
6. WHEN Telemetry data is displayed in chart form, THE Dashboard SHALL allow zooming and panning along the time axis
7. THE Dashboard SHALL allow the user to select which Telemetry channels to display simultaneously on a multi-axis chart (combining speed with throttle on separate y-axes, for example)
8. WHEN viewing Telemetry data for a specific lap, THE Dashboard SHALL allow selection by lap number to display only that lap's data

### Requirement 3: Lap Timing and Sector Data

**User Story:** As a fan, I want to view lap times and sector splits for all drivers in a session, so that I can compare performance across the field.

#### Acceptance Criteria

1. WHEN a session is selected, THE Dashboard SHALL display lap times for all drivers in the session retrieved from the OpenF1_API laps endpoint
2. THE Dashboard SHALL present sector times (Sector 1, Sector 2, Sector 3) and segment durations for each lap alongside the total lap time
3. THE Dashboard SHALL highlight personal best sector times in green, overall session best sector times in purple, and current lap delta compared to personal best
4. THE Dashboard SHALL provide a tabular view sortable by driver name, lap number, or lap time, with pagination for sessions with many laps
5. THE Dashboard SHALL provide a lap time progression chart showing each driver's lap times over the session duration as a line chart
6. WHEN the user selects specific drivers, THE Dashboard SHALL filter the timing display to show only those drivers
7. THE Dashboard SHALL indicate invalid laps (track limits violations) with a distinct visual marker

### Requirement 4: Live Data Polling

**User Story:** As a fan, I want to receive live data updates during an active session, so that I can follow the action in real time.

#### Acceptance Criteria

1. WHILE a session is live, THE Polling_Service SHALL poll the OpenF1_API at a configurable interval (default 5 seconds) and store the results in the Cache_Layer for serving to Frontend clients
2. WHILE a session is live, THE Frontend SHALL poll the Backend at a configurable interval (default 5 seconds) to retrieve the latest session data updates
3. WHILE a session is live, THE Dashboard SHALL display a visual indicator showing the live data connection status (connected, polling active, error state)
4. WHILE a session is live, THE Dashboard SHALL update Telemetry charts, timing tables, Track_Visualization, and position data without requiring a full page refresh
5. IF the Backend fails to respond to a polling request, THEN THE Frontend SHALL retry after a configurable delay (default 10 seconds) and display a connectivity warning to the user
6. WHILE a session is live, THE Dashboard SHALL display the current session elapsed time, current lap number for race sessions, and session time remaining for timed sessions
7. WHEN a live session ends, THE Backend SHALL transition from live polling to serving cached data and signal session completion to the Frontend on the next poll response

### Requirement 5: Track Visualization with SVG

**User Story:** As a fan, I want to see a graphical SVG representation of the circuit with live car positions, so that I can visualize the race in real time.

#### Acceptance Criteria

1. THE Track_Visualization SHALL render a 2D circuit map as an SVG element derived from Location_Data coordinates for the selected session by connecting sequential coordinate points into a track outline path
2. WHEN Location_Data is available, THE Track_Visualization SHALL plot each car as a labeled SVG marker (showing Driver_Number) at its current position on the circuit map
3. THE Track_Visualization SHALL color-code car markers by team color as provided by the OpenF1_API drivers endpoint
4. WHILE a session is live, THE Track_Visualization SHALL update car positions each time new Location_Data arrives from the polling cycle with smooth CSS or SVG animation transitions between position updates
5. WHEN viewing historical data, THE Track_Visualization SHALL allow the user to scrub through time using a slider control to animate car positions across the session
6. THE Track_Visualization SHALL display corner numbers, DRS detection and activation zones, pit lane entry/exit, and start/finish line as SVG overlays on the circuit map
7. THE Track_Visualization SHALL support zooming and panning via mouse or touch gestures to focus on specific circuit sections
8. WHEN the user hovers over or taps a car marker, THE Track_Visualization SHALL display a tooltip showing driver name, current speed, current position in the race, and gap to leader

### Requirement 6: Position and Interval Tracking

**User Story:** As a fan, I want to see the running order and gaps between drivers, so that I can understand the competitive situation.

#### Acceptance Criteria

1. WHEN a session is selected, THE Dashboard SHALL display driver positions in a ranked list showing current race/session order using Position_Data from the OpenF1_API
2. THE Dashboard SHALL display Interval_Data showing the time gap from each driver to the driver directly ahead and the time gap to the session leader
3. WHILE a session is live, THE Dashboard SHALL update position and Interval_Data in real time via the polling cycle
4. THE Dashboard SHALL provide a position-change chart showing how each driver's position evolved over laps (lap number on x-axis, position on y-axis)
5. THE Dashboard SHALL visually highlight position gains (green upward indicator) and position losses (red downward indicator) in the live standings table
6. THE Dashboard SHALL indicate when a driver is in the pit lane or has retired from the session

### Requirement 7: Pit Stop and Tyre Strategy Display

**User Story:** As a fan, I want to view pit stop timing and tyre strategy data, so that I can analyze race strategy decisions.

#### Acceptance Criteria

1. WHEN a session is selected, THE Dashboard SHALL display pit stop data from the OpenF1_API pit endpoint including pit-in lap, pit-out lap, and total pit stop duration for each driver
2. THE Dashboard SHALL display Stint data from the OpenF1_API stints endpoint showing tyre compound type (soft, medium, hard, intermediate, wet), stint start lap, stint end lap, and tyre age for each driver
3. THE Dashboard SHALL present a visual strategy timeline (horizontal bar chart) showing each driver's tyre compound usage across the session with laps on the x-axis
4. THE Dashboard SHALL provide a tabular view of pit stops sortable by driver name, lap number, or pit stop duration
5. THE Dashboard SHALL color-code tyre compounds using standard F1 colors (red for soft, yellow for medium, white for hard, green for intermediate, blue for wet)
6. THE Dashboard SHALL display a pit stop summary showing the number of stops per driver and fastest pit stop of the session

### Requirement 8: Weather Data Display

**User Story:** As a fan, I want to view weather conditions during a session, so that I can understand environmental factors affecting performance.

#### Acceptance Criteria

1. WHEN a session is selected, THE Dashboard SHALL display weather data from the OpenF1_API weather endpoint including track temperature (°C), air temperature (°C), humidity (%), wind speed (m/s), wind direction (degrees), pressure (mbar), and rainfall status (boolean)
2. THE Dashboard SHALL provide a time-series chart showing weather parameter evolution over the session duration with selectable parameters
3. WHILE a session is live, THE Dashboard SHALL update weather information in real time as new data arrives from the polling cycle
4. THE Dashboard SHALL display current weather conditions in a compact summary panel visible alongside other session data without requiring navigation away from the main view

### Requirement 9: Race Control Messages and Flag Notifications

**User Story:** As a fan, I want to see race control messages and receive flag notifications, so that I can follow official decisions and track status immediately.

#### Acceptance Criteria

1. WHEN a session is selected, THE Dashboard SHALL display Race_Control_Messages from the OpenF1_API race_control endpoint in a chronological feed with timestamp and message content
2. THE Dashboard SHALL visually distinguish message categories (track clear, yellow flag, double yellow flag, red flag, safety car, virtual safety car, flag with penalty) using appropriate colors and icons
3. WHILE a session is live, THE Dashboard SHALL display new Race_Control_Messages immediately upon receipt from the polling cycle at the top of the message feed
4. THE Dashboard SHALL display the current track status (green flag, yellow flag, red flag, safety car, virtual safety car) as a persistent banner indicator visible from all dashboard views
5. THE Dashboard SHALL allow filtering Race_Control_Messages by category or by affected driver
6. WHEN a flag status change occurs (red flag, yellow flag, safety car, virtual safety car), THE Dashboard SHALL display a Flag_Notification as a prominent visual alert (toast notification or modal overlay) that persists until the user dismisses it or the flag status changes
7. THE Dashboard SHALL allow the user to configure which flag types trigger Flag_Notifications in the settings interface (all flags enabled by default)

### Requirement 10: Team Radio

**User Story:** As a fan, I want to access team radio communications, so that I can hear driver and engineer conversations.

#### Acceptance Criteria

1. WHEN a session is selected, THE Dashboard SHALL display a chronological list of available team radio recordings from the OpenF1_API team_radio endpoint with driver name, team, and timestamp
2. WHEN the user selects a radio recording entry, THE Dashboard SHALL play the audio using the recording_url provided by the OpenF1_API
3. THE Dashboard SHALL allow filtering team radio recordings by driver name or team
4. THE Dashboard SHALL display team radio entries with the driver's team color for visual identification
5. WHILE a session is live, THE Dashboard SHALL append new team radio entries to the list as they become available from the polling cycle

### Requirement 11: Data Caching

**User Story:** As a system operator, I want the application to cache API responses, so that redundant calls to the OpenF1_API are minimized and performance is improved.

#### Acceptance Criteria

1. THE Cache_Layer SHALL store responses from the OpenF1_API in SQLite tables organized by data type (telemetry, laps, positions, weather, pit, stints, race_control, team_radio, intervals) to avoid repeated requests for the same data
2. WHEN the Backend receives a request for data that exists in the cache and has not exceeded its TTL, THE Cache_Layer SHALL serve the cached response instead of calling the OpenF1_API
3. THE Cache_Layer SHALL use configurable time-to-live (TTL) values: short TTL (configurable, default 10 seconds) for live session data and long TTL (configurable, default 24 hours) for historical session data
4. WHEN cached data has exceeded its TTL, THE Cache_Layer SHALL fetch fresh data from the OpenF1_API on the next request and update the cache
5. THE Cache_Layer SHALL store historical session data permanently in SQLite after a session is marked as completed, requiring no further API calls for that session's data
6. THE Cache_Layer SHALL implement cache invalidation when a session transitions from live to completed, replacing short-TTL cached data with permanent storage
7. IF the OpenF1_API rate limit is exceeded, THEN THE Cache_Layer SHALL serve stale cached data and retry the API request after a configurable delay (default 60 seconds)

### Requirement 12: User Preferences and Favorites

**User Story:** As a fan, I want to save my favorite drivers, teams, and tracks, so that the dashboard prioritizes content relevant to my interests.

#### Acceptance Criteria

1. THE Dashboard SHALL provide a settings interface where the user can select favorite drivers (by name or number), teams, and tracks (circuits)
2. THE Backend SHALL persist User_Preferences in the SQLite database
3. WHEN favorite drivers are configured, THE Dashboard SHALL highlight those drivers in all data views (timing tables, Track_Visualization markers, position charts) using a distinct visual indicator (star icon or border highlight)
4. WHEN the user opens the Dashboard, THE Dashboard SHALL load and apply stored User_Preferences automatically without requiring re-entry
5. THE Dashboard SHALL allow the user to configure display preferences including default view mode (chart vs table), theme selection (dark/light), default session type to load, and Flag_Notification preferences
6. THE Dashboard SHALL allow the user to configure the Frontend polling interval (minimum 3 seconds, maximum 30 seconds, default 5 seconds) from the settings interface

### Requirement 13: Driver Information Display

**User Story:** As a fan, I want to see driver details including name, number, team, and country, so that I can identify participants.

#### Acceptance Criteria

1. WHEN a session is selected, THE Dashboard SHALL display a driver list from the OpenF1_API drivers endpoint showing full name, three-letter abbreviation, racing number, team name, country code, and headshot image URL
2. THE Dashboard SHALL apply team color-coding to driver entries consistently throughout all views in the application
3. WHEN a driver is selected, THE Dashboard SHALL display a session summary panel showing best lap time, current position, total number of pit stops, total laps completed, and best sector times
4. THE Dashboard SHALL display driver information in the header or sidebar for quick reference during data analysis

### Requirement 14: Docker Containerization

**User Story:** As a developer, I want the entire application containerized with Docker, so that deployment is consistent and reproducible on any local machine.

#### Acceptance Criteria

1. THE Dashboard application SHALL provide a Docker Compose configuration that starts the Backend, Frontend, and initializes the SQLite database with a single `docker compose up` command
2. THE Backend container SHALL include all Python dependencies specified in a requirements.txt or pyproject.toml and expose the FastAPI application on a configurable port (default 8000)
3. THE Frontend container SHALL serve the production-built React application via nginx and expose on a configurable port (default 3000)
4. THE Docker Compose configuration SHALL persist the SQLite database file using a Docker volume mounted to the Backend container so that data survives container restarts and rebuilds
5. THE Docker Compose configuration SHALL provide environment variable configuration for OpenF1_API base URL, polling intervals, cache TTL values, and port mappings via a .env file
6. THE Docker Compose configuration SHALL include a health check for the Backend container that verifies API responsiveness
7. THE Backend Dockerfile SHALL use a multi-stage build to minimize final image size
8. THE Frontend Dockerfile SHALL use a multi-stage build with a Node.js build stage and an nginx production stage

### Requirement 15: Backend API Design

**User Story:** As a frontend developer, I want a well-structured Backend API, so that the Frontend can efficiently request F1 data.

#### Acceptance Criteria

1. THE Backend SHALL expose RESTful endpoints for sessions, meetings, drivers, laps, car_data (telemetry), location, pit stops, stints, weather, race_control messages, team_radio, intervals, and position data matching the OpenF1_API resource structure
2. THE Backend SHALL expose a polling endpoint at /api/live/updates that returns all data changes since a client-provided timestamp for efficient incremental updates
3. THE Backend SHALL return JSON responses with a consistent envelope structure containing fields: data (payload array), metadata (session info, timestamps, is_live boolean), and error (null or error object with code and message)
4. IF the OpenF1_API is unavailable or returns an error, THEN THE Backend SHALL return cached data if available with a metadata field indicating data staleness (last_updated timestamp and is_stale boolean)
5. THE Backend SHALL implement request parameter validation and return descriptive error responses with appropriate HTTP status codes (400 for bad request, 404 for not found, 502 for upstream API failure, 503 for service unavailable)
6. THE Backend SHALL provide an OpenAPI/Swagger documentation page accessible at /docs for all REST endpoints
7. THE Backend SHALL support query parameters for filtering by session_key, driver_number, lap_number, and date ranges consistent with OpenF1_API query parameters
8. THE Backend SHALL implement CORS configuration to allow Frontend requests from the configured origin

### Requirement 16: Responsive Frontend User Interface Design

**User Story:** As a fan, I want a professional, modern, and responsive interface, so that the dashboard is pleasant and efficient to use on desktop, tablet, and mobile devices.

#### Acceptance Criteria

1. THE Frontend SHALL implement a responsive layout that adapts to desktop (1200px and above), tablet (768px to 1199px), and mobile (below 768px) screen sizes using CSS media queries or a responsive framework
2. THE Frontend SHALL use a dark theme by default suitable for viewing during race events with high contrast ratios meeting WCAG AA standards for data readability
3. THE Frontend SHALL provide smooth loading states (skeleton screens or spinners) and transitions when fetching data, avoiding layout shifts during data load
4. THE Frontend SHALL organize data into logical dashboard panels (timing, telemetry, track map, strategy, messages) that the user can resize, reorder, or collapse on desktop viewports
5. THE Frontend SHALL support keyboard navigation and provide ARIA labels for all interactive elements
6. THE Frontend SHALL display a navigation sidebar (collapsible on mobile) or bottom navigation bar (on mobile) for switching between major views (Live, Sessions, Telemetry, Strategy, Settings, Admin)
7. THE Frontend SHALL persist panel layout configuration in User_Preferences so the layout survives page refreshes
8. WHEN viewed on mobile devices, THE Frontend SHALL stack dashboard panels vertically and provide a swipe gesture or tab interface to navigate between panels
9. THE Frontend SHALL support touch interactions (pinch-to-zoom on charts and Track_Visualization, swipe for navigation) on tablet and mobile devices

### Requirement 17: Chart and Visualization Options

**User Story:** As a fan, I want to choose from different chart types and visualization options, so that I can view data in the format most useful to me.

#### Acceptance Criteria

1. THE Dashboard SHALL offer line charts, area charts, bar charts, and scatter plots as visualization options for time-series and comparison data
2. THE Dashboard SHALL allow the user to select which data channels to display on a chart with support for dual y-axes (combining speed with throttle on separate scales, for example)
3. THE Dashboard SHALL provide chart export functionality to download charts as PNG or SVG images
4. WHEN displaying tabular data, THE Dashboard SHALL support column sorting (ascending/descending), text filtering per column, and pagination with configurable page size (default 25 rows)
5. THE Dashboard SHALL allow the user to switch between chart and table view for any data set without losing the current data selection or filter state
6. THE Dashboard SHALL provide chart tooltips showing exact data values when hovering over or tapping on data points
7. THE Dashboard SHALL allow the user to select the time range displayed on charts by brushing (click-drag to select a region) or by entering specific start/end times

### Requirement 18: Historical Data Access and Comparison

**User Story:** As a fan, I want to access data from past seasons and events, so that I can analyze historical performance and compare across years.

#### Acceptance Criteria

1. THE Dashboard SHALL provide access to all historical session data available through the OpenF1_API (2023 season onwards)
2. THE Dashboard SHALL allow the user to compare lap time data across different sessions (same driver at different races, or same track across different years) on a single chart
3. WHEN historical data is requested, THE Backend SHALL serve data from the SQLite cache if previously fetched, otherwise fetch from the OpenF1_API and store permanently in the cache
4. THE Dashboard SHALL display a clear indicator distinguishing between live data (green dot), recently cached data (amber dot with timestamp), and archived historical data (grey dot)
5. THE Dashboard SHALL provide a search interface to find specific sessions by driver name, circuit name, or date range

### Requirement 19: Error Handling and Resilience

**User Story:** As a fan, I want the application to handle errors gracefully, so that I can continue using the dashboard even when issues occur.

#### Acceptance Criteria

1. IF the OpenF1_API returns an error or times out, THEN THE Backend SHALL return the most recent cached data with a visual staleness indicator and log the error for debugging
2. IF the Frontend loses network connectivity, THEN THE Dashboard SHALL display a non-blocking notification and continue displaying the last known data state
3. IF a specific data endpoint fails, THEN THE Dashboard SHALL display an error message in only the affected panel while other panels continue operating normally
4. THE Backend SHALL implement request timeouts of 30 seconds for OpenF1_API calls to prevent hanging requests
5. THE Backend SHALL implement structured logging with severity levels (DEBUG, INFO, WARNING, ERROR) for all API interactions and cache operations
6. IF the SQLite database is corrupted or unavailable, THEN THE Backend SHALL operate in pass-through mode fetching directly from the OpenF1_API and log a critical error

### Requirement 20: Data Pruning and Storage Management

**User Story:** As a system operator, I want the application to manage database storage automatically and provide manual pruning controls, so that disk usage remains within acceptable bounds.

#### Acceptance Criteria

1. THE Backend SHALL monitor the SQLite database file size and trigger automatic Data_Pruning when the size exceeds the configurable threshold (default 2 GB)
2. WHEN automatic Data_Pruning is triggered, THE Backend SHALL remove the oldest cached data first (by session date) while preserving data for sessions marked as favorites in User_Preferences
3. THE Admin_Dashboard SHALL display current database size, number of cached sessions, oldest cached session date, and storage utilization percentage
4. THE Admin_Dashboard SHALL allow the system operator to manually trigger Data_Pruning with options to select which sessions or data types to remove
5. THE Admin_Dashboard SHALL allow the system operator to set the storage threshold and configure pruning rules (keep last N sessions, keep all data for favorite drivers/tracks)
6. WHEN Data_Pruning completes, THE Backend SHALL log the amount of data removed, sessions affected, and new database size
7. THE Admin_Dashboard SHALL display a pruning history log showing past pruning events with timestamps and data removed

### Requirement 21: Admin Dashboard

**User Story:** As a system operator, I want an admin interface to monitor application health and manage cached data, so that I can maintain the system effectively.

#### Acceptance Criteria

1. THE Admin_Dashboard SHALL be accessible from the Frontend navigation under an "Admin" section without requiring authentication
2. THE Admin_Dashboard SHALL display system health metrics including Backend uptime, current polling status, OpenF1_API response times, cache hit/miss ratio, and active Frontend polling clients count
3. THE Admin_Dashboard SHALL display a list of all cached sessions with their data completeness status, size on disk, and last-accessed timestamp
4. THE Admin_Dashboard SHALL allow the system operator to manually invalidate cache entries for specific sessions, forcing a fresh fetch from the OpenF1_API on next request
5. THE Admin_Dashboard SHALL allow the system operator to export database statistics as a JSON report
6. THE Admin_Dashboard SHALL display recent Backend error logs in a filterable, scrollable view

### Requirement 22: Performance and Data Optimization

**User Story:** As a system operator, I want the application to perform efficiently with large telemetry datasets, so that the user experience remains smooth.

#### Acceptance Criteria

1. THE Backend SHALL implement pagination for all list endpoints with configurable page size (default 100 items) and return total count in response metadata
2. WHEN Telemetry data exceeds 10,000 data points for a chart view, THE Frontend SHALL downsample the data for display while maintaining peak values and making full-resolution data available on zoom
3. THE Backend SHALL support data aggregation queries (minimum, maximum, average lap time per driver) to reduce data transfer for summary views
4. THE Frontend SHALL implement lazy loading for dashboard panels that are not currently visible in the viewport
5. THE Backend SHALL process OpenF1_API polling and cache updates asynchronously using FastAPI background tasks to avoid blocking request handling
6. THE Cache_Layer SHALL use database indexing on session_key, driver_number, and timestamp columns for efficient query performance

### Requirement 23: API Key Management and Rate Limiting

**User Story:** As a system operator, I want to manage the OpenF1 API key and enforce rate limits, so that the application operates within the allowed access tier and live telemetry is available when a paid key is configured.

#### Acceptance Criteria

1. THE Admin_Dashboard SHALL provide an interface to add, update, and remove the OpenF1 API_Key, with the stored key value masked in the UI after entry
2. THE Backend SHALL persist the API_Key securely in the SQLite database and load it at startup for use in authenticated OpenF1_API requests
3. WHEN a valid API_Key is configured, THE Dashboard SHALL display live telemetry features (real-time car data, live Location_Data, and live Telemetry streaming) as available to the user
4. WHILE no API_Key is configured, THE Dashboard SHALL hide or disable live telemetry features and display only free/community data endpoints (meetings, sessions, laps, pit, stints, race_control, team_radio, weather, drivers)
5. THE Frontend SHALL clearly indicate which features require a paid API_Key using a visual badge or label (such as a lock icon or "Premium" tag) alongside the feature name
6. THE Rate_Limiter SHALL enforce a maximum of 3 requests per second and 30 requests per minute for outbound calls to the OpenF1_API when operating under the free/community tier (no API_Key configured)
7. IF the Rate_Limiter determines that a request would exceed the allowed rate, THEN THE Backend SHALL queue the request and execute it when capacity becomes available, serving cached data to the Frontend in the interim
8. THE Admin_Dashboard SHALL display the current API access tier (free or paid), current rate limit usage (requests in the last second and last minute), and API_Key configuration status (configured or not configured)
9. WHEN the API_Key is added or removed, THE Backend SHALL immediately update the access tier and the Frontend SHALL reflect the change in available features on the next polling cycle without requiring a restart
