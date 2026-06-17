"""Tests for the Timing Service.

Tests lap data retrieval, best time detection, sorting, pagination,
interval/position/pit/stint queries.
"""

from unittest.mock import AsyncMock

import pytest

from app.services.timing_service import TimingService


class TestDetectBestTimes:
    """Tests for the detect_best_times method."""

    def test_empty_laps(self):
        """Should return empty list when given empty input."""
        service = TimingService.__new__(TimingService)
        result = service.detect_best_times([])
        assert result == []

    def test_single_driver_marks_personal_best(self):
        """Should mark the fastest valid lap as personal best for a single driver."""
        service = TimingService.__new__(TimingService)
        laps = [
            {"driver_number": 1, "lap_number": 1, "lap_duration": 90.5, "is_valid": True},
            {"driver_number": 1, "lap_number": 2, "lap_duration": 89.2, "is_valid": True},
            {"driver_number": 1, "lap_number": 3, "lap_duration": 91.0, "is_valid": True},
        ]
        result = service.detect_best_times(laps)

        assert result[0]["is_personal_best"] is False
        assert result[1]["is_personal_best"] is True  # 89.2 is fastest
        assert result[2]["is_personal_best"] is False

    def test_multiple_drivers_personal_bests(self):
        """Should mark personal bests independently per driver."""
        service = TimingService.__new__(TimingService)
        laps = [
            {"driver_number": 1, "lap_number": 1, "lap_duration": 90.0, "is_valid": True},
            {"driver_number": 1, "lap_number": 2, "lap_duration": 88.0, "is_valid": True},
            {"driver_number": 44, "lap_number": 1, "lap_duration": 87.5, "is_valid": True},
            {"driver_number": 44, "lap_number": 2, "lap_duration": 89.0, "is_valid": True},
        ]
        result = service.detect_best_times(laps)

        # Driver 1: lap 2 is personal best (88.0)
        assert result[0]["is_personal_best"] is False
        assert result[1]["is_personal_best"] is True

        # Driver 44: lap 1 is personal best (87.5)
        assert result[2]["is_personal_best"] is True
        assert result[3]["is_personal_best"] is False

    def test_session_best_detection(self):
        """Should mark the overall fastest lap as session best."""
        service = TimingService.__new__(TimingService)
        laps = [
            {"driver_number": 1, "lap_number": 1, "lap_duration": 90.0, "is_valid": True},
            {"driver_number": 1, "lap_number": 2, "lap_duration": 88.0, "is_valid": True},
            {"driver_number": 44, "lap_number": 1, "lap_duration": 87.5, "is_valid": True},
            {"driver_number": 44, "lap_number": 2, "lap_duration": 89.0, "is_valid": True},
        ]
        result = service.detect_best_times(laps)

        # 87.5 is the session best
        assert result[0]["is_session_best"] is False
        assert result[1]["is_session_best"] is False
        assert result[2]["is_session_best"] is True  # 87.5
        assert result[3]["is_session_best"] is False

    def test_invalid_laps_excluded_from_best(self):
        """Invalid laps should not be considered for personal or session best."""
        service = TimingService.__new__(TimingService)
        laps = [
            {"driver_number": 1, "lap_number": 1, "lap_duration": 85.0, "is_valid": False},
            {"driver_number": 1, "lap_number": 2, "lap_duration": 90.0, "is_valid": True},
            {"driver_number": 1, "lap_number": 3, "lap_duration": 91.0, "is_valid": True},
        ]
        result = service.detect_best_times(laps)

        # 85.0 is invalid, so 90.0 should be personal best
        assert result[0]["is_personal_best"] is False
        assert result[1]["is_personal_best"] is True
        assert result[2]["is_personal_best"] is False

    def test_none_duration_excluded(self):
        """Laps with None duration should not be considered for best."""
        service = TimingService.__new__(TimingService)
        laps = [
            {"driver_number": 1, "lap_number": 1, "lap_duration": None, "is_valid": True},
            {"driver_number": 1, "lap_number": 2, "lap_duration": 90.0, "is_valid": True},
        ]
        result = service.detect_best_times(laps)

        assert result[0]["is_personal_best"] is False
        assert result[1]["is_personal_best"] is True


class TestSortData:
    """Tests for the _sort_data method."""

    def test_sort_ascending_by_lap_number(self):
        """Should sort records in ascending order by the given field."""
        service = TimingService.__new__(TimingService)
        data = [
            {"lap_number": 3, "driver_number": 1},
            {"lap_number": 1, "driver_number": 1},
            {"lap_number": 2, "driver_number": 1},
        ]
        result = service._sort_data(data, "lap_number", "asc")
        assert [r["lap_number"] for r in result] == [1, 2, 3]

    def test_sort_descending(self):
        """Should sort records in descending order."""
        service = TimingService.__new__(TimingService)
        data = [
            {"lap_duration": 88.0},
            {"lap_duration": 90.0},
            {"lap_duration": 87.5},
        ]
        result = service._sort_data(data, "lap_duration", "desc")
        assert [r["lap_duration"] for r in result] == [90.0, 88.0, 87.5]

    def test_sort_with_none_values(self):
        """None values should be placed at the end of sorted results."""
        service = TimingService.__new__(TimingService)
        data = [
            {"lap_duration": None},
            {"lap_duration": 90.0},
            {"lap_duration": 87.5},
        ]
        result = service._sort_data(data, "lap_duration", "asc")
        assert result[0]["lap_duration"] == 87.5
        assert result[1]["lap_duration"] == 90.0
        assert result[2]["lap_duration"] is None

    def test_sort_by_driver_number(self):
        """Should sort by driver_number field."""
        service = TimingService.__new__(TimingService)
        data = [
            {"driver_number": 44, "lap_number": 1},
            {"driver_number": 1, "lap_number": 1},
            {"driver_number": 16, "lap_number": 1},
        ]
        result = service._sort_data(data, "driver_number", "asc")
        assert [r["driver_number"] for r in result] == [1, 16, 44]


