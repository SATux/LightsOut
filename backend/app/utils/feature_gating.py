"""Feature gating utility based on API key state.

Determines which features are available based on whether a valid
OpenF1 API key is configured. Premium features (live telemetry,
live location, high-frequency polling) require a valid API key.
"""


def get_enabled_features(api_key: str | None) -> dict:
    """Determine which features are enabled based on API key state.

    Args:
        api_key: The configured API key, or None if not configured.

    Returns:
        A dictionary mapping feature names to their enabled state (bool).
        Base features are always enabled. Premium features require a
        valid (non-empty) API key.
    """
    base_features = {
        "sessions": True,
        "meetings": True,
        "laps": True,
        "intervals": True,
        "positions": True,
        "pit_stops": True,
        "stints": True,
        "weather": True,
        "race_control": True,
        "team_radio": True,
        "preferences": True,
        "admin": True,
    }
    premium_features = {
        "live_telemetry": api_key is not None and len(api_key) > 0,
        "live_location": api_key is not None and len(api_key) > 0,
        "high_frequency_polling": api_key is not None and len(api_key) > 0,
    }
    return {**base_features, **premium_features}
