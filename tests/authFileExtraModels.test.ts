import { describe, expect, test } from 'bun:test';
import {
  buildExtraModelLikeOptions,
  readExtraModels,
  serializeExtraModels,
  supportsExtraModels,
} from '@/features/authFiles/extraModels';
import {
  buildAuthFileFieldsPatch,
  type PrefixProxyEditorState,
} from '@/features/authFiles/hooks/useAuthFilesPrefixProxyEditor';

const editorFor = (
  json: Record<string, unknown>,
  overrides: Partial<PrefixProxyEditorState>
): PrefixProxyEditorState => ({
  fileName: 'claude-a.json',
  fileInfoText: '',
  loading: false,
  saving: false,
  error: null,
  originalText: JSON.stringify(json),
  rawText: JSON.stringify(json),
  invalidContentPreview: '',
  json,
  providerKey: 'claude',
  prefix: '',
  proxyUrl: '',
  priority: '',
  weight: '',
  weightError: null,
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
  extraModels: readExtraModels(json),
  extraModelsTouched: false,
  headersText: '',
  headersTouched: false,
  headersError: null,
  ...overrides,
});

describe('account extra models', () => {
  test('reads strings and objects, trimming and de-duplicating', () => {
    expect(
      readExtraModels({
        extra_models: [
          ' claude-mythos-5-2 ',
          { name: 'CLAUDE-MYTHOS-5-2', like: 'claude-fable-5-2' },
          { name: 'claude-x', like: 'CLAUDE-X', display_name: ' X ' },
          { like: 'no-name' },
          7,
        ],
      })
    ).toEqual([
      { name: 'claude-mythos-5-2', like: '' },
      { name: 'claude-x', like: '', displayName: 'X' },
    ]);
    expect(readExtraModels({})).toEqual([]);
  });

  test('serializes plain names as strings and keeps display names', () => {
    expect(
      serializeExtraModels([
        { name: 'claude-mythos-5-2', like: 'claude-fable-5-2' },
        { name: 'claude-plain', like: '' },
        { name: 'claude-x', like: '', displayName: 'X' },
        { name: ' ', like: 'claude-fable-5-2' },
      ])
    ).toEqual([
      { name: 'claude-mythos-5-2', like: 'claude-fable-5-2' },
      'claude-plain',
      { name: 'claude-x', display_name: 'X' },
    ]);
  });

  test('is offered on Claude accounts only', () => {
    expect(supportsExtraModels('claude')).toBe(true);
    expect(supportsExtraModels('codex')).toBe(false);
  });

  test('patches extra_models only when the list changed', () => {
    const json = { type: 'claude', extra_models: ['claude-old'] };
    const resolve = (key: string) => key;
    expect(buildAuthFileFieldsPatch(editorFor(json, {}), resolve)).toEqual({});
    expect(
      buildAuthFileFieldsPatch(
        editorFor(json, {
          extraModels: [{ name: ' claude-old ', like: '' }],
          extraModelsTouched: true,
        }),
        resolve
      )
    ).toEqual({});
    expect(
      buildAuthFileFieldsPatch(
        editorFor(json, {
          extraModels: [{ name: 'claude-mythos-5-2', like: 'claude-fable-5-2' }],
          extraModelsTouched: true,
        }),
        resolve
      )
    ).toEqual({ extra_models: [{ name: 'claude-mythos-5-2', like: 'claude-fable-5-2' }] });
    expect(
      buildAuthFileFieldsPatch(
        editorFor(json, { extraModels: [], extraModelsTouched: true }),
        resolve
      )
    ).toEqual({ extra_models: [] });
    // Other providers never send the field.
    expect(
      buildAuthFileFieldsPatch(
        editorFor(json, {
          providerKey: 'codex',
          extraModels: [{ name: 'gpt-x', like: '' }],
          extraModelsTouched: true,
        }),
        resolve
      )
    ).toEqual({});
  });

  test('offers the account models as templates, not the extra models themselves', () => {
    const options = buildExtraModelLikeOptions(
      [
        { id: 'claude-fable-5-2', display_name: 'Claude Fable 5.2' },
        { id: 'claude-mythos-5-2' },
        { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5' },
      ],
      [
        { name: 'claude-mythos-5-2', like: '' },
        { name: 'claude-y', like: 'claude-removed' },
      ],
      'Not set'
    );
    expect(options).toEqual([
      { value: '', label: 'Not set' },
      { value: 'claude-fable-5-2', label: 'Claude Fable 5.2 (claude-fable-5-2)' },
      { value: 'claude-opus-5-5', label: 'Claude Opus 5.5 (claude-opus-5-5)' },
      { value: 'claude-removed', label: 'claude-removed' },
    ]);
  });
});
