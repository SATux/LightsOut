import { create } from 'zustand';
import type { SessionInfo } from '../api/types';

export interface SessionState {
  currentSession: SessionInfo | null;
  sessions: SessionInfo[];
  isLive: boolean;
  loading: boolean;
}

export interface SessionActions {
  setCurrentSession: (session: SessionInfo | null) => void;
  setSessions: (sessions: SessionInfo[]) => void;
  setIsLive: (isLive: boolean) => void;
  setLoading: (loading: boolean) => void;
}

export type SessionStore = SessionState & SessionActions;

export const useSessionStore = create<SessionStore>((set) => ({
  currentSession: null,
  sessions: [],
  isLive: false,
  loading: false,

  setCurrentSession: (session) => set({ currentSession: session }),
  setSessions: (sessions) => set({ sessions }),
  setIsLive: (isLive) => set({ isLive }),
  setLoading: (loading) => set({ loading }),
}));
