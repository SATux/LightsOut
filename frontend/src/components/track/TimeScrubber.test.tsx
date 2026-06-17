import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TimeScrubber, formatTimestamp } from './TimeScrubber';

describe('formatTimestamp', () => {
  it('formats a valid ISO timestamp to HH:MM:SS', () => {
    expect(formatTimestamp('2024-03-24T15:30:45Z')).toBe('15:30:45');
  });

  it('pads single-digit values with zeros', () => {
    expect(formatTimestamp('2024-01-01T01:02:03Z')).toBe('01:02:03');
  });

  it('returns placeholder for empty string', () => {
    expect(formatTimestamp('')).toBe('--:--:--');
  });

  it('returns placeholder for invalid date string', () => {
    expect(formatTimestamp('not-a-date')).toBe('--:--:--');
  });

  it('handles midnight correctly', () => {
    expect(formatTimestamp('2024-03-24T00:00:00Z')).toBe('00:00:00');
  });
});

describe('TimeScrubber', () => {
  const mockTimestamps = [
    '2024-03-24T15:00:00Z',
    '2024-03-24T15:00:05Z',
    '2024-03-24T15:00:10Z',
    '2024-03-24T15:00:15Z',
    '2024-03-24T15:00:20Z',
  ];

  it('renders play button, slider, and timestamp display', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={mockTimestamps}
        currentIndex={0}
        onChange={onChange}
        isPlaying={false}
        onPlayPause={onPlayPause}
      />
    );

    expect(screen.getByRole('button', { name: /Play playback/ })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /Time position/ })).toBeInTheDocument();
    expect(screen.getByText('15:00:00')).toBeInTheDocument();
  });

  it('shows pause icon when playing', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={mockTimestamps}
        currentIndex={2}
        onChange={onChange}
        isPlaying={true}
        onPlayPause={onPlayPause}
      />
    );

    expect(screen.getByRole('button', { name: /Pause playback/ })).toBeInTheDocument();
  });

  it('calls onPlayPause when play button is clicked', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={mockTimestamps}
        currentIndex={0}
        onChange={onChange}
        isPlaying={false}
        onPlayPause={onPlayPause}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Play playback/ }));
    expect(onPlayPause).toHaveBeenCalledTimes(1);
  });

  it('calls onChange when slider value changes', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={mockTimestamps}
        currentIndex={0}
        onChange={onChange}
        isPlaying={false}
        onPlayPause={onPlayPause}
      />
    );

    const slider = screen.getByRole('slider', { name: /Time position/ });
    fireEvent.change(slider, { target: { value: '3' } });
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('displays the timestamp for the current index', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={mockTimestamps}
        currentIndex={4}
        onChange={onChange}
        isPlaying={false}
        onPlayPause={onPlayPause}
      />
    );

    expect(screen.getByText('15:00:20')).toBeInTheDocument();
  });

  it('disables controls when timestamps array is empty', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={[]}
        currentIndex={0}
        onChange={onChange}
        isPlaying={false}
        onPlayPause={onPlayPause}
      />
    );

    expect(screen.getByRole('button', { name: /Play playback/ })).toBeDisabled();
    expect(screen.getByRole('slider', { name: /Time position/ })).toBeDisabled();
  });

  it('sets correct aria attributes on slider', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={mockTimestamps}
        currentIndex={2}
        onChange={onChange}
        isPlaying={false}
        onPlayPause={onPlayPause}
      />
    );

    const slider = screen.getByRole('slider', { name: /Time position/ });
    expect(slider).toHaveAttribute('aria-valuemin', '0');
    expect(slider).toHaveAttribute('aria-valuemax', '4');
    expect(slider).toHaveAttribute('aria-valuenow', '2');
  });

  it('shows placeholder timestamp when currentIndex is out of bounds', () => {
    const onChange = vi.fn();
    const onPlayPause = vi.fn();

    render(
      <TimeScrubber
        timestamps={mockTimestamps}
        currentIndex={10}
        onChange={onChange}
        isPlaying={false}
        onPlayPause={onPlayPause}
      />
    );

    expect(screen.getByText('--:--:--')).toBeInTheDocument();
  });
});
