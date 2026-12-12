/**
 * Format a duration in milliseconds to a human-readable string.
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Parse a timestamp string (MM:SS, HH:MM:SS, or raw seconds) to milliseconds.
 * Returns null when the input is invalid.
 */
export function parseTimestamp(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    if (parts.length < 2 || parts.length > 3) return null;
    const nums = parts.map((p) => Number(p));
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;

    if (nums.length === 2) {
      const [m, s] = nums as [number, number];
      if (s >= 60) return null;
      return (m * 60 + s) * 1000;
    }
    const [h, m, s] = nums as [number, number, number];
    if (m >= 60 || s >= 60) return null;
    return (h * 3600 + m * 60 + s) * 1000;
  }

  const seconds = Number(trimmed);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return Math.floor(seconds * 1000);
}

/**
 * Render a unicode progress bar.
 */
export function renderProgressBar(percentage: number, length = 14): string {
  const clamped = Math.max(0, Math.min(100, percentage));
  const filled = Math.round((clamped / 100) * length);
  const empty = Math.max(0, length - filled);
  return '▬'.repeat(filled) + '🔘' + '▬'.repeat(empty);
}

/**
 * Truncate a string to a max length with an ellipsis.
 */
export function truncate(input: string, max: number): string {
  if (input.length <= max) return input;
  return input.slice(0, Math.max(0, max - 1)) + '…';
}
