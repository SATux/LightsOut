# Implementation Plan: F1 Dashboard

## Overview

Build a full-stack F1 Dashboard application with a Python FastAPI backend, React TypeScript frontend, SQLite database, and Docker containerization. The implementation proceeds from project scaffolding and core data layer through to feature panels, live polling, and final containerization.

## Tasks

- [x] 1. Project scaffolding and core infrastructure
  - [x] 1.1 Initialize backend project structure
    - Create `backend/` directory with `app/`, `app/routers/`, `app/services/`, `app/data/`, `app/models/`, `app/utils/`, and `tests/` directories
    - Create `backend/requirements.txt` with FastAPI, uvicorn, httpx, pydantic, pydantic-settings, structlog, aiosqlite, pytest, hypothesis dependencies
    - Create `backend/app/__init__.py`, `backend/app/config.py` with pydantic-settings for env vars (OPENF1_BASE_URL, POLLING_INTERVAL, CACHE_TTL_LIVE, CACHE_TTL_HISTORICAL, DB_PATH, API_KEY)
    - _Requirements: 14.2, 15.8, 19.5_

  - [x] 1.2 Initialize frontend project structure
    - Scaffold Vite + React + TypeScript project in `frontend/`
    - Install dependencies: react-router, axios, zustand, recharts, vitest, @testing-library/react, fast-check
    - Create directory structure: `src/api/`, `src/components/`, `src/hooks/`, `src/store/`, `src/styles/`, `src/utils/`
    - Configure Vitest in `vite.config.ts`
    - _Requirements: 14.3, 16.1, 16.2_

  - [x] 1.3 Set up SQLite database schema and repository
    - Create `backend/app/models/db_models.py` with all CREATE TABLE statements from the design
    - Create `backend/app/data/repository.py` with async SQLite connection management, schema initialization, and base CRUD operations
    - Include all indexes defined in the design document
    - _Requirements: 11.1, 22.6_


  - [x] 1.4 Create Pydantic response/request models
    - Create `backend/app/models/schemas.py` with APIResponse, ResponseMetadata, ErrorDetail, CarDataPoint, LapData, DriverInfo, WeatherData, LiveUpdateResponse, and all other response models from the design
    - _Requirements: 15.3_

  - [x] 1.5 Set up structured logging and error handling utilities
    - Create `backend/app/utils/logging.py` with structlog configuration (DEBUG, INFO, WARNING, ERROR levels)
    - Create `backend/app/utils/errors.py` with custom exception classes and a FastAPI exception handler that returns the standard error envelope
    - _Requirements: 19.5, 15.5_

  - [x] 1.6 Create FastAPI application factory and main entry point
    - Create `backend/app/main.py` with app factory, lifespan events (startup: init DB, load config; shutdown: close connections)
    - Register CORS middleware, exception handlers, and router includes
    - Mount Swagger docs at `/docs`
    - _Requirements: 15.6, 15.8_

