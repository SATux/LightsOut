import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { PanelConfig, PanelLayoutConfig } from '../components/layout/types';
import { DEFAULT_LAYOUT } from '../components/layout/types';

export interface PanelLayoutState {
  layout: PanelLayoutConfig;
}

export interface PanelLayoutActions {
  /** Toggle collapse state of a panel */
  togglePanel: (panelId: string) => void;
  /** Set panel collapsed state */
  setCollapsed: (panelId: string, collapsed: boolean) => void;
  /** Reorder panels by moving a panel to a new position */
  reorderPanel: (panelId: string, newOrder: number) => void;
  /** Set panel width in grid columns */
  resizePanel: (panelId: string, width: number) => void;
  /** Toggle panel visibility */
  toggleVisibility: (panelId: string) => void;
  /** Set the active mobile tab index */
  setActiveMobileTab: (index: number) => void;
  /** Reset layout to defaults */
  resetLayout: () => void;
  /** Get visible panels sorted by order */
  getVisiblePanels: () => PanelConfig[];
}

export type PanelLayoutStore = PanelLayoutState & PanelLayoutActions;

export const usePanelLayoutStore = create<PanelLayoutStore>()(
  persist(
    (set, get) => ({
      layout: DEFAULT_LAYOUT,

      togglePanel: (panelId) =>
        set((state) => ({
          layout: {
            ...state.layout,
            panels: state.layout.panels.map((p) =>
              p.id === panelId ? { ...p, collapsed: !p.collapsed } : p
            ),
          },
        })),

      setCollapsed: (panelId, collapsed) =>
        set((state) => ({
          layout: {
            ...state.layout,
            panels: state.layout.panels.map((p) =>
              p.id === panelId ? { ...p, collapsed } : p
            ),
          },
        })),

      reorderPanel: (panelId, newOrder) =>
        set((state) => {
          const panels = [...state.layout.panels];
          const panelIndex = panels.findIndex((p) => p.id === panelId);
          if (panelIndex === -1) return state;

          const oldOrder = panels[panelIndex].order;
          const updatedPanels = panels.map((p) => {
            if (p.id === panelId) {
              return { ...p, order: newOrder };
            }
            // Shift other panels to make room
            if (oldOrder < newOrder) {
              // Moving down: shift panels in between up
              if (p.order > oldOrder && p.order <= newOrder) {
                return { ...p, order: p.order - 1 };
              }
            } else {
              // Moving up: shift panels in between down
              if (p.order >= newOrder && p.order < oldOrder) {
                return { ...p, order: p.order + 1 };
              }
            }
            return p;
          });

          return { layout: { ...state.layout, panels: updatedPanels } };
        }),

      resizePanel: (panelId, width) =>
        set((state) => ({
          layout: {
            ...state.layout,
            panels: state.layout.panels.map((p) =>
              p.id === panelId ? { ...p, width: Math.max(2, Math.min(12, width)) } : p
            ),
          },
        })),

      toggleVisibility: (panelId) =>
        set((state) => ({
          layout: {
            ...state.layout,
            panels: state.layout.panels.map((p) =>
              p.id === panelId ? { ...p, visible: !p.visible } : p
            ),
          },
        })),

      setActiveMobileTab: (index) =>
        set((state) => ({
          layout: { ...state.layout, activeMobileTab: index },
        })),

      resetLayout: () => set({ layout: DEFAULT_LAYOUT }),

      getVisiblePanels: () => {
        const { layout } = get();
        return layout.panels
          .filter((p) => p.visible)
          .sort((a, b) => a.order - b.order);
      },
    }),
    {
      name: 'f1-dashboard-panel-layout',
      storage: createJSONStorage(() => {
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage;
          }
        } catch {
          // localStorage not available
        }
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
