import './TrackMap.css';

export interface TimeScrubberProps {
  /** Array of ISO timestamp strings for the historical data points */
  timestamps: string[];
  /** Current index in the timestamps array */
  currentIndex: number;
  /** Callback when user changes the scrubber position */
  onChange: (index: number) => void;
  /** Whether playback is currently running */
  isPlaying: boolean;
  /** Callback to toggle play/pause state */
  onPlayPause: () => void;
}

/**
 * Formats an ISO timestamp for display in the scrubber.
 * Shows time as HH:MM:SS.
 */
export function formatTimestamp(isoString: string): string {
  if (!isoString) return '--:--:--';
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '--:--:--';
    const hours = date.getUTCHours().toString().padStart(2, '0');
    const minutes = date.getUTCMinutes().toString().padStart(2, '0');
    const seconds = date.getUTCSeconds().toString().padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  } catch {
    return '--:--:--';
  }
}

/**
 * TimeScrubber component for historical data playback.
 * Provides a range slider to scrub through timestamps and a play/pause button
 * for automatic playback of historical session location data.
 */
export function TimeScrubber({
  timestamps,
  currentIndex,
  onChange,
  isPlaying,
  onPlayPause,
}: TimeScrubberProps) {
  const maxIndex = Math.max(0, timestamps.length - 1);
  const currentTimestamp = timestamps[currentIndex] ?? '';

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(Number(e.target.value));
  };

  const isDisabled = timestamps.length === 0;

  return (
    <div className="time-scrubber" aria-label="Time scrubber for historical playback">
      <button
        className="time-scrubber__play-btn"
        onClick={onPlayPause}
        disabled={isDisabled}
        aria-label={isPlaying ? 'Pause playback' : 'Play playback'}
        type="button"
      >
        {isPlaying ? '⏸' : '▶'}
      </button>
      <input
        type="range"
        className="time-scrubber__slider"
        min={0}
        max={maxIndex}
        value={currentIndex}
        onChange={handleSliderChange}
        disabled={isDisabled}
        aria-label="Time position"
        aria-valuemin={0}
        aria-valuemax={maxIndex}
        aria-valuenow={currentIndex}
      />
      <span className="time-scrubber__timestamp" aria-live="polite">
        {formatTimestamp(currentTimestamp)}
      </span>
    </div>
  );
}
