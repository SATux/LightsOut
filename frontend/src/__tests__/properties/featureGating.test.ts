import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import {
  getEnabledFeatures,
  isFeatureEnabled,
  BASE_FEATURES,
  PREMIUM_FEATURES,
} from '../../utils/featureGating';

/**
 * Property 24: Feature Gating by API Key
 *
 * For any API key state (configured/not configured, paid/free tier),
 * the UI features that are gated behind the API key are consistently
 * enabled or disabled. Live telemetry is only available when a paid API key
 * is configured.
 *
 * **Validates: Requirements 23.3, 23.4, 23.5**
 */
describe('Property 24: Feature Gating by API Key', () => {
  // Strategy for valid (non-empty) API keys
  const validApiKeyArb = fc.string({ minLength: 1, maxLength: 200 });

  // Strategy for absent API keys (null, undefined, or empty string)
  const absentApiKeyArb = fc.constantFrom(null, undefined, '');

  // Strategy for any API key state
  const anyApiKeyArb = fc.oneof(
    validApiKeyArb,
    fc.constant(null as string | null),
    fc.constant(undefined as string | undefined),
    fc.constant('')
  );

  it('premium features are enabled with any valid (non-empty) API key', () => {
    fc.assert(
      fc.property(validApiKeyArb, (apiKey) => {
        const features = getEnabledFeatures(apiKey);

        for (const feature of PREMIUM_FEATURES) {
          if (!features[feature]) {
            return false;
          }
        }
        return true;
      })
    );
  });

  it('premium features are disabled without an API key (null, undefined, or empty)', () => {
    fc.assert(
      fc.property(absentApiKeyArb, (apiKey) => {
        const features = getEnabledFeatures(apiKey);

        for (const feature of PREMIUM_FEATURES) {
          if (features[feature]) {
            return false;
          }
        }
        return true;
      })
    );
  });

  it('base features are always enabled regardless of API key state', () => {
    fc.assert(
      fc.property(anyApiKeyArb, (apiKey) => {
        const features = getEnabledFeatures(apiKey);

        for (const feature of BASE_FEATURES) {
          if (!features[feature]) {
            return false;
          }
        }
        return true;
      })
    );
  });

  it('feature gating is deterministic - same input produces same output', () => {
    fc.assert(
      fc.property(anyApiKeyArb, (apiKey) => {
        const result1 = getEnabledFeatures(apiKey);
        const result2 = getEnabledFeatures(apiKey);

        // All keys must have the same value
        const keys1 = Object.keys(result1) as Array<keyof typeof result1>;
        for (const key of keys1) {
          if (result1[key] !== result2[key]) {
            return false;
          }
        }
        return true;
      })
    );
  });

  it('isFeatureEnabled returns consistent results with getEnabledFeatures', () => {
    fc.assert(
      fc.property(
        anyApiKeyArb,
        fc.constantFrom(...BASE_FEATURES, ...PREMIUM_FEATURES),
        (apiKey, featureName) => {
          const features = getEnabledFeatures(apiKey);
          const singleCheck = isFeatureEnabled(featureName, apiKey);
          return features[featureName] === singleCheck;
        }
      )
    );
  });

  it('premium features are a strict superset gate - all toggle together based on key presence', () => {
    fc.assert(
      fc.property(anyApiKeyArb, (apiKey) => {
        const features = getEnabledFeatures(apiKey);

        // All premium features must have the same enabled state
        const premiumStates = PREMIUM_FEATURES.map((f) => features[f]);
        const allSame = premiumStates.every((s) => s === premiumStates[0]);
        return allSame;
      })
    );
  });
});
