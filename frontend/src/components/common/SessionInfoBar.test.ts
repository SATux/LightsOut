import { describe, it, expect } from 'vitest';
import { formatElapsedTime } from './SessionInfoBar';

describe('formatElapsedTime', () => {
  it('returns --:-- for null', () => {
    expect(formatElapsedTime(null)).toBe('--:--');
  });

  it('returns --:-- for negative values', () => {
    expect(formatElapsedTime(-5)).toBe('--:--');
  });

  it('formats seconds only', () => {
    expect(formatElapsedTime(45)).toBe('0:45');
  });

  it('formats minutes and seconds', () => {
    expect(formatElapsedTime(125)).toBe('2:05');
  });

  it('formats hours, minutes, and seconds', () => {
    expect(formatElapsedTime(3661)).toBe('1:01:01');
  });

  it('formats zero correctly', () => {
    expect(formatElapsedTime(0)).toBe('0:00');
  });

  it('formats exactly one hour', () => {
    expect(formatElapsedTime(3600)).toBe('1:00:00');
  });
});