- [x] 2. Backend data layer (cache, rate limiter, OpenF1 client)
  - [x] 2.1 Implement the Rate Limiter
    - Create `backend/app/data/rate_limiter.py` with sliding window token bucket algorithm
    - Enforce 3 req/s and 30 req/min for free tier; bypass for paid tier
    - Implement `acquire()` and `wait_and_execute()` async methods with request queuing
    - _Requirements: 23.6, 23.7_


  - [x] 2.2 Write property test for Rate Limiter (Property 25)
    - **Property 25: Rate Limiter Enforcement**
    - Test that for any sequence of outbound API requests, no more than 3 fall within any 1-second window and no more than 30 within any 60-second window
    - **Validates: Requirements 23.6, 23.7**

  - [x] 2.3 Implement the OpenF1 HTTP Client
    - Create `backend/app/data/openf1_client.py` with typed async HTTP client using httpx
    - Implement methods for each OpenF1 endpoint (car_data, drivers, intervals, laps, location, meetings, pit, position, race_control, sessions, stints, team_radio, weather)
    - Include 30-second request timeout, retry with exponential backoff, and API key header injection
    - _Requirements: 19.4, 15.1, 23.2_

  - [x] 2.4 Implement the Cache Layer
    - Create `backend/app/data/cache_layer.py` with TTL-based caching logic
    - Implement `get_or_fetch()` method: check cache freshness, serve cached or fetch new, handle stale data fallback
    - TTL: 10s for live, 24h for historical, permanent for completed sessions
    - Implement cache invalidation on session completion
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

  - [x] 2.5 Write property test for Cache TTL Behavior (Property 17)
    - **Property 17: Cache TTL Behavior**
    - Test that cached data is served without API call when within TTL, and fresh fetch is triggered when TTL exceeded
    - **Validates: Requirements 11.2, 11.3, 11.4, 11.5**


  - [x] 2.6 Write property test for Pagination Correctness (Property 22)
    - **Property 22: Pagination Correctness**
    - Test that requesting page P with page_size S returns correct number of records and union of all pages equals full dataset
    - **Validates: Requirements 22.1**

  - [x] 2.7 Write property test for Response Envelope Consistency (Property 19)
    - **Property 19: Response Envelope Consistency**
    - Test that every API response contains exactly `data` (array), `metadata` (object), and `error` (null or object) keys
    - **Validates: Requirements 15.3**

