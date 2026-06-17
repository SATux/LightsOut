import { describe, it, expect, beforeEach } from 'vitest';
import { usePanelLayoutStore } from './panelLayoutStore';
import { DEFAULT_LAYOUT } from '../components/layout/types';

describe('panelLayoutStore', () => {
  beforeEach(() => {
    // Reset store state before each test
    usePanelLayoutStore.setState({ layout: structuredClone(DEFAULT_LAYOUT) });
  });

  describe('togglePanel', () => {
    it('toggles the collapsed state of a panel', () => {
      const store = usePanelLayoutStore.getState();
      const timingPanel = store.layout.panels.find((p) => p.id === 'timing');
      expect(timingPanel?.collapsed).toBe(false);

      store.togglePanel('timing');

      const updatedStore = usePanelLayoutStore.getState();
      const updatedPanel = updatedStore.layout.panels.find((p) => p.id === 'timing');
      expect(updatedPanel?.collapsed).toBe(true);
    });

    it('toggles back to expanded on second call', () => {
      const store = usePanelLayoutStore.getState();
      store.togglePanel('timing');
      store.togglePanel('timing');

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'timing');
      expect(panel?.collapsed).toBe(false);
    });

    it('does not affect other panels', () => {
      const store = usePanelLayoutStore.getState();
      store.togglePanel('timing');

      const updatedStore = usePanelLayoutStore.getState();
      const telemetryPanel = updatedStore.layout.panels.find((p) => p.id === 'telemetry');
      expect(telemetryPanel?.collapsed).toBe(false);
    });
  });

  describe('setCollapsed', () => {
    it('sets collapsed to true', () => {
      const store = usePanelLayoutStore.getState();
      store.setCollapsed('telemetry', true);

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'telemetry');
      expect(panel?.collapsed).toBe(true);
    });

    it('sets collapsed to false', () => {
      const store = usePanelLayoutStore.getState();
      store.setCollapsed('telemetry', true);
      store.setCollapsed('telemetry', false);

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'telemetry');
      expect(panel?.collapsed).toBe(false);
    });
  });

  describe('reorderPanel', () => {
    it('moves a panel to a new position', () => {
      const store = usePanelLayoutStore.getState();
      // Move 'timing' (order 0) to position 2
      store.reorderPanel('timing', 2);

      const updatedStore = usePanelLayoutStore.getState();
      const timing = updatedStore.layout.panels.find((p) => p.id === 'timing');
      expect(timing?.order).toBe(2);
    });

    it('shifts other panels when reordering down', () => {
      const store = usePanelLayoutStore.getState();
      // Move 'timing' (order 0) to position 2
      store.reorderPanel('timing', 2);

      const updatedStore = usePanelLayoutStore.getState();
      const telemetry = updatedStore.layout.panels.find((p) => p.id === 'telemetry');
      const track = updatedStore.layout.panels.find((p) => p.id === 'track');
      // telemetry was order 1, should shift to 0
      expect(telemetry?.order).toBe(0);
      // track was order 2, should shift to 1
      expect(track?.order).toBe(1);
    });

    it('handles non-existent panel ID gracefully', () => {
      const store = usePanelLayoutStore.getState();
      const beforePanels = [...store.layout.panels];
      store.reorderPanel('nonexistent', 3);

      const updatedStore = usePanelLayoutStore.getState();
      // Panels should be unchanged
      expect(updatedStore.layout.panels).toEqual(beforePanels);
    });
  });

  describe('resizePanel', () => {
    it('changes the width of a panel', () => {
      const store = usePanelLayoutStore.getState();
      store.resizePanel('timing', 8);

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'timing');
      expect(panel?.width).toBe(8);
    });

    it('clamps width to minimum of 2', () => {
      const store = usePanelLayoutStore.getState();
      store.resizePanel('timing', 1);

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'timing');
      expect(panel?.width).toBe(2);
    });

    it('clamps width to maximum of 12', () => {
      const store = usePanelLayoutStore.getState();
      store.resizePanel('timing', 15);

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'timing');
      expect(panel?.width).toBe(12);
    });
  });

  describe('toggleVisibility', () => {
    it('hides a visible panel', () => {
      const store = usePanelLayoutStore.getState();
      store.toggleVisibility('weather');

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'weather');
      expect(panel?.visible).toBe(false);
    });

    it('shows a hidden panel', () => {
      const store = usePanelLayoutStore.getState();
      store.toggleVisibility('weather');
      store.toggleVisibility('weather');

      const updatedStore = usePanelLayoutStore.getState();
      const panel = updatedStore.layout.panels.find((p) => p.id === 'weather');
      expect(panel?.visible).toBe(true);
    });
  });

  describe('setActiveMobileTab', () => {
    it('changes the active mobile tab', () => {
      const store = usePanelLayoutStore.getState();
      store.setActiveMobileTab(3);

      const updatedStore = usePanelLayoutStore.getState();
      expect(updatedStore.layout.activeMobileTab).toBe(3);
    });
  });

  describe('resetLayout', () => {
    it('resets layout to defaults after modifications', () => {
      const store = usePanelLayoutStore.getState();
      store.togglePanel('timing');
      store.resizePanel('telemetry', 12);
      store.setActiveMobileTab(5);

      store.resetLayout();

      const updatedStore = usePanelLayoutStore.getState();
      expect(updatedStore.layout).toEqual(DEFAULT_LAYOUT);
    });
  });

  describe('getVisiblePanels', () => {
    it('returns only visible panels sorted by order', () => {
      const store = usePanelLayoutStore.getState();
      store.toggleVisibility('weather'); // hide weather
      store.toggleVisibility('radio'); // hide radio

      const updatedStore = usePanelLayoutStore.getState();
      const visible = updatedStore.getVisiblePanels();
      expect(visible.every((p) => p.visible)).toBe(true);
      expect(visible.find((p) => p.id === 'weather')).toBeUndefined();
      expect(visible.find((p) => p.id === 'radio')).toBeUndefined();

      // Verify sorted by order
      for (let i = 1; i < visible.length; i++) {
        expect(visible[i].order).toBeGreaterThanOrEqual(visible[i - 1].order);
      }
    });
  });
});
