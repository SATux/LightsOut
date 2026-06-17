import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { ConnectivityBanner } from './ConnectivityBanner';
import { usePollingStore } from '../../store/pollingStore';

describe('ConnectivityBanner', () => {
  beforeEach(() => {
    act(() => {
      usePollingStore.setState({
        isPolling: false,
        lastPollTime: null,
        consecutiveErrors: 0,
        connectionStatus: 'disconnected',
      });
    });
    // Reset navigator.onLine mock
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: true,
    });
  });

  it('renders nothing when online and no errors', () => {
    const { container } = render(<ConnectivityBanner />);
    expect(container.querySelector('.connectivity-banner')).toBeNull();
  });

  it('shows offline banner when browser is offline', () => {
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(<ConnectivityBanner />);
    expect(
      screen.getByText('Network connectivity lost. Displaying last known data.')
    ).toBeInTheDocument();
  });

  it('shows backend unreachable banner when polling errors accumulate', () => {
    act(() => {
      usePollingStore.setState({
        connectionStatus: 'error',
        consecutiveErrors: 3,
      });
    });

    render(<ConnectivityBanner />);
    expect(
      screen.getByText('Backend unreachable. Retrying automatically...')
    ).toBeInTheDocument();
  });

  it('does not show backend banner when only 1 error (could be transient)', () => {
    act(() => {
      usePollingStore.setState({
        connectionStatus: 'error',
        consecutiveErrors: 1,
      });
    });

    const { container } = render(<ConnectivityBanner />);
    expect(container.querySelector('.connectivity-banner')).toBeNull();
  });

  it('responds to online/offline events', () => {
    const { rerender } = render(<ConnectivityBanner />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Simulate going offline
    act(() => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: false,
      });
      window.dispatchEvent(new Event('offline'));
    });

    rerender(<ConnectivityBanner />);
    expect(
      screen.getByText('Network connectivity lost. Displaying last known data.')
    ).toBeInTheDocument();

    // Simulate coming back online
    act(() => {
      Object.defineProperty(navigator, 'onLine', {
        writable: true,
        value: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    rerender(<ConnectivityBanner />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('has the correct ARIA role for accessibility', () => {
    Object.defineProperty(navigator, 'onLine', {
      writable: true,
      value: false,
    });

    render(<ConnectivityBanner />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