- [x] 3. Checkpoint - Core data layer verification
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Backend services and routers
  - [x] 4.1 Implement Session Service and Router
    - Create `backend/app/services/session_service.py` with session/meeting retrieval, live session detection, and default session selection logic
    - Create `backend/app/routers/sessions.py` with GET `/api/sessions` and GET `/api/meetings` endpoints
    - Support query params: year, meeting_key, session_type
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 4.2 Write property test for Default Session Selection (Property 2)
    - **Property 2: Default Session Selection**
    - Test that algorithm returns live session if exists, else most recent completed, else nearest upcoming
    - **Validates: Requirements 1.4**


  - [x] 4.3 Implement Telemetry Service and Router
    - Create `backend/app/services/telemetry_service.py` with car data retrieval, multi-driver queries, and lap-scoped filtering
    - Create `backend/app/routers/telemetry.py` with GET `/api/car_data` and GET `/api/location` endpoints
    - Support query params: session_key, driver_number, lap_number, date_gt, date_lt
    - _Requirements: 2.1, 2.4, 2.8, 5.1_

  - [x] 4.4 Implement Timing Service and Router
    - Create `backend/app/services/timing_service.py` with lap data retrieval, best time detection, sector time calculations, interval/position queries
    - Create `backend/app/routers/timing.py` with GET `/api/laps`, GET `/api/intervals`, GET `/api/position`, GET `/api/pit`, GET `/api/stints` endpoints
    - Implement sorting, pagination, and filtering logic
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 6.1, 6.2, 7.1, 7.2_

  - [x] 4.5 Write property test for Best Time Detection (Property 6)
    - **Property 6: Best Time Detection**
    - Test that personal best is minimum time per driver and session best is overall minimum across all drivers
    - **Validates: Requirements 3.3**

  - [x] 4.6 Write property test for Table Sorting Correctness (Property 7)
    - **Property 7: Table Sorting Correctness**
    - Test that sorting produces non-decreasing sequence and is stable for equal elements
    - **Validates: Requirements 3.4, 7.4, 17.4**


  - [x] 4.7 Write property test for Data Filtering (Property 8)
    - **Property 8: Data Filtering by Selection**
    - Test that filtered results contain only and all records matching active filter criteria
    - **Validates: Requirements 3.6, 9.5, 10.3, 15.7**

  - [x] 4.8 Write property test for Data Aggregation Correctness (Property 14)
    - **Property 14: Data Aggregation Correctness**
    - Test that min ≤ all values, max ≥ all values, average between min/max, count equals input size
    - **Validates: Requirements 7.6, 13.3, 22.3**

  - [x] 4.9 Implement Live Polling Service and Router
    - Create `backend/app/services/live_polling_service.py` with background polling task, delta tracking, session state transitions
    - Create `backend/app/routers/live.py` with GET `/api/live/updates?since=timestamp` endpoint
    - Implement configurable polling interval (default 5s), session end detection, and delta query logic
    - _Requirements: 4.1, 4.7, 15.2_

  - [x] 4.10 Write property test for Live Updates Delta Query (Property 18)
    - **Property 18: Live Updates Delta Query**
    - Test that response contains exactly records with timestamps > T and no records ≤ T
    - **Validates: Requirements 15.2**

  - [x] 4.11 Implement Weather, Race Control, and Team Radio endpoints
    - Create router handlers for GET `/api/weather`, GET `/api/race_control`, GET `/api/team_radio`
    - Support filtering by session_key, category, driver_number, date ranges
    - _Requirements: 8.1, 9.1, 10.1_


  - [x] 4.12 Implement Admin Service and Router
    - Create `backend/app/services/admin_service.py` with DB stats, pruning logic, API key CRUD, health metrics, log retrieval
    - Create `backend/app/routers/admin.py` with all admin endpoints (health, cache/stats, cache/sessions, cache/invalidate, prune, prune/history, logs, export, api-key)
    - Implement automatic pruning trigger when DB exceeds threshold (default 2 GB), preserve favorites during pruning
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 23.1, 23.2, 23.8, 23.9_

  - [x] 4.13 Write property test for Pruning Preserves Favorites (Property 21)
    - **Property 21: Pruning Preserves Favorites**
    - Test that sessions associated with favorite drivers/teams/tracks are never removed during pruning
    - **Validates: Requirements 20.2**

  - [x] 4.14 Implement Preferences Service and Router
    - Create `backend/app/services/preferences_service.py` with user preferences CRUD and panel layout persistence
    - Create `backend/app/routers/preferences.py` with GET/PUT `/api/preferences` and GET/PUT `/api/preferences/layout`
    - _Requirements: 12.1, 12.2, 12.4, 12.5, 12.6_

  - [x] 4.15 Write property test for Request Validation (Property 20)
    - **Property 20: Request Validation**
    - Test that invalid params return 4xx with non-null error and empty data array
    - **Validates: Requirements 15.5**

  - [x] 4.16 Write property test for Feature Gating by API Key (Property 24)
    - **Property 24: Feature Gating by API Key**
    - Test that feature availability is deterministic based on API key state
    - **Validates: Requirements 23.3, 23.4**


- [x] 5. Checkpoint - Backend services complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Frontend core infrastructure
  - [x] 6.1 Set up API client, types, and React Query hooks
    - Create `frontend/src/api/client.ts` with axios wrapper configured for backend base URL
    - Create `frontend/src/api/types.ts` with TypeScript interfaces for all API response types (APIResponse, CarDataPoint, LapData, DriverInfo, WeatherData, LiveUpdateResponse, etc.)
    - Create hooks in `frontend/src/api/hooks/` for each resource (useSessions, useDrivers, useTelemetry, useLaps, etc.)
    - _Requirements: 15.3_

  - [x] 6.2 Set up app shell, routing, and theme
    - Create `frontend/src/components/layout/AppShell.tsx` with responsive sidebar navigation (collapsible on mobile)
    - Set up React Router with routes: Live, Sessions, Telemetry, Strategy, Settings, Admin
    - Implement dark theme by default with CSS variables, theme toggle support
    - Add ARIA labels, keyboard navigation, and skip-to-content link
    - _Requirements: 16.1, 16.2, 16.5, 16.6_

  - [x] 6.3 Set up Zustand store and polling manager
    - Create `frontend/src/store/` with slices for session state, preferences, notifications, polling status
    - Create `frontend/src/hooks/usePolling.ts` with configurable polling interval, retry logic (exponential backoff), and connectivity state tracking
    - _Requirements: 4.2, 4.5, 12.6_

  - [x] 6.4 Write property test for Polling Interval Bounds (Property 26)
    - **Property 26: Polling Interval Bounds Validation**
    - Test that values in [3, 30] are accepted and values outside are rejected, maintaining previous valid value
    - **Validates: Requirements 12.6**


