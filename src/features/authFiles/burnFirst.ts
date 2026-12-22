/**
 * Helpers for the credential `burn_first_until` field. While the timestamp lies in the future,
 * CPA routes to the credential ahead of every priority tier and routing strategy. An optional
 * `burn_first_models` list limits that to the named models.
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

/** Whether two model selections name the same models, ignoring order and case. */
export const sameBurnFirstModels = (left: string[] = [], right: string[] = []): boolean => {
  const key = (models: string[]) =>
    [...new Set(models.map((model) => model.toLowerCase()))].sort().join('\n');
  return key(left) === key(right);
};

/** Model choices: the credential's catalog plus selected models the catalog no longer lists. */
export const burnFirstModelOptions = (catalog: string[], selected: string[]): string[] => {
  const byKey = new Map<string, string>();
  [...catalog, ...selected].forEach((model) => {
    const id = model.trim();
    if (id && !byKey.has(id.toLowerCase())) byKey.set(id.toLowerCase(), id);
  });
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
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

/** Formats an instant as the RFC 3339 UTC timestamp the backend stores. */
export const toBurnFirstTimestamp = (ms: number): string =>
  new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Converts a datetime-local value (browser time zone) to an RFC 3339 UTC timestamp. */
export const fromDateTimeLocalValue = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return toBurnFirstTimestamp(date.getTime());
};

/** Quota window that carries each provider's weekly reset (matches the quota pool). */
const WEEKLY_WINDOW_ID: Record<string, string> = { claude: 'seven-day', codex: 'weekly' };

/**
 * Next weekly quota reset known for a credential, or null. Burning a credential until its
 * weekly reset spends quota that would otherwise reset unused.
 */
export const weeklyResetAtMs = (
  providerKey: string,
  quota: unknown,
  now = Date.now()
): number | null => {
  const windowId = WEEKLY_WINDOW_ID[providerKey];
  if (!windowId || !quota || typeof quota !== 'object') return null;
  const { status, windows } = quota as { status?: unknown; windows?: unknown };
  if (status !== 'success' || !Array.isArray(windows)) return null;
  const weekly = windows.find(
    (window): window is { resetAtMs?: unknown } =>
      Boolean(window) && typeof window === 'object' && (window as { id?: unknown }).id === windowId
  );
  const resetAtMs = weekly?.resetAtMs;
  return typeof resetAtMs === 'number' && Number.isFinite(resetAtMs) && resetAtMs > now
    ? resetAtMs
    : null;
};