class TestTimingServiceIntegration:
    """Integration tests for the timing service with mocked dependencies."""

    @pytest.fixture
    def mock_cache(self):
        """Create a mocked cache layer."""
        return AsyncMock()

    @pytest.fixture
    def mock_client(self):
        """Create a mocked OpenF1 client."""
        return AsyncMock()

    @pytest.fixture
    def service(self, mock_cache, mock_client):
        """Create a TimingService with mocked dependencies."""
        return TimingService(cache=mock_cache, client=mock_client)

    @pytest.mark.asyncio
    async def test_get_laps_basic(self, service, mock_cache):
        """Should retrieve laps and return paginated data."""
        mock_cache.get_or_fetch.return_value = (
            [
                {"driver_number": 1, "lap_number": 1, "lap_duration": 90.0, "is_valid": True},
                {"driver_number": 1, "lap_number": 2, "lap_duration": 88.0, "is_valid": True},
            ],
            False,
        )

        data, total = await service.get_laps(session_key=9159)

        assert total == 2
        assert len(data) == 2
        mock_cache.get_or_fetch.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_laps_with_sorting(self, service, mock_cache):
        """Should sort laps by the specified field."""
        mock_cache.get_or_fetch.return_value = (
            [
                {"driver_number": 1, "lap_number": 2, "lap_duration": 88.0, "is_valid": True},
                {"driver_number": 1, "lap_number": 1, "lap_duration": 90.0, "is_valid": True},
                {"driver_number": 1, "lap_number": 3, "lap_duration": 91.0, "is_valid": True},
            ],
            False,
        )

        data, total = await service.get_laps(
            session_key=9159, sort_by="lap_number", sort_order="asc"
        )

        assert [d["lap_number"] for d in data] == [1, 2, 3]

    @pytest.mark.asyncio
    async def test_get_laps_with_pagination(self, service, mock_cache):
        """Should paginate results correctly."""
        laps = [
            {"driver_number": 1, "lap_number": i, "lap_duration": 90.0 + i, "is_valid": True}
            for i in range(1, 6)
        ]
        mock_cache.get_or_fetch.return_value = (laps, False)

        data, total = await service.get_laps(
            session_key=9159, page=2, page_size=2
        )

        assert total == 5
        assert len(data) == 2
        assert data[0]["lap_number"] == 3
        assert data[1]["lap_number"] == 4

    @pytest.mark.asyncio
    async def test_get_intervals(self, service, mock_cache):
        """Should retrieve interval data."""
        mock_cache.get_or_fetch.return_value = (
            [
                {"driver_number": 1, "gap_to_leader": 0.0, "interval_to_ahead": 0.0},
                {"driver_number": 44, "gap_to_leader": 1.5, "interval_to_ahead": 1.5},
            ],
            False,
        )

        data = await service.get_intervals(session_key=9159)
        assert len(data) == 2

    @pytest.mark.asyncio
    async def test_get_positions(self, service, mock_cache):
        """Should retrieve position history data."""
        mock_cache.get_or_fetch.return_value = (
            [
                {"driver_number": 1, "position": 1},
                {"driver_number": 44, "position": 2},
            ],
            False,
        )

        data = await service.get_positions(session_key=9159)
        assert len(data) == 2

    @pytest.mark.asyncio
    async def test_get_pit_stops(self, service, mock_cache):
        """Should retrieve pit stop data."""
        mock_cache.get_or_fetch.return_value = (
            [
                {"driver_number": 1, "pit_duration": 23.5, "lap_number": 15},
            ],
            False,
        )

        data = await service.get_pit_stops(session_key=9159)
        assert len(data) == 1
        assert data[0]["pit_duration"] == 23.5

    @pytest.mark.asyncio
    async def test_get_stints(self, service, mock_cache):
        """Should retrieve stint data."""
        mock_cache.get_or_fetch.return_value = (
            [
                {"driver_number": 1, "stint_number": 1, "compound": "SOFT", "lap_start": 1, "lap_end": 20},
                {"driver_number": 1, "stint_number": 2, "compound": "MEDIUM", "lap_start": 21, "lap_end": 45},
            ],
            False,
        )

        data = await service.get_stints(session_key=9159)
        assert len(data) == 2
        assert data[0]["compound"] == "SOFT"
        assert data[1]["compound"] == "MEDIUM"

    @pytest.mark.asyncio
    async def test_get_laps_with_driver_filter(self, service, mock_cache):
        """Should pass driver_number filter to cache layer."""
        mock_cache.get_or_fetch.return_value = (
            [{"driver_number": 44, "lap_number": 1, "lap_duration": 88.0, "is_valid": True}],
            False,
        )

        data, total = await service.get_laps(session_key=9159, driver_number=44)

        assert len(data) == 1
        # Verify filter params were passed to cache
        call_kwargs = mock_cache.get_or_fetch.call_args
        assert call_kwargs[1]["params"]["driver_number"] == 44