- [x] 7. Frontend feature panels - Session and Telemetry
  - [x] 7.1 Implement Session Selector component
    - Create `frontend/src/components/sessions/SessionSelector.tsx` with hierarchical year → meeting → session browser
    - Display session status indicators (upcoming, live, completed) with visual badges
    - Highlight live sessions prominently with animated indicator
    - Implement default session selection (live → most recent → upcoming)
    - _Requirements: 1.1, 1.4, 1.5, 1.6_

  - [x] 7.2 Write property test for Session Hierarchy Grouping (Property 1)
    - **Property 1: Session Hierarchy Grouping**
    - Test that every session appears exactly once, grouped under correct year and meeting
    - **Validates: Requirements 1.1**

  - [x] 7.3 Implement Telemetry Panel with charts and tables
    - Create `frontend/src/components/telemetry/TelemetryChart.tsx` with time-series line charts (speed, RPM, throttle, brake, DRS, gear)
    - Create `frontend/src/components/telemetry/TelemetryTable.tsx` with tabular view
    - Implement multi-driver overlay (up to 4 drivers with distinct colors)
    - Implement chart/table toggle, zoom/pan on time axis, channel selection, dual y-axes
    - Implement lap-number selection for lap-scoped data viewing
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_

  - [x] 7.4 Write property test for Multi-Driver Telemetry Overlay (Property 3)
    - **Property 3: Multi-Driver Telemetry Overlay**
    - Test that overlay contains all data points from each selected driver with correct attribution
    - **Validates: Requirements 2.4**


  - [x] 7.5 Write property test for Lap-Scoped Data Filtering (Property 4)
    - **Property 4: Lap-Scoped Data Filtering**
    - Test that filtering by lap returns only timestamps within lap boundaries
    - **Validates: Requirements 2.8**

  - [x] 7.6 Write property test for Downsampling Preserves Peaks (Property 23)
    - **Property 23: Downsampling Preserves Peaks**
    - Test that downsampled output preserves all local min/max values from original dataset
    - **Validates: Requirements 22.2**

- [x] 8. Frontend feature panels - Timing and Position
  - [x] 8.1 Implement Lap Timing Panel
    - Create `frontend/src/components/timing/LapTimesTable.tsx` with sortable columns (driver, lap number, lap time), pagination, and driver filtering
    - Create `frontend/src/components/timing/SectorSplits.tsx` with sector time display
    - Implement color-coding: personal best (green), session best (purple), invalid laps (distinct marker)
    - Create lap time progression chart (line chart: laps vs time per driver)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 8.2 Write property test for Sector Times Invariant (Property 5)
    - **Property 5: Sector Times Invariant**
    - Test that sum of sector durations equals total lap duration within ±0.01s
    - **Validates: Requirements 3.2**

  - [x] 8.3 Implement Position and Interval Panel
    - Create `frontend/src/components/position/StandingsTable.tsx` with ranked list, gap to ahead, gap to leader
    - Create `frontend/src/components/position/PositionChart.tsx` with position evolution over laps
    - Implement position gain (green up) / loss (red down) indicators
    - Indicate pit lane and retired status
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_


  - [x] 8.4 Write property test for Position Change Detection (Property 12)
    - **Property 12: Position Change Direction Detection**
    - Test that green shown when position decreased numerically, red when increased, no indicator when unchanged
    - **Validates: Requirements 6.5**

