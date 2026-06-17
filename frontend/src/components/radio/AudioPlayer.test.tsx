import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AudioPlayer } from './AudioPlayer';

describe('AudioPlayer', () => {
  const mockUrl = 'https://example.com/radio/recording.mp3';

  beforeEach(() => {
    // Mock HTMLAudioElement play/pause
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined);
  });

  it('renders play button initially', () => {
    render(<AudioPlayer recordingUrl={mockUrl} />);
    const btn = screen.getByRole('button', { name: /play radio playback/i });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveTextContent('▶');
  });

  it('renders audio element with correct src', () => {
    render(<AudioPlayer recordingUrl={mockUrl} />);
    const audio = screen.getByTestId('audio-element') as HTMLAudioElement;
    expect(audio).toBeInTheDocument();
    expect(audio.src).toBe(mockUrl);
  });

  it('toggles to pause when play is clicked', async () => {
    render(<AudioPlayer recordingUrl={mockUrl} />);
    const btn = screen.getByRole('button', { name: /play radio playback/i });
    fireEvent.click(btn);
    // After clicking play, button text changes
    expect(btn).toHaveTextContent('⏸');
  });

  it('toggles back to play when pause is clicked', () => {
    render(<AudioPlayer recordingUrl={mockUrl} />);
    const btn = screen.getByRole('button', { name: /play radio playback/i });
    // Play
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('⏸');
    // Pause
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('▶');
  });

  it('resets to play state when audio ends', () => {
    render(<AudioPlayer recordingUrl={mockUrl} />);
    const btn = screen.getByRole('button', { name: /play radio playback/i });
    fireEvent.click(btn);
    expect(btn).toHaveTextContent('⏸');

    const audio = screen.getByTestId('audio-element');
    fireEvent.ended(audio);
    expect(btn).toHaveTextContent('▶');
  });

  it('shows error message when audio fails to load', () => {
    render(<AudioPlayer recordingUrl={mockUrl} />);
    const audio = screen.getByTestId('audio-element');
    fireEvent.error(audio);
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to play audio');
  });

  it('disables button on error', () => {
    render(<AudioPlayer recordingUrl={mockUrl} />);
    const audio = screen.getByTestId('audio-element');
    fireEvent.error(audio);
    const btn = screen.getByRole('button');
    expect(btn).toBeDisabled();
  });

  it('uses custom label when provided', () => {
    render(<AudioPlayer recordingUrl={mockUrl} label="Play Verstappen radio" />);
    const container = screen.getByLabelText('Play Verstappen radio');
    expect(container).toBeInTheDocument();
  });
});
