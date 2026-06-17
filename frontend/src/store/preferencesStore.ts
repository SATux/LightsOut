import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { UserPreferences } from '../api/types';

export interface PreferencesState {
  preferences: UserPreferences;
}

export interface PreferencesActions {
  updatePreferences: (partial: Partial<UserPreferences>) => void;
  setPollingInterval: (seconds: number) => void;
  toggleTheme: () => void;
}

export type PreferencesStore = PreferencesState & PreferencesActions;

const DEFAULT_PREFERENCES: UserPreferences = {
  favorite_drivers: [],
  favorite_teams: [],
  favorite_tracks: [],
  default_view_mode: 'dashboard',
  theme: 'dark',
  default_session_type: 'Race',
  polling_interval_seconds: 5,
  flag_notifications: ['Red', 'Yellow', 'Safety Car'],
};

export const usePreferencesStore = create<PreferencesStore>()(
  persist(
    (set) => ({
      preferences: DEFAULT_PREFERENCES,

      updatePreferences: (partial) =>
        set((state) => ({
          preferences: { ...state.preferences, ...partial },
        })),

      setPollingInterval: (seconds) =>
        set((state) => {
          if (seconds < 3 || seconds > 30) {
            return state;
          }
          return {
            preferences: {
              ...state.preferences,
              polling_interval_seconds: seconds,
            },
          };
        }),

      toggleTheme: () =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            theme: state.preferences.theme === 'dark' ? 'light' : 'dark',
          },
        })),
    }),
    {
      name: 'f1-dashboard-preferences',
      storage: createJSONStorage(() => {
        try {
          // Test if localStorage is accessible
          if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage;
          }
        } catch {
          // localStorage not available (SSR, some test environments)
        }
        // Fallback in-memory storage
        const memoryStore: Record<string, string> = {};
        return {
          getItem: (key: string) => memoryStore[key] ?? null,
          setItem: (key: string, value: string) => { memoryStore[key] = value; },
          removeItem: (key: string) => { delete memoryStore[key]; },
        };
      }),
    }
  )
);
