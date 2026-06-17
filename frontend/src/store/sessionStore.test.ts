import { describe, it, expect, beforeEach } from 'vitest';
import { useSessionStore } from './sessionStore';
import type { SessionInfo } from '../api/types';

describe('sessionStore', () => {
  beforeEach(() => {
    useSessionStore.setState({
      currentSession: null,
      sessions: [],
      isLive: false,
      loading: false,
    });
  });

  it('sets current session', () => {
    const session: SessionInfo = {
      session_key: 9001,
      meeting_key: 1234,
      session_name: 'Race',
      session_type: 'Race',
    };
    useSessionStore.getState().setCurrentSession(session);
    expect(useSessionStore.getState().currentSession).toEqual(session);
  });

  it('sets sessions list', () => {
    const sessions: SessionInfo[] = [
      { session_key: 1, meeting_key: 100, session_name: 'FP1', session_type: 'Practice' },
      { session_key: 2, meeting_key: 100, session_name: 'Race', session_type: 'Race' },
    ];
    useSessionStore.getState().setSessions(sessions);
    expect(useSessionStore.getState().sessions).toHaveLength(2);
  });

  it('sets isLive flag', () => {
    useSessionStore.getState().setIsLive(true);
    expect(useSessionStore.getState().isLive).toBe(true);
  });

  it('sets loading state', () => {
    useSessionStore.getState().setLoading(true);
    expect(useSessionStore.getState().loading).toBe(true);
  });

  it('clears current session with null', () => {
    const session: SessionInfo = {
      session_key: 1,
      meeting_key: 100,
      session_name: 'Race',
      session_type: 'Race',
    };
    useSessionStore.getState().setCurrentSession(session);
    useSessionStore.getState().setCurrentSession(null);
    expect(useSessionStore.getState().currentSession).toBeNull();
  });
});
