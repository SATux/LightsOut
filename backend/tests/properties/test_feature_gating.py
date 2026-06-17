"""Property-based tests for Feature Gating by API Key.

Feature: f1-dashboard, Property 24: Feature Gating by API Key

**Validates: Requirements 23.3, 23.4**

Tests that feature availability is deterministic based on API key state:
- With any valid (non-empty) API key, premium features are always enabled
- Without an API key (None or empty), premium features are always disabled
- Base features are always enabled regardless of API key state
- The output is deterministic: same input always produces same output
"""

from hypothesis import given, settings
from hypothesis import strategies as st

from app.utils.feature_gating import get_enabled_features


PREMIUM_FEATURES = {"live_telemetry", "live_location", "high_frequency_polling"}

BASE_FEATURES = {
    "sessions",
    "meetings",
    "laps",
    "intervals",
    "positions",
    "pit_stops",
    "stints",
    "weather",
    "race_control",
    "team_radio",
    "preferences",
    "admin",
}


# Strategy for valid (non-empty) API keys
valid_api_key_strategy = st.text(min_size=1, max_size=200).filter(lambda s: len(s.strip()) > 0 or len(s) > 0)

# Strategy for absent API keys (None or empty string)
absent_api_key_strategy = st.one_of(st.none(), st.just(""))


@settings(max_examples=100)
@given(api_key=valid_api_key_strategy)
def test_premium_features_enabled_with_valid_key(api_key: str):
    """Property 24: With any valid (non-empty) API key, premium features are always enabled.

    For any non-empty API key string, all premium features (live_telemetry,
    live_location, high_frequency_polling) SHALL be enabled.

    Feature: f1-dashboard, Property 24: Feature Gating by API Key
    **Validates: Requirements 23.3, 23.4**
    """
    features = get_enabled_features(api_key)

    for feature_name in PREMIUM_FEATURES:
        assert features[feature_name] is True, (
            f"Premium feature '{feature_name}' should be enabled with API key '{api_key}'"
        )


@settings(max_examples=100)
@given(api_key=absent_api_key_strategy)
def test_premium_features_disabled_without_key(api_key: str | None):
    """Property 24: Without an API key (None or empty), premium features are always disabled.

    When no API key is configured (None) or the key is empty, all premium
    features SHALL be disabled.

    Feature: f1-dashboard, Property 24: Feature Gating by API Key
    **Validates: Requirements 23.3, 23.4**
    """
    features = get_enabled_features(api_key)

    for feature_name in PREMIUM_FEATURES:
        assert features[feature_name] is False, (
            f"Premium feature '{feature_name}' should be disabled without API key (got: {api_key!r})"
        )


@settings(max_examples=100)
@given(api_key=st.one_of(st.none(), st.just(""), valid_api_key_strategy))
def test_base_features_always_enabled(api_key: str | None):
    """Property 24: Base features are always enabled regardless of API key state.

    For any API key state (present, absent, or empty), all base/free-tier
    features SHALL always be enabled.

    Feature: f1-dashboard, Property 24: Feature Gating by API Key
    **Validates: Requirements 23.3, 23.4**
    """
    features = get_enabled_features(api_key)

    for feature_name in BASE_FEATURES:
        assert features[feature_name] is True, (
            f"Base feature '{feature_name}' should always be enabled (API key: {api_key!r})"
        )


@settings(max_examples=100)
@given(api_key=st.one_of(st.none(), st.just(""), valid_api_key_strategy))
def test_feature_gating_is_deterministic(api_key: str | None):
    """Property 24: The output is deterministic - same input always produces same output.

    For any API key state, calling get_enabled_features multiple times with
    the same input SHALL always produce the same result.

    Feature: f1-dashboard, Property 24: Feature Gating by API Key
    **Validates: Requirements 23.3, 23.4**
    """
    result1 = get_enabled_features(api_key)
    result2 = get_enabled_features(api_key)

    assert result1 == result2, (
        f"Feature gating is not deterministic for API key {api_key!r}: "
        f"{result1} != {result2}"
    )
