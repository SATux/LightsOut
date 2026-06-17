import { useState, useRef, useCallback } from 'react';

export interface AudioPlayerProps {
  /** URL of the audio recording to play */
  recordingUrl: string;
  /** Optional label for accessibility */
  label?: string;
}

/**
 * Audio playback component using HTML5 <audio> element.
 * Provides play/pause control for team radio recordings.
 */
export function AudioPlayer({ recordingUrl, label }: AudioPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const togglePlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      setError(false);
      audio.play().catch(() => {
        setError(true);
        setIsPlaying(false);
      });
      setIsPlaying(true);
    }
  }, [isPlaying]);

  const handleEnded = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const handleError = useCallback(() => {
    setError(true);
    setIsPlaying(false);
  }, []);

  return (
    <div className="audio-player" aria-label={label ?? 'Audio player'}>
      <audio
        ref={audioRef}
        src={recordingUrl}
        onEnded={handleEnded}
        onError={handleError}
        preload="none"
        data-testid="audio-element"
      />
      <button
        className={`audio-player-btn ${isPlaying ? 'playing' : 'paused'}`}
        onClick={togglePlayback}
        aria-label={isPlaying ? 'Pause radio playback' : 'Play radio playback'}
        disabled={error}
      >
        {isPlaying ? '⏸' : '▶'}
      </button>
      {error && (
        <span className="audio-error" role="alert" aria-label="Audio playback error">
          Unable to play audio
        </span>
      )}
    </div>
  );
}
