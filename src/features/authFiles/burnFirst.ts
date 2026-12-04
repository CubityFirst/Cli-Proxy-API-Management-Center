/**
 * Helpers for the credential `burn_first_until` field. While the timestamp lies in the future,
 * CPA routes to the credential ahead of every priority tier and routing strategy.
 */

/** Parses a stored burn_first_until value (RFC 3339 text or Unix seconds). */
export const parseBurnFirstUntil = (value: unknown): Date | null => {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? new Date(value * 1000) : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return parseBurnFirstUntil(Number(trimmed));
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const isBurnFirstActive = (value: unknown, now = Date.now()): boolean => {
  const until = parseBurnFirstUntil(value);
  return until !== null && until.getTime() > now;
};

const pad = (value: number) => String(value).padStart(2, '0');

/** Formats a stored value for an `<input type="datetime-local">` in the browser's time zone. */
export const toDateTimeLocalValue = (value: unknown): string => {
  const date = parseBurnFirstUntil(value);
  if (!date) return '';
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
};

/** Converts a datetime-local value (browser time zone) to an RFC 3339 UTC timestamp. */
export const fromDateTimeLocalValue = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
};
