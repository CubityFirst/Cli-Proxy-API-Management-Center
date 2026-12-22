import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TFunction } from 'i18next';
import i18n from '../src/i18n';
import {
  burnFirstModelOptions,
  fromDateTimeLocalValue,
  isBurnFirstActive,
  parseBurnFirstUntil,
  sameBurnFirstModels,
  toBurnFirstTimestamp,
  toDateTimeLocalValue,
  weeklyResetAtMs,
} from '../src/features/authFiles/burnFirst';
import { shiftIntoBounds } from '../src/features/authFiles/burnFirstPopover';
import { setAuthFileBurnFirst } from '../src/features/authFiles/burnFirstActions';
import { AuthFileBurnFirstControl } from '../src/features/authFiles/components/AuthFileBurnFirstControl';
import type { AuthFileItem } from '../src/types';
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

describe('burn_first_models helpers', () => {
  test('clearing the deadline in the editor also clears the model list', () => {
    const json = {
      burn_first_until: '2026-12-10T05:00:00Z',
      burn_first_models: ['claude-fable-5-2'],
    };
    expect(buildAuthFileFieldsPatch(makeEditor(json, ''), resolveError)).toEqual({
      burn_first_until: null,
      burn_first_models: null,
    });
  });

  test('keeps selected models the catalog no longer lists', () => {
    expect(burnFirstModelOptions(['b', 'a', ''], ['A', 'gone'])).toEqual(['a', 'b', 'gone']);
  });

  test('compares selections without order or case', () => {
    expect(sameBurnFirstModels(['a', 'B'], ['b', 'A'])).toBe(true);
    expect(sameBurnFirstModels(['a'], undefined)).toBe(false);
    expect(sameBurnFirstModels(undefined, [])).toBe(true);
  });
});

describe('burn-first popover placement', () => {
  const bounds = { left: 257, top: 80, right: 1311, bottom: 820 };

  test('stays put when it already fits', () => {
    const box = { left: 500, top: 100, right: 772, bottom: 500 };
    expect(shiftIntoBounds(box, bounds)).toEqual({ x: 0, y: 0 });
  });

  test('moves right and down when clipped at the top left', () => {
    const box = { left: 160, top: -100, right: 432, bottom: 300 };
    expect(shiftIntoBounds(box, bounds)).toEqual({ x: 105, y: 188 });
  });

  test('keeps the top visible when it is taller than the page', () => {
    const box = { left: 500, top: -400, right: 772, bottom: 600 };
    expect(shiftIntoBounds(box, bounds).y).toBe(488);
  });
});

describe('burn_first_until weekly reset preset', () => {
  const now = Date.UTC(2026, 11, 7);
  const reset = Date.UTC(2026, 11, 10, 14);
  const quota = (id: string, resetAtMs: unknown, status = 'success') => ({
    status,
    windows: [
      { id: 'five-hour', resetAtMs: now + 3_600_000 },
      { id, resetAtMs },
    ],
  });

  test('reads the weekly window for Claude and Codex', () => {
    expect(weeklyResetAtMs('claude', quota('seven-day', reset), now)).toBe(reset);
    expect(weeklyResetAtMs('codex', quota('weekly', reset), now)).toBe(reset);
  });

  test('offers nothing without a future weekly reset', () => {
    expect(weeklyResetAtMs('claude', quota('weekly', reset), now)).toBeNull();
    expect(weeklyResetAtMs('claude', quota('seven-day', now - 1), now)).toBeNull();
    expect(weeklyResetAtMs('claude', quota('seven-day', reset, 'loading'), now)).toBeNull();
    expect(weeklyResetAtMs('gemini', quota('seven-day', reset), now)).toBeNull();
    expect(weeklyResetAtMs('claude', undefined, now)).toBeNull();
  });

  test('stores whole-second UTC timestamps', () => {
    expect(toBurnFirstTimestamp(reset + 456)).toBe('2026-12-10T14:00:00Z');
  });
});

