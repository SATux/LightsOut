import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ToastNotification } from './ToastNotification';
import { useNotificationStore } from '../../store/notificationStore';

describe('ToastNotification', () => {
  beforeEach(() => {
    // Reset the notification store before each test
    act(() => {
      useNotificationStore.getState().clearAll();
    });
  });

  it('renders nothing when there are no notifications', () => {
    const { container } = render(<ToastNotification />);
    expect(container.querySelector('.toast-container')).toBeNull();
  });

  it('renders a notification when one is added', () => {
    act(() => {
      useNotificationStore.getState().addNotification({
        type: 'error',
        message: 'Backend unreachable',
      });
    });

    render(<ToastNotification />);
    expect(screen.getByText('Backend unreachable')).toBeInTheDocument();
  });

  it('applies the correct CSS class based on notification type', () => {
    act(() => {
      useNotificationStore.getState().addNotification({
        type: 'warning',
        message: 'Connection issue',
      });
    });

    render(<ToastNotification />);
    const toastItem = screen.getByRole('alert');
    expect(toastItem.classList.contains('toast-item--warning')).toBe(true);
  });

  it('dismisses a notification when the dismiss button is clicked', () => {
    act(() => {
      useNotificationStore.getState().addNotification({
        type: 'info',
        message: 'Test notification',
      });
    });

    render(<ToastNotification />);
    expect(screen.getByText('Test notification')).toBeInTheDocument();

    const dismissBtn = screen.getByLabelText('Dismiss notification');
    fireEvent.click(dismissBtn);

    expect(screen.queryByText('Test notification')).not.toBeInTheDocument();
  });

  it('shows at most 5 notifications', () => {
    act(() => {
      for (let i = 0; i < 7; i++) {
        useNotificationStore.getState().addNotification({
          type: 'info',
          message: `Notification ${i}`,
        });
      }
    });

    render(<ToastNotification />);
    const alerts = screen.getAllByRole('alert');
    expect(alerts.length).toBe(5);
  });

  it('auto-dismisses notifications after timeout', () => {
    vi.useFakeTimers();

    act(() => {
      useNotificationStore.getState().addNotification({
        type: 'error',
        message: 'Will auto-dismiss',
      });
    });

    render(<ToastNotification />);
    expect(screen.getByText('Will auto-dismiss')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.queryByText('Will auto-dismiss')).not.toBeInTheDocument();

    vi.useRealTimers();
  });
});
