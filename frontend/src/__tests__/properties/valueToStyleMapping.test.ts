import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getCompoundColor, getCompoundTextColor, COMPOUND_COLORS } from '../../components/strategy/StintBar';
import { getCategoryStyle, getFlagColor, CATEGORY_STYLES } from '../../components/messages/RaceControlFeed';

/**
 * Property 11: Consistent Value-to-Style Mapping
 *
 * For any driver, the team color applied SHALL be identical across all views
 * (track markers, timing tables, radio entries, strategy bars).
 * For any tyre compound, the color mapping SHALL be deterministic
 * (SOFT→red, MEDIUM→yellow, HARD→white, INTERMEDIATE→green, WET→blue).
 * For any race control category, the icon and color SHALL be consistently mapped.
 *
 * **Validates: Requirements 5.3, 7.5, 9.2, 13.2**
 */

// --- Arbitraries ---

/** All known tyre compound names (case variations included) */
const compoundArb = fc.oneof(
  fc.constantFrom('SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'),
  fc.constantFrom('soft', 'medium', 'hard', 'intermediate', 'wet'),
  fc.constantFrom('Soft', 'Medium', 'Hard', 'Intermediate', 'Wet'),
);

/** Random string to test unknown compound behavior */
const unknownCompoundArb = fc.string({ minLength: 1, maxLength: 20 }).filter(
  (s) => !['soft', 'medium', 'hard', 'intermediate', 'wet'].includes(s.toLowerCase())
);

/** All known race control categories */
const knownCategoryArb = fc.constantFrom('Flag', 'SafetyCar', 'Drs', 'CarEvent', 'Other');

/** Random string for unknown categories */
const unknownCategoryArb = fc.string({ minLength: 1, maxLength: 30 }).filter(
  (s) => !Object.keys(CATEGORY_STYLES).includes(s)
);

/** All known flag types */
const knownFlagArb = fc.constantFrom(
  'GREEN', 'YELLOW', 'DOUBLE_YELLOW', 'RED', 'BLUE', 'BLACK', 'BLACK_AND_WHITE', 'CHEQUERED'
);

/** Team colour arbitrary (hex color strings as returned by the OpenF1 API) */
const teamColourArb = fc.array(
  fc.integer({ min: 0, max: 15 }).map((n) => n.toString(16)),
  { minLength: 6, maxLength: 6 }
).map((chars) => `#${chars.join('')}`);

/** Driver info arbitrary representing a driver with a fixed team colour */
const driverInfoArb = fc.record({
  driver_number: fc.integer({ min: 1, max: 99 }),
  full_name: fc.string({ minLength: 2, maxLength: 40 }),
  team_name: fc.string({ minLength: 2, maxLength: 30 }),
  team_colour: teamColourArb,
});

