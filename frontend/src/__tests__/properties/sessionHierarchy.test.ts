import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import {
  getAvailableYears,
  getMeetingsForYear,
  getSessionsForMeeting,
} from '../../components/sessions/SessionSelector';
import type { MeetingInfo, SessionInfo } from '../../api/types';

/**
 * Property 1: Session Hierarchy Grouping
 *
 * For any list of session objects with year, meeting_key, and session_type fields,
 * the grouping algorithm SHALL produce a hierarchy where every session appears
 * exactly once, grouped under its correct year and meeting, with no orphaned or
 * duplicated entries.
 *
 * **Validates: Requirements 1.1**
 */

// --- Generators ---

const meetingArb: fc.Arbitrary<MeetingInfo> = fc.record({
  meeting_key: fc.integer({ min: 1, max: 10000 }),
  meeting_name: fc.string({ minLength: 1, maxLength: 30 }),
  year: fc.integer({ min: 2023, max: 2030 }),
  meeting_official_name: fc.constant(undefined),
  circuit_key: fc.constant(undefined),
  circuit_short_name: fc.constant(undefined),
  country_name: fc.constant(undefined),
  date_start: fc.constant(undefined),
});

const sessionTypeArb = fc.constantFrom(
  'Practice 1',
  'Practice 2',
  'Practice 3',
  'Qualifying',
  'Sprint Qualifying',
  'Sprint',
  'Race'
);

/**
 * Generates a list of meetings with unique meeting_keys, then for each meeting
 * generates 1-5 sessions referencing that meeting_key.
 */
function generateMeetingsAndSessions(): fc.Arbitrary<{
  meetings: MeetingInfo[];
  sessions: SessionInfo[];
}> {
  return fc
    .uniqueArray(meetingArb, { minLength: 1, maxLength: 20, selector: (m) => m.meeting_key })
    .chain((meetings) => {
      // For each meeting, generate sessions that reference it
      const sessionArbs = meetings.map((meeting) =>
        fc.array(
          fc.record({
            session_key: fc.integer({ min: 1, max: 100000 }),
            meeting_key: fc.constant(meeting.meeting_key),
            session_name: fc.string({ minLength: 1, maxLength: 20 }),
            session_type: sessionTypeArb,
            date_start: fc.constant(undefined),
            date_end: fc.constant(undefined),
            status: fc.constantFrom('upcoming', 'live', 'completed'),
          }),
          { minLength: 1, maxLength: 5 }
        )
      );

      return fc
        .tuple(...(sessionArbs as [fc.Arbitrary<SessionInfo[]>, ...fc.Arbitrary<SessionInfo[]>[]]))
        .map((sessionGroups) => {
          const allSessions = sessionGroups.flat();
          // Ensure globally unique session_keys
          const uniqueSessions = allSessions.filter(
            (s, i, arr) => arr.findIndex((x) => x.session_key === s.session_key) === i
          );
          return { meetings, sessions: uniqueSessions };
        });
    });
}

describe('Property 1: Session Hierarchy Grouping', () => {
  it('every session appears exactly once across all year→meeting groups', () => {
    fc.assert(
      fc.property(generateMeetingsAndSessions(), ({ meetings, sessions }) => {
        const years = getAvailableYears(meetings);

        // Collect all sessions through the hierarchy
        const collectedSessionKeys: number[] = [];

        for (const year of years) {
          const meetingsForYear = getMeetingsForYear(meetings, year);
          for (const meeting of meetingsForYear) {
            const sessionsForMeeting = getSessionsForMeeting(sessions, meeting.meeting_key);
            for (const session of sessionsForMeeting) {
              collectedSessionKeys.push(session.session_key);
            }
          }
        }

        // Every session should appear exactly once (no duplicates)
        const uniqueCollected = new Set(collectedSessionKeys);
        if (uniqueCollected.size !== collectedSessionKeys.length) {
          return false; // duplicates found
        }

        // Every session from the input should be present (no orphans)
        for (const session of sessions) {
          if (!collectedSessionKeys.includes(session.session_key)) {
            return false; // orphaned session
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });

  it('each session is in the correct meeting group (session.meeting_key matches)', () => {
    fc.assert(
      fc.property(generateMeetingsAndSessions(), ({ meetings, sessions }) => {
        const years = getAvailableYears(meetings);

        for (const year of years) {
          const meetingsForYear = getMeetingsForYear(meetings, year);
          for (const meeting of meetingsForYear) {
            const sessionsForMeeting = getSessionsForMeeting(sessions, meeting.meeting_key);
            for (const session of sessionsForMeeting) {
              if (session.meeting_key !== meeting.meeting_key) {
                return false; // session in wrong meeting group
              }
            }
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });

  it('each meeting is in the correct year group (meeting.year matches)', () => {
    fc.assert(
      fc.property(generateMeetingsAndSessions(), ({ meetings, sessions: _sessions }) => {
        const years = getAvailableYears(meetings);

        for (const year of years) {
          const meetingsForYear = getMeetingsForYear(meetings, year);
          for (const meeting of meetingsForYear) {
            if (meeting.year !== year) {
              return false; // meeting in wrong year group
            }
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });

  it('no orphaned entries - every session meeting_key exists in meetings', () => {
    fc.assert(
      fc.property(generateMeetingsAndSessions(), ({ meetings, sessions }) => {
        const meetingKeys = new Set(meetings.map((m) => m.meeting_key));

        for (const session of sessions) {
          if (!meetingKeys.has(session.meeting_key)) {
            return false; // session references non-existent meeting
          }
        }

        // Also verify completeness through the hierarchy
        const years = getAvailableYears(meetings);
        const allMeetingKeysInHierarchy = new Set<number>();

        for (const year of years) {
          const meetingsForYear = getMeetingsForYear(meetings, year);
          for (const meeting of meetingsForYear) {
            allMeetingKeysInHierarchy.add(meeting.meeting_key);
          }
        }

        // Every meeting should be reachable through the year hierarchy
        for (const meeting of meetings) {
          if (!allMeetingKeysInHierarchy.has(meeting.meeting_key)) {
            return false; // meeting not reachable through year hierarchy
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });
});
