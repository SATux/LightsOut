# F1 Dashboard

A full-stack Formula 1 live timing and telemetry dashboard built with FastAPI (Python) and React (TypeScript). Fetches real-time and historical data from the [OpenF1 API](https://openf1.org) and presents it through interactive charts, tables, and visualizations.

## Features

- **Session Browser** — Hierarchical year > event > session selector for navigating the full F1 calendar
- **Live Timing** — Real-time lap times, positions, intervals, and sector splits with automatic polling
- **Telemetry Charts** — Speed, RPM, throttle, brake, DRS, and gear traces with multi-driver overlay (up to 4)
- **Track Map** — SVG circuit visualization with car position markers and DRS zones
- **Pit Strategy** — Tyre compound timelines, pit stop tables, and stint analysis
- **Weather** — Track and air temperature, humidity, wind, and rainfall charts
- **Race Control** — Chronological message feed with flag notifications
- **Team Radio** — Audio playback of team radio recordings
- **Position Tracker** — Standings table and position evolution chart
- **Historical Comparison** — Cross-session lap time comparison with data freshness indicators
- **Admin Dashboard** — Database stats, cache management, pruning controls, and API key management
- **Settings** — Favorite drivers/teams/tracks, polling interval, notification preferences

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.12, FastAPI, uvicorn, httpx, aiosqlite, Pydantic, structlog |
| Frontend | React 18, TypeScript, Vite, Zustand, Recharts, Axios, React Router |
| Database | SQLite (with WAL mode) |
| Testing | pytest + Hypothesis (backend), Vitest + fast-check (frontend) |
| Container | Docker, Docker Compose, nginx |

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│                 │     │                 │     │                 │
│   React SPA     │────▶│  nginx (proxy)  │────▶│  FastAPI        │
│   (port 3000)   │     │  /api/* → :8000 │     │  (port 8000)    │
│                 │     │                 │     │                 │
└─────────────────┘     └─────────────────┘     └────────┬────────┘
                                                         │
                                              ┌──────────┴──────────┐
                                              │                     │
                                         ┌────▼────┐         ┌─────▼─────┐
                                         │ SQLite  │         │ OpenF1    │
                                         │ (cache) │         │ API       │
                                         └─────────┘         └───────────┘
```

- **Frontend** — Single-page React app served by nginx. All `/api/*` requests are proxied to the backend.
- **Backend** — FastAPI application with TTL-based caching, rate limiting, circuit breaker, and graceful degradation.
- **Database** — SQLite stores cached API responses. Completed sessions are cached permanently; live data has a 10-second TTL.
- **OpenF1 API** — Free community API providing F1 session data, telemetry, timing, and more.

## Quick Start

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose v2+

### Run with Docker Compose

```bash
# Clone the repository
git clone https://github.com/<your-username>/f1-dashboard.git
cd f1-dashboard

# Copy environment config
cp .env.example .env

# Build and start
docker compose up --build -d

# Check status
docker compose ps
```

The app will be available at:
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Docs (Swagger)**: http://localhost:8000/docs

### Using the Dashboard

1. Open http://localhost:3000
2. Select a **Season** (year) from the dropdown
3. Click an **Event** (Grand Prix)
4. Click a **Session** (Practice, Qualifying, Race)
5. The dashboard panels will populate with data for that session

### Stop

```bash
docker compose down
```

## Local Development

### Backend

```bash
cd backend

# Create virtual environment
python -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run the server
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend

# Install dependencies
npm install

# Run dev server (proxies /api to localhost:8000)
npm run dev
```

### Run Tests

```bash
# Backend tests (pytest + hypothesis)
cd backend
pytest -v

# Frontend tests (vitest + fast-check)
cd frontend
npm run test
```

## Configuration

All configuration is via environment variables (see `.env.example`):

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENF1_BASE_URL` | `https://api.openf1.org/v1` | OpenF1 API endpoint |
| `POLLING_INTERVAL` | `5` | Seconds between live data polls |
| `CACHE_TTL_LIVE` | `10` | Cache TTL for live session data (seconds) |
| `CACHE_TTL_HISTORICAL` | `86400` | Cache TTL for historical data (seconds) |
| `BACKEND_PORT` | `8000` | Host port for the backend |
| `FRONTEND_PORT` | `3000` | Host port for the frontend |
| `API_KEY` | *(empty)* | OpenF1 API key (optional, enables premium features) |

### API Key / Tiers

- **Free tier** — Access to sessions, laps, positions, pit stops, stints, weather, race control, team radio. Rate limited to 3 req/s and 30 req/min.
- **Paid tier** — Adds live car telemetry (speed, RPM, throttle, brake, DRS), live GPS location data, and removes rate limits.

## Project Structure

```
.
├── backend/
│   ├── app/
│   │   ├── data/           # Repository, cache layer, OpenF1 client, rate limiter
│   │   ├── models/         # DB schema, Pydantic models
│   │   ├── routers/        # FastAPI route handlers
│   │   ├── services/       # Business logic (session, telemetry, timing, admin...)
│   │   └── utils/          # Logging, errors, resilience patterns
│   ├── tests/              # pytest tests (unit, property, integration)
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/            # Axios client, hooks, types
│   │   ├── components/     # React components (pages, panels, common)
│   │   ├── hooks/          # Custom hooks (polling, lazy loading)
│   │   ├── store/          # Zustand state stores
│   │   └── utils/          # Utilities (telemetry filters, downsample, etc.)
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── tests/
│   └── test_docker_smoke.py  # Integration smoke test
├── docker-compose.yml
├── .env.example
└── README.md
```

## Resilience Patterns

The backend implements several resilience patterns:

- **Circuit Breaker** — 5 consecutive failures to a data type opens the circuit for 60 seconds, preventing cascading failures
- **Graceful Degradation** — Each data type (telemetry, weather, laps, etc.) fails independently
- **Stale Data Preference** — Expired cache data is always served over error responses
- **Pass-Through Mode** — If SQLite becomes unavailable, the backend fetches directly from OpenF1 without caching
- **Rate Limiting** — Sliding window token bucket (3 req/s, 30 req/min) for the free API tier

## Testing

The project uses property-based testing extensively:

- **Backend** — 26 property tests with Hypothesis covering rate limiting, caching, pagination, sorting, filtering, aggregation, and more
- **Frontend** — 16 property tests with fast-check covering session hierarchy, telemetry overlay, sector times, position changes, strategy timelines, and more
- **Integration** — Full polling cycle tests with mocked OpenF1 API, and Docker Compose smoke tests

## License

MIT