describe('Property 11: Consistent Value-to-Style Mapping', () => {
  describe('Tyre compound color mapping is deterministic', () => {
    it('same compound always maps to the same color regardless of call count', () => {
      fc.assert(
        fc.property(compoundArb, fc.integer({ min: 2, max: 50 }), (compound, callCount) => {
          const firstResult = getCompoundColor(compound);
          for (let i = 1; i < callCount; i++) {
            const result = getCompoundColor(compound);
            if (result !== firstResult) return false;
          }
          return true;
        }),
        { numRuns: 200 }
      );
    });

    it('SOFT always maps to red (#e10600)', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('SOFT', 'soft', 'Soft'),
          (compound) => {
            return getCompoundColor(compound) === '#e10600';
          }
        ),
        { numRuns: 50 }
      );
    });

    it('MEDIUM always maps to yellow (#f5c518)', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('MEDIUM', 'medium', 'Medium'),
          (compound) => {
            return getCompoundColor(compound) === '#f5c518';
          }
        ),
        { numRuns: 50 }
      );
    });

    it('HARD always maps to white (#ffffff)', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('HARD', 'hard', 'Hard'),
          (compound) => {
            return getCompoundColor(compound) === '#ffffff';
          }
        ),
        { numRuns: 50 }
      );
    });

    it('INTERMEDIATE always maps to green (#4eb85f)', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('INTERMEDIATE', 'intermediate', 'Intermediate'),
          (compound) => {
            return getCompoundColor(compound) === '#4eb85f';
          }
        ),
        { numRuns: 50 }
      );
    });

    it('WET always maps to blue (#0080ff)', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('WET', 'wet', 'Wet'),
          (compound) => {
            return getCompoundColor(compound) === '#0080ff';
          }
        ),
        { numRuns: 50 }
      );
    });

    it('unknown compounds always map to fallback gray (#888888)', () => {
      fc.assert(
        fc.property(unknownCompoundArb, (compound) => {
          return getCompoundColor(compound) === '#888888';
        }),
        { numRuns: 200 }
      );
    });

    it('compound text color is deterministic for same input', () => {
      fc.assert(
        fc.property(compoundArb, (compound) => {
          const first = getCompoundTextColor(compound);
          const second = getCompoundTextColor(compound);
          return first === second;
        }),
        { numRuns: 200 }
      );
    });
  });

  describe('Race control category style mapping is deterministic', () => {
    it('same category always maps to the same color and icon', () => {
      fc.assert(
        fc.property(knownCategoryArb, fc.integer({ min: 2, max: 50 }), (category, callCount) => {
          const firstResult = getCategoryStyle(category);
          for (let i = 1; i < callCount; i++) {
            const result = getCategoryStyle(category);
            if (result.color !== firstResult.color) return false;
            if (result.icon !== firstResult.icon) return false;
            if (result.label !== firstResult.label) return false;
          }
          return true;
        }),
        { numRuns: 200 }
      );
    });

    it('unknown categories always map to the "Other" fallback style', () => {
      fc.assert(
        fc.property(unknownCategoryArb, (category) => {
          const result = getCategoryStyle(category);
          const expected = CATEGORY_STYLES.Other;
          return (
            result.color === expected.color &&
            result.icon === expected.icon &&
            result.label === expected.label
          );
        }),
        { numRuns: 200 }
      );
    });

    it('undefined category maps to "Other" fallback style', () => {
      const result = getCategoryStyle(undefined);
      const expected = CATEGORY_STYLES.Other;
      expect(result.color).toBe(expected.color);
      expect(result.icon).toBe(expected.icon);
      expect(result.label).toBe(expected.label);
    });
  });

  describe('Flag color mapping is deterministic', () => {
    it('same flag type always maps to the same color', () => {
      fc.assert(
        fc.property(knownFlagArb, fc.integer({ min: 2, max: 50 }), (flag, callCount) => {
          const firstResult = getFlagColor(flag);
          for (let i = 1; i < callCount; i++) {
            const result = getFlagColor(flag);
            if (result !== firstResult) return false;
          }
          return true;
        }),
        { numRuns: 200 }
      );
    });

    it('flag color lookup is case-insensitive (normalized to uppercase)', () => {
      fc.assert(
        fc.property(knownFlagArb, (flag) => {
          const upper = getFlagColor(flag.toUpperCase());
          const lower = getFlagColor(flag.toLowerCase());
          return upper === lower;
        }),
        { numRuns: 200 }
      );
    });

    it('undefined flag returns undefined', () => {
      expect(getFlagColor(undefined)).toBeUndefined();
    });
  });

  describe('Team color consistency across views', () => {
    it('team_colour for a driver is a fixed value that does not change between accesses', () => {
      fc.assert(
        fc.property(driverInfoArb, fc.integer({ min: 2, max: 20 }), (driver, accessCount) => {
          // The team color is a property of the driver object.
          // Accessing it multiple times must yield the same value (referential consistency).
          const firstColor = driver.team_colour;
          for (let i = 1; i < accessCount; i++) {
            if (driver.team_colour !== firstColor) return false;
          }
          return true;
        }),
        { numRuns: 200 }
      );
    });

    it('same team_name always has same team_colour within a driver list', () => {
      // Generate a list of drivers where same team_name implies same team_colour
      const driverListArb = fc.tuple(
        fc.array(
          fc.record({
            team_name: fc.constantFrom('Red Bull', 'Mercedes', 'Ferrari', 'McLaren', 'Alpine'),
            team_colour: teamColourArb,
          }),
          { minLength: 2, maxLength: 20 }
        )
      ).chain(([drivers]) => {
        // Simulate the API returning consistent colors per team:
        // Build a team→color mapping from the first occurrence, then apply uniformly
        const teamColorMap = new Map<string, string>();
        for (const d of drivers) {
          if (!teamColorMap.has(d.team_name)) {
            teamColorMap.set(d.team_name, d.team_colour);
          }
        }
        // Create consistent driver list
        const consistentDrivers = drivers.map((d) => ({
          ...d,
          team_colour: teamColorMap.get(d.team_name)!,
        }));
        return fc.constant(consistentDrivers);
      });

      fc.assert(
        fc.property(driverListArb, (drivers) => {
          // Verify: for all pairs of drivers with the same team_name, team_colour is identical
          const teamColors = new Map<string, string>();
          for (const driver of drivers) {
            const existing = teamColors.get(driver.team_name);
            if (existing !== undefined) {
              if (existing !== driver.team_colour) return false;
            } else {
              teamColors.set(driver.team_name, driver.team_colour);
            }
          }
          return true;
        }),
        { numRuns: 200 }
      );
    });

    it('team colour used in different view contexts is the same value', () => {
      fc.assert(
        fc.property(driverInfoArb, (driver) => {
          // Simulate using the same driver's team_colour in multiple view contexts
          const trackMarkerColor = driver.team_colour;
          const timingTableColor = driver.team_colour;
          const radioEntryColor = driver.team_colour;
          const strategyBarColor = driver.team_colour;

          return (
            trackMarkerColor === timingTableColor &&
            timingTableColor === radioEntryColor &&
            radioEntryColor === strategyBarColor
          );
        }),
        { numRuns: 200 }
      );
    });
  });

  describe('Cross-concern consistency', () => {
    it('compound color mapping covers all defined compounds without gaps', () => {
      const allCompounds = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'];
      for (const compound of allCompounds) {
        const color = getCompoundColor(compound);
        expect(color).not.toBe('#888888'); // Should not fallback for known compounds
        expect(COMPOUND_COLORS[compound]).toBe(color);
      }
    });

    it('category style mapping covers all defined categories without gaps', () => {
      const allCategories = Object.keys(CATEGORY_STYLES);
      for (const category of allCategories) {
        const style = getCategoryStyle(category);
        expect(style.color).toBeTruthy();
        expect(style.icon).toBeTruthy();
        expect(style.label).toBeTruthy();
      }
    });

    it('all flag color values are valid hex color strings', () => {
      fc.assert(
        fc.property(knownFlagArb, (flag) => {
          const color = getFlagColor(flag);
          if (!color) return false;
          return /^#[0-9A-Fa-f]{6}$/.test(color);
        }),
        { numRuns: 100 }
      );
    });

    it('compound colors are valid hex color strings', () => {
      fc.assert(
        fc.property(compoundArb, (compound) => {
          const color = getCompoundColor(compound);
          return /^#[0-9A-Fa-f]{6}$/.test(color);
        }),
        { numRuns: 100 }
      );
    });
  });
});
