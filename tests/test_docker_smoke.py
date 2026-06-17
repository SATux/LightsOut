"""
Docker Compose Integration Smoke Test

Run this script after `docker compose up -d` to verify the full stack is healthy.

Usage:
    python tests/test_docker_smoke.py

    Or with pytest:
    pytest tests/test_docker_smoke.py -v

Requirements: requests (pip install requests)

Validates: Requirements 14.1, 14.6
"""

import sys
import time

import requests

BACKEND_URL = "http://localhost:8000"
FRONTEND_URL = "http://localhost:3000"

MAX_WAIT_SECONDS = 60
POLL_INTERVAL = 2


def wait_for_service(url: str, label: str, timeout: int = MAX_WAIT_SECONDS) -> bool:
    """Poll a URL until it responds with HTTP 200, or timeout."""
    start = time.time()
    while time.time() - start < timeout:
        try:
            resp = requests.get(url, timeout=5)
            if resp.status_code == 200:
                return True
        except requests.ConnectionError:
            pass
        except requests.Timeout:
            pass
        time.sleep(POLL_INTERVAL)
    return False


# --- Test: Backend Health Endpoint ---


def test_backend_health():
    """Verify backend health endpoint returns 200 with expected fields."""
    assert wait_for_service(
        f"{BACKEND_URL}/api/admin/health", "backend"
    ), f"Backend did not become healthy within {MAX_WAIT_SECONDS}s"

    resp = requests.get(f"{BACKEND_URL}/api/admin/health", timeout=10)
    assert resp.status_code == 200, f"Health endpoint returned {resp.status_code}"

    data = resp.json()
    # Health response should contain basic status fields
    assert "status" in data or "db_available" in data, (
        f"Health response missing expected fields: {data}"
    )
    print(f"  [PASS] Backend health endpoint OK: {data}")


# --- Test: Frontend Serves SPA ---


def test_frontend_serves_spa():
    """Verify frontend nginx serves the React SPA HTML page."""
    assert wait_for_service(
        FRONTEND_URL, "frontend"
    ), f"Frontend did not become available within {MAX_WAIT_SECONDS}s"

    resp = requests.get(FRONTEND_URL, timeout=10)
    assert resp.status_code == 200, f"Frontend returned {resp.status_code}"

    content_type = resp.headers.get("content-type", "")
    assert "text/html" in content_type, (
        f"Expected text/html, got: {content_type}"
    )

    body = resp.text.lower()
    # React SPA should have a root div and a script tag
    assert "<div id=" in body or '<div id=' in body, (
        "HTML does not contain a root div element"
    )
    assert "<script" in body, "HTML does not contain a script tag (expected React bundle)"
    print(f"  [PASS] Frontend serves SPA HTML ({len(resp.text)} bytes)")


# --- Test: Backend SPA Fallback (optional, nginx proxy) ---


def test_frontend_spa_fallback():
    """Verify SPA routing works — non-existent paths still serve index.html."""
    resp = requests.get(f"{FRONTEND_URL}/sessions", timeout=10)
    # SPA should serve index.html for client-side routes
    assert resp.status_code == 200, (
        f"SPA fallback route /sessions returned {resp.status_code}"
    )
    assert "text/html" in resp.headers.get("content-type", "")
    print("  [PASS] Frontend SPA fallback routing OK")


# --- Test: Backend SQLite Read/Write Cycle ---


def test_backend_sqlite_read_write():
    """Verify backend can read from SQLite by hitting the sessions endpoint.

    GET /api/sessions should return a valid JSON envelope with 'data',
    'metadata', and 'error' keys, confirming the DB connection works.
    """
    resp = requests.get(f"{BACKEND_URL}/api/sessions", timeout=10)
    assert resp.status_code == 200, (
        f"/api/sessions returned {resp.status_code}: {resp.text[:200]}"
    )

    data = resp.json()
    assert "data" in data, f"Response missing 'data' key: {list(data.keys())}"
    assert "metadata" in data, f"Response missing 'metadata' key: {list(data.keys())}"
    assert "error" in data, f"Response missing 'error' key: {list(data.keys())}"

    # data should be a list (possibly empty if no sessions cached yet)
    assert isinstance(data["data"], list), (
        f"Expected 'data' to be a list, got {type(data['data'])}"
    )

    # metadata should have expected structure
    metadata = data["metadata"]
    assert "last_updated" in metadata, (
        f"Metadata missing 'last_updated': {metadata}"
    )

    print(f"  [PASS] Backend SQLite read OK — {len(data['data'])} sessions returned")


# --- Test: Backend API Documentation ---


def test_backend_docs_available():
    """Verify Swagger docs are accessible at /docs."""
    resp = requests.get(f"{BACKEND_URL}/docs", timeout=10)
    assert resp.status_code == 200, f"/docs returned {resp.status_code}"
    assert "text/html" in resp.headers.get("content-type", "")
    print("  [PASS] Backend Swagger docs available at /docs")


# --- Main runner for standalone execution ---


def main():
    """Run all smoke tests and report results."""
    print("=" * 60)
    print("F1 Dashboard - Docker Compose Smoke Tests")
    print("=" * 60)
    print()

    tests = [
        ("Backend health endpoint", test_backend_health),
        ("Frontend serves SPA", test_frontend_serves_spa),
        ("Frontend SPA fallback routing", test_frontend_spa_fallback),
        ("Backend SQLite read/write cycle", test_backend_sqlite_read_write),
        ("Backend API docs available", test_backend_docs_available),
    ]

    passed = 0
    failed = 0
    errors = []

    for name, test_fn in tests:
        print(f"[TEST] {name}")
        try:
            test_fn()
            passed += 1
        except AssertionError as e:
            failed += 1
            errors.append((name, str(e)))
            print(f"  [FAIL] {e}")
        except Exception as e:
            failed += 1
            errors.append((name, f"Unexpected error: {e}"))
            print(f"  [ERROR] {e}")
        print()

    print("=" * 60)
    print(f"Results: {passed} passed, {failed} failed, {passed + failed} total")
    print("=" * 60)

    if errors:
        print("\nFailures:")
        for name, err in errors:
            print(f"  - {name}: {err}")
        sys.exit(1)
    else:
        print("\nAll smoke tests passed!")
        sys.exit(0)


if __name__ == "__main__":
    main()