describe('setAuthFileBurnFirst', () => {
  function harness(initial: AuthFileItem[]) {
    let files = initial.map((file) => ({ ...file }));
    let revision = 1;
    let updating: Record<string, boolean> = {};
    const notifications: string[] = [];
    const mutated: string[] = [];
    const calls: { name: string; fields: unknown }[] = [];
    let settle: { resolve: () => void; reject: (error: Error) => void } | null = null;
    const pending = new Set<string>();
    const deps = {
      patchFields: (name: string, fields: unknown) => {
        calls.push({ name, fields });
        return new Promise<void>((resolve, reject) => {
          settle = { resolve, reject };
        });
      },
      getConnectionRevision: () => revision,
      setFiles: (update: AuthFileItem[] | ((prev: AuthFileItem[]) => AuthFileItem[])) => {
        files = typeof update === 'function' ? update(files) : update;
      },
      setBurnFirstUpdating: (
        update:
          Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>)
      ) => {
        updating = typeof update === 'function' ? update(updating) : update;
      },
      invalidateInFlightLoads: () => {},
      notifyFilesMutated: (name: string) => mutated.push(name),
      showNotification: (_message: string, type: string) => notifications.push(type),
      t: ((key: string) => key) as TFunction,
    };
    return {
      run: (item: AuthFileItem, until: string | null, models?: string[]) =>
        setAuthFileBurnFirst(deps, pending, item, until, models),
      resolve: () => settle?.resolve(),
      reject: () => settle?.reject(new Error('nope')),
      switchConnection: () => {
        revision += 1;
      },
      calls,
      notifications,
      mutated,
      get files() {
        return files;
      },
      get updating() {
        return updating;
      },
    };
  }

  const until = '2026-12-10T14:00:00Z';

  test('shows the deadline at once and keeps it when the backend accepts it', async () => {
    const h = harness([{ name: 'a.json' }, { name: 'b.json' }]);
    const done = h.run(h.files[0], until);
    expect(h.files[0].burnFirstUntil).toBe(until);
    expect(h.files[1].burnFirstUntil).toBeUndefined();
    expect(h.updating).toEqual({ 'a.json': true });
    // A second click while the first write is pending sends nothing.
    await h.run(h.files[0], null);
    expect(h.calls).toEqual([{ name: 'a.json', fields: { burn_first_until: until } }]);
    h.resolve();
    await done;
    expect(h.files[0].burnFirstUntil).toBe(until);
    expect(h.updating).toEqual({});
    expect(h.mutated).toEqual(['a.json']);
    expect(h.notifications).toEqual(['success']);
  });

  test('clears with null and restores the old deadline on failure', async () => {
    const h = harness([{ name: 'a.json', burnFirstUntil: until }]);
    const done = h.run(h.files[0], null);
    expect(h.calls[0].fields).toEqual({ burn_first_until: null });
    expect(h.files[0].burnFirstUntil).toBeUndefined();
    h.reject();
    await done;
    expect(h.files[0].burnFirstUntil).toBe(until);
    expect(h.notifications).toEqual(['error']);
    expect(h.mutated).toEqual([]);
  });

  test('limits burn-first to the chosen models and clears them with the deadline', async () => {
    const h = harness([{ name: 'a.json' }]);
    const models = ['claude-fable-5-2'];
    let done = h.run(h.files[0], until, models);
    expect(h.calls[0].fields).toEqual({ burn_first_until: until, burn_first_models: models });
    expect(h.files[0].burnFirstModels).toEqual(models);
    h.resolve();
    await done;
    done = h.run(h.files[0], null);
    expect(h.calls[1].fields).toEqual({ burn_first_until: null, burn_first_models: null });
    expect(h.files[0].burnFirstModels).toBeUndefined();
    h.reject();
    await done;
    expect(h.files[0].burnFirstModels).toEqual(models);
  });

  test('widening back to every model removes the stored list', async () => {
    const h = harness([{ name: 'a.json', burnFirstUntil: until, burnFirstModels: ['m'] }]);
    const done = h.run(h.files[0], until, []);
    expect(h.calls[0].fields).toEqual({ burn_first_until: until, burn_first_models: null });
    h.resolve();
    await done;
    expect(h.files[0].burnFirstModels).toBeUndefined();
  });

  test('leaves a newer connection alone when an old write settles', async () => {
    const h = harness([{ name: 'a.json', burnFirstUntil: until }]);
    const done = h.run(h.files[0], null);
    h.switchConnection();
    h.reject();
    await done;
    expect(h.files[0].burnFirstUntil).toBeUndefined();
    expect(h.notifications).toEqual([]);
  });
});

describe('AuthFileBurnFirstControl', () => {
  const render = (file: AuthFileItem) =>
    renderToStaticMarkup(
      createElement(AuthFileBurnFirstControl, {
        file,
        providerKey: 'claude',
        disabled: false,
        updating: false,
        onChange: () => {},
      })
    );

  test('labels the trigger with the active deadline', () => {
    const idleLabel = i18n.t('auth_files.burn_first_button');
    const active = render({ name: 'a.json', burnFirstUntil: '2999-01-01T00:00:00Z' });
    expect(active).toContain('aria-expanded="false"');
    expect(active).not.toContain(`aria-label="${idleLabel}"`);
    expect(active).toContain(
      i18n.t('auth_files.burn_first_button_active', { time: '' }).trim().split(' ')[0]
    );
    const idle = render({ name: 'a.json', burnFirstUntil: '2001-01-01T00:00:00Z' });
    expect(idle).toContain(`aria-label="${idleLabel}"`);
  });
});