- [x] 9. Frontend feature panels - Track Visualization
  - [x] 9.1 Implement SVG Track Map component
    - Create `frontend/src/components/track/TrackMap.tsx` with SVG circuit rendering from location coordinates
    - Create `frontend/src/components/track/CarMarker.tsx` with labeled SVG markers (driver number, team color)
    - Implement zoom/pan via mouse and touch gestures
    - Add overlays: corner numbers, DRS zones, pit lane entry/exit, start/finish line
    - Implement tooltip on hover/tap showing driver name, speed, position, gap to leader
    - _Requirements: 5.1, 5.2, 5.3, 5.6, 5.7, 5.8_

  - [x] 9.2 Implement live and historical track animation
    - Add smooth CSS/SVG animation transitions for car position updates during live sessions
    - Implement time scrubber slider for historical data playback
    - _Requirements: 5.4, 5.5_

  - [x] 9.3 Write property test for SVG Track Path from Coordinates (Property 9)
    - **Property 9: SVG Track Path from Coordinates**
    - Test that generated SVG path references every coordinate in sequential order
    - **Validates: Requirements 5.1**

  - [x] 9.4 Write property test for Car Marker Rendering (Property 10)
    - **Property 10: Car Marker Rendering from Position Data**
    - Test that SVG output contains exactly one marker per driver at correct coordinates
    - **Validates: Requirements 5.2**


- [x] 10. Checkpoint - Core panels complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Frontend feature panels - Strategy, Weather, Messages, Radio
  - [x] 11.1 Implement Pit Stop and Tyre Strategy Panel
    - Create `frontend/src/components/strategy/PitStopTable.tsx` with sortable pit stop data (driver, lap, duration)
    - Create `frontend/src/components/strategy/StrategyTimeline.tsx` with horizontal bar chart showing tyre compound usage per driver
    - Create `frontend/src/components/strategy/StintBar.tsx` with color-coded compound segments (red=soft, yellow=medium, white=hard, green=intermediate, blue=wet)
    - Display pit stop summary (stops per driver, fastest stop)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [x] 11.2 Write property test for Strategy Timeline Coverage (Property 13)
    - **Property 13: Strategy Timeline Coverage**
    - Test that stint bar segments cover all laps without gaps or overlaps
    - **Validates: Requirements 7.3**

  - [x] 11.3 Write property test for Consistent Value-to-Style Mapping (Property 11)
    - **Property 11: Consistent Value-to-Style Mapping**
    - Test that team colors, tyre compound colors, and race control icons are consistently mapped across all views
    - **Validates: Requirements 5.3, 7.5, 9.2, 13.2**

  - [x] 11.4 Implement Weather Panel
    - Create `frontend/src/components/weather/WeatherPanel.tsx` with compact current conditions summary
    - Create `frontend/src/components/weather/WeatherChart.tsx` with time-series chart for weather parameters
    - Support parameter selection and real-time updates
    - _Requirements: 8.1, 8.2, 8.3, 8.4_


  - [x] 11.5 Implement Race Control Messages and Flag Notifications
    - Create `frontend/src/components/messages/RaceControlFeed.tsx` with chronological message list, color-coded categories, and filtering
    - Create `frontend/src/components/messages/FlagNotification.tsx` with toast/modal alerts for flag status changes
    - Implement persistent track status banner visible from all views
    - Add configurable notification preferences (which flags trigger alerts)
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

  - [x] 11.6 Write property test for Chronological Message Ordering (Property 15)
    - **Property 15: Chronological Message Ordering**
    - Test that messages are displayed in strictly non-decreasing timestamp order
    - **Validates: Requirements 9.1**

  - [x] 11.7 Write property test for Notification Configuration Filtering (Property 16)
    - **Property 16: Notification Configuration Filtering**
    - Test that notification fires if and only if flag type is in enabled set
    - **Validates: Requirements 9.7**

  - [x] 11.8 Implement Team Radio Panel
    - Create `frontend/src/components/radio/TeamRadioList.tsx` with chronological radio recordings list
    - Create `frontend/src/components/radio/AudioPlayer.tsx` with audio playback from recording_url
    - Implement filtering by driver/team and team color display
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [x] 12. Frontend - Driver Info, Settings, Admin, and Preferences
  - [x] 12.1 Implement Driver Information display
    - Create `frontend/src/components/sessions/DriverList.tsx` with driver cards showing name, abbreviation, number, team, country, headshot
    - Create driver session summary panel (best lap, position, pit stops, laps completed, best sectors)
    - Apply team color-coding consistently
    - _Requirements: 13.1, 13.2, 13.3, 13.4_


  - [x] 12.2 Implement Settings Panel
    - Create `frontend/src/components/settings/PreferencesForm.tsx` with favorite drivers/teams/tracks selection
    - Implement display preferences (view mode, theme, default session type)
    - Create `frontend/src/components/settings/PollingConfig.tsx` with polling interval slider (3-30 seconds)
    - Add flag notification configuration
    - Persist preferences via backend API and load on startup
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

  - [x] 12.3 Implement Admin Dashboard Panel
    - Create `frontend/src/components/admin/AdminDashboard.tsx` with DB stats, health metrics, cached sessions list
    - Create `frontend/src/components/admin/PruningControls.tsx` with manual pruning trigger and pruning history
    - Create API key management UI (add/update/remove with masked display)
    - Display rate limit usage, access tier, and API key status
    - _Requirements: 20.3, 20.4, 20.5, 20.7, 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 23.1, 23.8_

  - [x] 12.4 Write property test for Feature Gating UI (Property 24)
    - **Property 24: Feature Gating by API Key**
    - Test that UI enables/disables features deterministically based on API key state
    - **Validates: Requirements 23.3, 23.4, 23.5**

