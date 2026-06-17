/**
 * Types for the dashboard panel layout system.
 */

export interface PanelConfig {
  id: string;
  title: string;
  /** Whether the panel is currently collapsed */
  collapsed: boolean;
  /** Panel order index (lower = first) */
  order: number;
  /** Width in grid columns (1-12) for desktop */
  width: number;
  /** Whether this panel is visible */
  visible: boolean;
}

export interface PanelLayoutConfig {
  panels: PanelConfig[];
  /** Active tab index for mobile swipe/tab navigation */
  activeMobileTab: number;
}

export const DEFAULT_PANELS: PanelConfig[] = [
  { id: 'timing', title: 'Timing', collapsed: false, order: 0, width: 6, visible: true },
  { id: 'telemetry', title: 'Telemetry', collapsed: false, order: 1, width: 6, visible: true },
  { id: 'track', title: 'Track Map', collapsed: false, order: 2, width: 4, visible: true },
  { id: 'position', title: 'Positions', collapsed: false, order: 3, width: 4, visible: true },
  { id: 'strategy', title: 'Strategy', collapsed: false, order: 4, width: 4, visible: true },
  { id: 'weather', title: 'Weather', collapsed: false, order: 5, width: 3, visible: true },
  { id: 'messages', title: 'Messages', collapsed: false, order: 6, width: 5, visible: true },
  { id: 'radio', title: 'Team Radio', collapsed: false, order: 7, width: 4, visible: true },
];

export const DEFAULT_LAYOUT: PanelLayoutConfig = {
  panels: DEFAULT_PANELS,
  activeMobileTab: 0,
};
