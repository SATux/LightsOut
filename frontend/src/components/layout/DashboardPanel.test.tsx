import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DashboardPanel } from './DashboardPanel';
import { DashboardGrid } from './DashboardGrid';
import { SkeletonScreen } from './SkeletonScreen';
import { usePanelLayoutStore } from '../../store/panelLayoutStore';
import { DEFAULT_LAYOUT } from './types';

// Mock IntersectionObserver as a proper class
class MockIntersectionObserver {
  callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    // Simulate immediate visibility
    setTimeout(() => {
      this.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver
      );
    }, 0);
  }
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
  root = null;
  rootMargin = '';
  thresholds = [0];
  takeRecords = vi.fn(() => []);
}

beforeEach(() => {
  usePanelLayoutStore.setState({ layout: structuredClone(DEFAULT_LAYOUT) });
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

describe('DashboardPanel', () => {
  it('renders the panel with title and content', () => {
    render(
      <DashboardPanel id="test" title="Test Panel" collapsed={false} lazy={false}>
        <p>Panel content</p>
      </DashboardPanel>
    );

    expect(screen.getByText('Test Panel')).toBeInTheDocument();
    expect(screen.getByText('Panel content')).toBeInTheDocument();
  });

  it('hides content when collapsed', () => {
    render(
      <DashboardPanel id="test" title="Test Panel" collapsed={true}>
        <p>Panel content</p>
      </DashboardPanel>
    );

    expect(screen.getByText('Test Panel')).toBeInTheDocument();
    expect(screen.queryByText('Panel content')).not.toBeInTheDocument();
  });

  it('has accessible collapse button', () => {
    render(
      <DashboardPanel id="test" title="Test Panel" collapsed={false}>
        <p>Panel content</p>
      </DashboardPanel>
    );

    const collapseBtn = screen.getByLabelText('Collapse Test Panel panel');
    expect(collapseBtn).toBeInTheDocument();
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows expand label when collapsed', () => {
    render(
      <DashboardPanel id="test" title="Test Panel" collapsed={true}>
        <p>Panel content</p>
      </DashboardPanel>
    );

    const expandBtn = screen.getByLabelText('Expand Test Panel panel');
    expect(expandBtn).toBeInTheDocument();
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
  });

  it('toggles panel on collapse button click', () => {
    render(
      <DashboardPanel id="timing" title="Timing" collapsed={false}>
        <p>Timing content</p>
      </DashboardPanel>
    );

    const collapseBtn = screen.getByLabelText('Collapse Timing panel');
    fireEvent.click(collapseBtn);

    // Verify the store was updated
    const state = usePanelLayoutStore.getState();
    const panel = state.layout.panels.find((p) => p.id === 'timing');
    expect(panel?.collapsed).toBe(true);
  });

  it('renders skeleton screen in loading state', () => {
    render(
      <DashboardPanel id="test" title="Test Panel" collapsed={false} loading={true} skeletonVariant="chart">
        <p>Panel content</p>
      </DashboardPanel>
    );

    expect(screen.getByLabelText('Loading chart')).toBeInTheDocument();
    expect(screen.queryByText('Panel content')).not.toBeInTheDocument();
  });

  it('has correct region role and aria-label', () => {
    render(
      <DashboardPanel id="test" title="My Panel" collapsed={false}>
        <p>Content</p>
      </DashboardPanel>
    );

    expect(screen.getByRole('region', { name: 'My Panel panel' })).toBeInTheDocument();
  });
});

describe('SkeletonScreen', () => {
  it('renders default skeleton with lines', () => {
    render(<SkeletonScreen lines={4} />);
    expect(screen.getByLabelText('Loading content')).toBeInTheDocument();
  });

  it('renders chart variant', () => {
    render(<SkeletonScreen variant="chart" />);
    expect(screen.getByLabelText('Loading chart')).toBeInTheDocument();
  });

  it('renders table variant', () => {
    render(<SkeletonScreen variant="table" lines={5} />);
    expect(screen.getByLabelText('Loading table')).toBeInTheDocument();
  });

  it('shows aria-busy=true for accessibility', () => {
    render(<SkeletonScreen />);
    const container = screen.getByLabelText('Loading content');
    expect(container).toHaveAttribute('aria-busy', 'true');
  });
});

describe('DashboardGrid', () => {
  it('renders panels from the layout store', () => {
    const panelContent = {
      timing: <p>Timing content</p>,
      telemetry: <p>Telemetry content</p>,
    };

    render(<DashboardGrid panelContent={panelContent} />);

    // Both desktop and mobile views have panel titles, use getAllByText
    expect(screen.getAllByText('Timing').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Telemetry').length).toBeGreaterThanOrEqual(1);
  });

  it('renders all visible default panels', () => {
    const panelContent = {};
    render(<DashboardGrid panelContent={panelContent} />);

    // All default panels should be visible (in both desktop and mobile views)
    expect(screen.getAllByText('Timing').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Telemetry').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Track Map').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Positions').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Strategy').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Weather').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Messages').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Team Radio').length).toBeGreaterThanOrEqual(1);
  });

  it('shows mobile tab bar in mobile layout', () => {
    const panelContent = {};
    render(<DashboardGrid panelContent={panelContent} />);

    // Tab bar should exist (even if hidden via CSS on desktop)
    expect(screen.getByRole('tablist', { name: 'Dashboard panels' })).toBeInTheDocument();
  });
});
