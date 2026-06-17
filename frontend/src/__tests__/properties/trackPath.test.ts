import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { generateTrackPath } from '../../components/track/TrackMap';
import type { Coordinate } from '../../components/track/TrackMap';

/**
 * Property 9: SVG Track Path from Coordinates
 *
 * For any sequence of location coordinates (x, y), the generated SVG path data
 * SHALL reference every coordinate point in sequential order, producing a
 * continuous path that visits all points.
 *
 * **Validates: Requirements 5.1**
 */

// --- Generators ---

const coordinateArb: fc.Arbitrary<Coordinate> = fc.record({
  x: fc.double({ min: -10000, max: 10000, noNaN: true, noDefaultInfinity: true }),
  y: fc.double({ min: -10000, max: 10000, noNaN: true, noDefaultInfinity: true }),
});

describe('Property 9: SVG Track Path from Coordinates', () => {
  it('the first coordinate appears as an M (move) command', () => {
    fc.assert(
      fc.property(
        fc.array(coordinateArb, { minLength: 1, maxLength: 100 }),
        (coordinates) => {
          const path = generateTrackPath(coordinates);
          const first = coordinates[0];

          // The path should start with M followed by the first coordinate
          expect(path).toMatch(/^M\s/);
          expect(path).toContain(`M ${first.x} ${first.y}`);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('every subsequent coordinate appears as an L (line) command in order', () => {
    fc.assert(
      fc.property(
        fc.array(coordinateArb, { minLength: 2, maxLength: 100 }),
        (coordinates) => {
          const path = generateTrackPath(coordinates);

          // Each coordinate after the first should appear as L x y
          for (let i = 1; i < coordinates.length; i++) {
            const expected = `L ${coordinates[i].x} ${coordinates[i].y}`;
            expect(path).toContain(expected);
          }

          // Verify sequential order: the M command index should be before all L commands,
          // and L commands should appear in order
          const mIndex = path.indexOf(`M ${coordinates[0].x} ${coordinates[0].y}`);
          let lastIndex = mIndex;

          for (let i = 1; i < coordinates.length; i++) {
            const lStr = `L ${coordinates[i].x} ${coordinates[i].y}`;
            const lIndex = path.indexOf(lStr);
            expect(lIndex).toBeGreaterThan(lastIndex);
            lastIndex = lIndex;
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('the total number of coordinate references equals the input length', () => {
    fc.assert(
      fc.property(
        fc.array(coordinateArb, { minLength: 1, maxLength: 100 }),
        (coordinates) => {
          const path = generateTrackPath(coordinates);

          // Count M and L commands — each references one coordinate
          const mCommands = path.match(/M\s/g) || [];
          const lCommands = path.match(/L\s/g) || [];
          const totalReferences = mCommands.length + lCommands.length;

          expect(totalReferences).toBe(coordinates.length);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('path is closed with Z for 2+ coordinates', () => {
    fc.assert(
      fc.property(
        fc.array(coordinateArb, { minLength: 2, maxLength: 100 }),
        (coordinates) => {
          const path = generateTrackPath(coordinates);

          // Path should end with Z
          expect(path.trimEnd()).toMatch(/Z$/);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('single coordinate produces only an M command without Z', () => {
    fc.assert(
      fc.property(coordinateArb, (coordinate) => {
        const path = generateTrackPath([coordinate]);

        expect(path).toBe(`M ${coordinate.x} ${coordinate.y}`);
        expect(path).not.toContain('L');
        expect(path).not.toContain('Z');
      }),
      { numRuns: 200 }
    );
  });

  it('empty coordinates produces an empty string', () => {
    const path = generateTrackPath([]);
    expect(path).toBe('');
  });
});
