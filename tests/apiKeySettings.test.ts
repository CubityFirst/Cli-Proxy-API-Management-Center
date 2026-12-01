import { describe, expect, test } from 'bun:test';
import { parseDocument } from 'yaml';
import {
  buildApiKeyCredentialChoices,
  normalizeApiKeySettings,
  parseApiKeySettings,
  removeApiKeySetting,
  serializeApiKeySettings,
  upsertApiKeySetting,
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
`;

describe('per-key settings model', () => {
  test('parses, normalizes and merges repeated keys', () => {
    expect(
      parseApiKeySettings([
        {
          key: ' friend-key ',
          name: ' Friend ',
          'excluded-credentials': ['a.json', ' a.json ', 3],
        },
        { key: 'friend-key', 'excluded-credentials': ['b.json'] },
        { key: 'empty-key', name: ' ' },
        { name: 'no key' },
        'not an object',
      ])
    ).toEqual([{ key: 'friend-key', name: 'Friend', excludedCredentials: ['a.json', 'b.json'] }]);
  });

  test('serializes only keys that still exist, omitting empty fields', () => {
    const settings = [
      { key: 'friend-key', name: '', excludedCredentials: ['a.json'] },
      { key: 'gone-key', name: 'Gone', excludedCredentials: [] },
      { key: 'existing-key', name: 'Me', excludedCredentials: [] },
    ];
    expect(serializeApiKeySettings(settings, ['existing-key', 'friend-key'])).toEqual([
      { key: 'friend-key', 'excluded-credentials': ['a.json'] },
      { key: 'existing-key', name: 'Me' },
    ]);
  });

  test('moves settings with an edited key and drops them with a deleted one', () => {
    const settings = [
      { key: 'old-key', name: 'Friend', excludedCredentials: ['a.json'] },
      { key: 'other-key', name: 'Other', excludedCredentials: [] },
    ];
    const renamed = upsertApiKeySetting(
      settings,
      { key: 'new-key', name: 'Friend', excludedCredentials: ['a.json'] },
      'old-key'
    );
    expect(renamed.map((setting) => setting.key).sort()).toEqual(['new-key', 'other-key']);
    expect(removeApiKeySetting(renamed, 'new-key')).toEqual([
      { key: 'other-key', name: 'Other', excludedCredentials: [] },
    ]);
    // Clearing name and exclusions removes the entry entirely.
    expect(
      normalizeApiKeySettings(
        upsertApiKeySetting(renamed, { key: 'new-key', name: ' ', excludedCredentials: [] })
      ).map((setting) => setting.key)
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
});

describe('per-key settings in the config editor', () => {
  test('loads settings without marking anything dirty', () => {
    const config = runVisualConfig(source);
    expect(config.visualValues.apiKeySettings).toEqual([
      { key: 'friend-key', name: 'Friend', excludedCredentials: ['claude-main.json'] },
    ]);
    expect([...config.visualDirtyFields]).toEqual([]);
  });

  test('writes edited settings and leaves the keys and their comments alone', () => {
    const config = runVisualConfig(source, [
      {
        apiKeySettings: [
          {
            key: 'friend-key',
            name: 'Friend',
            excludedCredentials: ['claude-main.json', 'x.json'],
          },
          { key: 'existing-key', name: 'Me', excludedCredentials: [] },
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
      { key: 'existing-key', name: 'Me' },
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