- [x] 13. Frontend - Charts, Historical Comparison, and Responsive Layout
  - [x] 13.1 Implement chart and visualization options
    - Create `frontend/src/components/common/` with reusable chart components (LineChart, AreaChart, BarChart, ScatterPlot)
    - Implement chart export (PNG/SVG download)
    - Implement chart tooltips, brushing (time range selection), and dual y-axes
    - Add table components with sorting, filtering, pagination (configurable page size)
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_


  - [x] 13.2 Implement historical data access and comparison
    - Implement session search by driver name, circuit name, or date range
    - Implement cross-session lap time comparison chart (same driver different races, same track different years)
    - Display data freshness indicators (green=live, amber=recent cache, grey=archived)
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5_

  - [x] 13.3 Implement responsive layout and panel management
    - Implement resizable, reorderable, collapsible dashboard panels for desktop viewports
    - Implement vertical stacking with swipe/tab navigation for mobile
    - Add skeleton screens and loading states
    - Persist panel layout in user preferences
    - Implement lazy loading for off-screen panels
    - _Requirements: 16.1, 16.3, 16.4, 16.7, 16.8, 16.9, 22.4_

- [x] 14. Checkpoint - All frontend panels complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Integration, error handling, and live data wiring
  - [x] 15.1 Wire frontend polling to backend live updates
    - Connect `usePolling` hook to `/api/live/updates` endpoint
    - Update all panels (telemetry, timing, track map, positions, weather, messages) on each poll cycle without full page refresh
    - Implement connectivity indicator (connected/polling/error states)
    - Display session elapsed time, current lap, time remaining
    - Handle session end transition (live → completed)
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_


  - [x] 15.2 Implement frontend error handling and resilience
    - Add non-blocking toast notifications for backend unreachable
    - Implement per-panel error boundaries (one panel fails, others continue)
    - Add network connectivity lost warning banner
    - Implement retry with exponential backoff for polling failures
    - _Requirements: 19.1, 19.2, 19.3_

  - [x] 15.3 Implement backend error handling and resilience patterns
    - Add circuit breaker (5 consecutive failures → 60s cooldown)
    - Implement graceful degradation (each data type fails independently)
    - Add pass-through mode for SQLite unavailability
    - Ensure stale data is always preferred over error responses
    - _Requirements: 19.1, 19.4, 19.6_

  - [x] 15.4 Write integration tests for backend polling cycle
    - Test Backend → mocked OpenF1 API request/response
    - Test cache warming and serving cycle
    - Test admin operations (pruning, invalidation)
    - _Requirements: 4.1, 11.1, 20.4_

