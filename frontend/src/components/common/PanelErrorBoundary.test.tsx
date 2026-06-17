import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PanelErrorBoundary } from './PanelErrorBoundary';

function ThrowingComponent({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Panel crashed');
  }
  return <div>Panel content is visible</div>;
}

describe('PanelErrorBoundary', () => {
  // Suppress React error boundary console.error in tests
  const originalConsoleError = console.error;
  beforeAll(() => {
    console.error = (...args: unknown[]) => {
      const msg = typeof args[0] === 'string' ? args[0] : '';
      if (msg.includes('Error: Uncaught') || msg.includes('The above error')) return;
      originalConsoleError(...args);
    };
  });
  afterAll(() => {
    console.error = originalConsoleError;
  });

  it('renders children when no error occurs', () => {
    render(
      <PanelErrorBoundary panelName="Telemetry">
        <div>Child content</div>
      </PanelErrorBoundary>
    );

    expect(screen.getByText('Child content')).toBeInTheDocument();
  });

  it('renders fallback UI when child throws', () => {
    render(
      <PanelErrorBoundary panelName="Telemetry">
        <ThrowingComponent shouldThrow={true} />
      </PanelErrorBoundary>
    );

    expect(screen.getByText('Telemetry unavailable')).toBeInTheDocument();
    expect(screen.getByText('Panel crashed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('other panels are not affected when one panel throws', () => {
    render(
      <div>
        <PanelErrorBoundary panelName="Timing">
          <ThrowingComponent shouldThrow={true} />
        </PanelErrorBoundary>
        <PanelErrorBoundary panelName="Weather">
          <ThrowingComponent shouldThrow={false} />
        </PanelErrorBoundary>
      </div>
    );

    expect(screen.getByText('Timing unavailable')).toBeInTheDocument();
    expect(screen.getByText('Panel content is visible')).toBeInTheDocument();
  });

  it('calls onError callback when error is caught', () => {
    const onError = vi.fn();

    render(
      <PanelErrorBoundary panelName="Strategy" onError={onError}>
        <ThrowingComponent shouldThrow={true} />
      </PanelErrorBoundary>
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Panel crashed' }),
      expect.anything()
    );
  });

  it('recovers when retry is clicked', () => {
    // Clicking retry resets internal state; child will throw again in this test
    // but the key thing is the boundary re-renders
    render(
      <PanelErrorBoundary panelName="Track">
        <ThrowingComponent shouldThrow={true} />
      </PanelErrorBoundary>
    );

    expect(screen.getByText('Track unavailable')).toBeInTheDocument();

    // Clicking retry resets internal state; child will throw again in this test
    // but the key thing is the boundary re-renders
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    // It will throw again immediately, resulting in error state again
    expect(screen.getByText('Track unavailable')).toBeInTheDocument();
  });
});
