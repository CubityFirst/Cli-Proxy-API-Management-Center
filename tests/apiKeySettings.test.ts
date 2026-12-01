import { describe, expect, test } from 'bun:test';
import { parseDocument } from 'yaml';
import {
  buildApiKeyCredentialChoices,
  mergeModelCandidates,
  normalizeApiKeySettings,
  parseApiKeySettings,
  removeApiKeySetting,
  serializeApiKeySettings,
  upsertApiKeySetting,
  type ApiKeySetting,
} from '@/features/config/apiKeySettings';
import type { AuthFileItem } from '@/types';
import { runVisualConfig } from './helpers/visualConfig';

const source = `config-version: 8
access:
  api-keys:
    - "existing-key" # mine
    - "friend-key"
  api-key-settings:
    - key: "friend-key"
      name: "Friend"
      excluded-credentials:
        - "claude-main.json"
      excluded-models:
        - "claude-mythos-*"
`;

const setting = (overrides: Partial<ApiKeySetting> & { key: string }): ApiKeySetting => ({
  name: '',
  excludedCredentials: [],
  excludedModels: [],
  ...overrides,
});

describe('per-key settings model', () => {
  test('parses, normalizes and merges repeated keys', () => {
    expect(
      parseApiKeySettings([
        {
          key: ' friend-key ',
          name: ' Friend ',
          'excluded-credentials': ['a.json', ' a.json ', 3],
          'excluded-models': ['claude-mythos-*', ' CLAUDE-MYTHOS-* '],
        },
        { key: 'friend-key', 'excluded-credentials': ['b.json'], 'excluded-models': ['x-model'] },
        { key: 'empty-key', name: ' ' },
        { name: 'no key' },
        'not an object',
      ])
    ).toEqual([
      setting({
        key: 'friend-key',
        name: 'Friend',
        excludedCredentials: ['a.json', 'b.json'],
        excludedModels: ['claude-mythos-*', 'x-model'],
      }),
    ]);
    // A key with only blocked models keeps its entry.
    expect(parseApiKeySettings([{ key: 'k', 'excluded-models': ['m'] }])).toEqual([
      setting({ key: 'k', excludedModels: ['m'] }),
    ]);
  });

  test('serializes only keys that still exist, omitting empty fields', () => {
    const settings = [
      setting({ key: 'friend-key', excludedCredentials: ['a.json'], excludedModels: ['m-*'] }),
      setting({ key: 'gone-key', name: 'Gone' }),
      setting({ key: 'existing-key', name: 'Me' }),
    ];
    expect(serializeApiKeySettings(settings, ['existing-key', 'friend-key'])).toEqual([
      { key: 'friend-key', 'excluded-credentials': ['a.json'], 'excluded-models': ['m-*'] },
      { key: 'existing-key', name: 'Me' },
    ]);
  });

  test('moves settings with an edited key and drops them with a deleted one', () => {
    const settings = [
      setting({ key: 'old-key', name: 'Friend', excludedModels: ['m'] }),
      setting({ key: 'other-key', name: 'Other' }),
    ];
    const renamed = upsertApiKeySetting(
      settings,
      setting({ key: 'new-key', name: 'Friend', excludedModels: ['m'] }),
      'old-key'
    );
    expect(renamed.map((item) => item.key).sort()).toEqual(['new-key', 'other-key']);
    expect(removeApiKeySetting(renamed, 'new-key')).toEqual([
      setting({ key: 'other-key', name: 'Other' }),
    ]);
    // Clearing every field removes the entry entirely.
    expect(
      normalizeApiKeySettings(
        upsertApiKeySetting(renamed, setting({ key: 'new-key', name: ' ' }))
      ).map((item) => item.key)
    ).toEqual(['other-key']);
  });

  test('lists credentials and keeps exclusions for credentials that are gone', () => {
    const files = [
      { name: 'claude-b.json', provider: 'claude', email: 'b@example.test' },
      { name: 'claude-a.json', type: 'claude' },
      { name: 'runtime.json', runtimeOnly: true },
    ] as AuthFileItem[];
    expect(buildApiKeyCredentialChoices(files, ['removed.json'])).toEqual([
      {
        name: 'claude-b.json',
        label: 'b@example.test',
        detail: 'claude · claude-b.json',
        missing: false,
      },
      { name: 'claude-a.json', label: 'claude-a.json', detail: 'claude', missing: false },
      { name: 'removed.json', label: 'removed.json', detail: '', missing: true },
    ]);
  });

  test('merges every account model list into one candidate per model', () => {
    expect(
      mergeModelCandidates([
        { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5' },
        { id: 'claude-mythos-5-2' },
        { id: 'CLAUDE-OPUS-5-5' },
        { id: ' ' },
      ])
    ).toEqual([
      { id: 'claude-mythos-5-2' },
      { id: 'claude-opus-5-5', displayName: 'Claude Opus 5.5' },
    ]);
  });
});

describe('per-key settings in the config editor', () => {
  test('loads settings without marking anything dirty', () => {
    const config = runVisualConfig(source);
    expect(config.visualValues.apiKeySettings).toEqual([
      setting({
        key: 'friend-key',
        name: 'Friend',
        excludedCredentials: ['claude-main.json'],
        excludedModels: ['claude-mythos-*'],
      }),
    ]);
    expect([...config.visualDirtyFields]).toEqual([]);
  });

  test('writes edited settings and leaves the keys and their comments alone', () => {
    const config = runVisualConfig(source, [
      {
        apiKeySettings: [
          setting({
            key: 'friend-key',
            name: 'Friend',
            excludedCredentials: ['claude-main.json', 'x.json'],
          }),
          setting({ key: 'existing-key', name: 'Me', excludedModels: ['claude-mythos-5-2'] }),
        ],
      },
    ]);
    expect([...config.visualDirtyFields]).toEqual(['apiKeySettings']);
    const output = config.applyVisualChangesToYaml(source);
    expect(output).toContain('# mine');
    const access = parseDocument(output).toJS().access;
    expect(access['api-keys']).toEqual(['existing-key', 'friend-key']);
    expect(access['api-key-settings']).toEqual([
      { key: 'friend-key', name: 'Friend', 'excluded-credentials': ['claude-main.json', 'x.json'] },
      { key: 'existing-key', name: 'Me', 'excluded-models': ['claude-mythos-5-2'] },
    ]);
  });

  test('drops settings of a deleted key and removes the section when empty', () => {
    const config = runVisualConfig(source, [{ apiKeysText: 'existing-key' }]);
    const output = config.applyVisualChangesToYaml(source);
    const access = parseDocument(output).toJS().access;
    expect(access['api-keys']).toEqual(['existing-key']);
    expect(access['api-key-settings']).toBeUndefined();
  });

  test('does not add a settings section to configs without one', () => {
    const plain = 'config-version: 8\naccess:\n  api-keys:\n    - "existing-key"\n';
    const output = runVisualConfig(plain, [
      { apiKeysText: 'existing-key\nnew-key' },
    ]).applyVisualChangesToYaml(plain);
    expect(parseDocument(output).toJS().access).toEqual({
      'api-keys': ['existing-key', 'new-key'],
    });
  });
});