- [x] 16. Docker containerization
  - [x] 16.1 Create Backend Dockerfile
    - Multi-stage build: Python deps install stage → slim production stage
    - Copy application code, expose port 8000, run uvicorn
    - Include health check endpoint integration
    - _Requirements: 14.2, 14.7_

  - [x] 16.2 Create Frontend Dockerfile
    - Multi-stage build: Node.js build stage (Vite build) → nginx production stage
    - Create `frontend/nginx.conf` with SPA routing, gzip, and proxy pass to backend
    - Expose port 3000
    - _Requirements: 14.3, 14.8_


  - [x] 16.3 Create Docker Compose configuration
    - Create `docker-compose.yml` with backend, frontend services
    - Configure Docker volume for SQLite database persistence
    - Create `.env.example` with all configurable environment variables (OPENF1_BASE_URL, POLLING_INTERVAL, CACHE_TTL_LIVE, CACHE_TTL_HISTORICAL, BACKEND_PORT, FRONTEND_PORT)
    - Add backend health check configuration
    - _Requirements: 14.1, 14.4, 14.5, 14.6_

  - [x] 16.4 Write integration smoke test for Docker Compose
    - Test full-stack startup with `docker compose up`
    - Verify backend health endpoint responds
    - Verify frontend serves SPA
    - Verify backend → SQLite read/write cycle
    - _Requirements: 14.1, 14.6_

- [x] 17. Final checkpoint - Full application verification
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation after major milestones
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- Backend uses Python with Hypothesis for property-based tests and pytest for unit tests
- Frontend uses TypeScript with fast-check for property-based tests and Vitest for unit tests
- The Backend project structure follows the design: `app/routers/`, `app/services/`, `app/data/`, `app/models/`, `app/utils/`
- The Frontend project structure follows the design: `src/api/`, `src/components/`, `src/hooks/`, `src/store/`, `src/styles/`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.4", "1.5"] },
    { "id": 2, "tasks": ["1.6", "2.1", "2.3"] },
    { "id": 3, "tasks": ["2.2", "2.4", "6.1"] },
    { "id": 4, "tasks": ["2.5", "2.6", "2.7", "6.2", "6.3"] },
    { "id": 5, "tasks": ["4.1", "4.3", "4.4", "6.4"] },
    { "id": 6, "tasks": ["4.2", "4.5", "4.6", "4.7", "4.8", "4.9", "4.11"] },
    { "id": 7, "tasks": ["4.10", "4.12", "4.14"] },
    { "id": 8, "tasks": ["4.13", "4.15", "4.16"] },
    { "id": 9, "tasks": ["7.1", "7.3"] },
    { "id": 10, "tasks": ["7.2", "7.4", "7.5", "7.6", "8.1"] },
    { "id": 11, "tasks": ["8.2", "8.3", "9.1"] },
    { "id": 12, "tasks": ["8.4", "9.2", "9.3", "9.4"] },
    { "id": 13, "tasks": ["11.1", "11.4", "11.5", "11.8"] },
    { "id": 14, "tasks": ["11.2", "11.3", "11.6", "11.7", "12.1"] },
    { "id": 15, "tasks": ["12.2", "12.3", "13.1"] },
    { "id": 16, "tasks": ["12.4", "13.2", "13.3"] },
    { "id": 17, "tasks": ["15.1", "15.2", "15.3"] },
    { "id": 18, "tasks": ["15.4", "16.1", "16.2"] },
    { "id": 19, "tasks": ["16.3"] },
    { "id": 20, "tasks": ["16.4"] }
  ]
}
```
