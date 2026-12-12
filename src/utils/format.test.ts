import { describe, it, expect } from 'vitest';
import { formatDuration, parseTimestamp, renderProgressBar, truncate } from './format.js';

describe('formatDuration', () => {
  it('formats zero and negative values', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(-5)).toBe('0:00');
    expect(formatDuration(Number.NaN)).toBe('0:00');
  });

  it('formats minutes and seconds', () => {
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(180_000)).toBe('3:00');
  });

  it('formats hours', () => {
    expect(formatDuration(3_665_000)).toBe('1:01:05');
  });
});

describe('parseTimestamp', () => {
  it('parses raw seconds', () => {
    expect(parseTimestamp('90')).toBe(90_000);
  });

  it('parses MM:SS', () => {
    expect(parseTimestamp('1:30')).toBe(90_000);
    expect(parseTimestamp('0:05')).toBe(5_000);
  });

  it('parses HH:MM:SS', () => {
    expect(parseTimestamp('1:02:03')).toBe(3_723_000);
  });

  it('rejects invalid input', () => {
    expect(parseTimestamp('abc')).toBeNull();
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp('1:75')).toBeNull();
    expect(parseTimestamp('1:2:3:4')).toBeNull();
    expect(parseTimestamp('-5')).toBeNull();
  });
});

describe('renderProgressBar', () => {
  it('renders a bar of fixed length', () => {
    const bar = renderProgressBar(50, 10);
    expect(bar).toContain('🔘');
    expect(bar.length).toBeGreaterThanOrEqual(10);
  });

  it('clamps out-of-range percentages', () => {
    expect(() => renderProgressBar(-20)).not.toThrow();
    expect(() => renderProgressBar(150)).not.toThrow();
  });
});

describe('truncate', () => {
  it('leaves short strings untouched', () => {
    expect(truncate('hello', 10)).toBe('hello');
  });

  it('truncates long strings with an ellipsis', () => {
    const result = truncate('abcdefghij', 5);
    expect(result).toBe('abcd…');
    expect(result.length).toBe(5);
  });
});
