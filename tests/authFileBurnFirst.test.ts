import { describe, expect, test } from 'bun:test';
import {
  fromDateTimeLocalValue,
  isBurnFirstActive,
  parseBurnFirstUntil,
  toDateTimeLocalValue,
} from '../src/features/authFiles/burnFirst';
import {
  buildAuthFileFieldsPatch,
  type PrefixProxyEditorState,
} from '../src/features/authFiles/hooks/useAuthFilesPrefixProxyEditor';

const makeEditor = (
  json: Record<string, unknown>,
  burnFirstUntil: string,
  touched = true
): PrefixProxyEditorState => ({
  fileName: 'claude.json',
  fileInfoText: '',
  loading: false,
  saving: false,
  error: null,
  originalText: JSON.stringify(json),
  rawText: JSON.stringify(json),
  invalidContentPreview: '',
  json,
  providerKey: 'claude',
  prefix: typeof json.prefix === 'string' ? json.prefix : '',
  proxyUrl: '',
  priority: '',
  weight: '',
  weightError: null,
  burnFirstUntil,
  burnFirstUntilTouched: touched,
  disableCooling: false,
  disableCoolingTouched: false,
  websockets: false,
  websocketsTouched: false,
  useSiwc: false,
  useSiwcTouched: false,
  usingApi: false,
  usingApiTouched: false,
  note: '',
  noteTouched: false,
  excludedModelsText: '',
  excludedModelsTouched: false,
  extraModels: [],
  extraModelsTouched: false,
  headersText: '',
  headersTouched: false,
  headersError: null,
});

const resolveError = (key: string) => key;

describe('burn_first_until helpers', () => {
  test('parses RFC 3339 text and Unix seconds', () => {
    const expected = Date.UTC(2026, 11, 10);
    expect(parseBurnFirstUntil('2026-12-10T00:00:00Z')?.getTime()).toBe(expected);
    expect(parseBurnFirstUntil('2026-12-09T19:00:00-05:00')?.getTime()).toBe(expected);
    expect(parseBurnFirstUntil(1796860800)?.getTime()).toBe(expected);
    expect(parseBurnFirstUntil('1796860800')?.getTime()).toBe(expected);
    expect(parseBurnFirstUntil('')).toBeNull();
    expect(parseBurnFirstUntil('soon')).toBeNull();
    expect(parseBurnFirstUntil(true)).toBeNull();
  });

  test('is active only before the deadline', () => {
    const now = Date.UTC(2026, 11, 7);
    expect(isBurnFirstActive('2026-12-10T00:00:00Z', now)).toBe(true);
    expect(isBurnFirstActive('2026-12-01T00:00:00Z', now)).toBe(false);
    expect(isBurnFirstActive(undefined, now)).toBe(false);
  });

  test('round-trips through the datetime-local input value', () => {
    const local = toDateTimeLocalValue('2026-12-10T00:00:00Z');
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromDateTimeLocalValue(local)).toBe('2026-12-10T00:00:00Z');
    expect(fromDateTimeLocalValue('')).toBeNull();
  });
});

describe('burn_first_until field patch', () => {
  test('sets a new deadline as an RFC 3339 UTC timestamp', () => {
    const local = toDateTimeLocalValue('2026-12-10T05:00:00Z');
    expect(buildAuthFileFieldsPatch(makeEditor({}, local), resolveError)).toEqual({
      burn_first_until: '2026-12-10T05:00:00Z',
    });
  });

  test('clears an existing deadline and ignores unchanged or untouched values', () => {
    const json = { burn_first_until: '2026-12-10T05:00:00Z' };
    expect(buildAuthFileFieldsPatch(makeEditor(json, ''), resolveError)).toEqual({
      burn_first_until: null,
    });
    const unchanged = toDateTimeLocalValue(json.burn_first_until);
    expect(buildAuthFileFieldsPatch(makeEditor(json, unchanged), resolveError)).toEqual({});
    expect(buildAuthFileFieldsPatch(makeEditor(json, '', false), resolveError)).toEqual({});
    expect(buildAuthFileFieldsPatch(makeEditor({}, ''), resolveError)).toEqual({});
  });
});
