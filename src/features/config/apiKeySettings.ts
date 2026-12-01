import type { AuthFileItem } from '@/types';

/**
 * Per-client-key settings at access.api-key-settings, matched to access.api-keys by key value.
 * Keys without an entry keep using every credential.
 */

export type ApiKeySetting = {
  key: string;
  /** Label for the key, e.g. who uses it. */
  name: string;
  /** Auth file names of credentials requests made with this key never use. */
  excludedCredentials: string[];
};

const readStringList = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : [];

/** Trims values, drops empty and repeated entries, and merges settings repeated for one key. */
export const normalizeApiKeySettings = (settings: ApiKeySetting[]): ApiKeySetting[] => {
  const byKey = new Map<string, ApiKeySetting>();
  settings.forEach((setting) => {
    const key = setting.key.trim();
    if (!key) return;
    const existing = byKey.get(key) ?? { key, name: '', excludedCredentials: [] };
    const name = setting.name.trim();
    if (name && !existing.name) existing.name = name;
    setting.excludedCredentials.forEach((credential) => {
      const trimmed = credential.trim();
      if (trimmed && !existing.excludedCredentials.includes(trimmed)) {
        existing.excludedCredentials.push(trimmed);
      }
    });
    byKey.set(key, existing);
  });
  return [...byKey.values()].filter(
    (setting) => setting.name || setting.excludedCredentials.length > 0
  );
};

export const parseApiKeySettings = (raw: unknown): ApiKeySetting[] => {
  if (!Array.isArray(raw)) return [];
  return normalizeApiKeySettings(
    raw.flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const record = item as Record<string, unknown>;
      if (typeof record.key !== 'string') return [];
      return [
        {
          key: record.key,
          name: typeof record.name === 'string' ? record.name : '',
          excludedCredentials: readStringList(record['excluded-credentials']),
        },
      ];
    })
  );
};

/** YAML shape for access.api-key-settings, keeping only settings for keys that still exist. */
export const serializeApiKeySettings = (
  settings: ApiKeySetting[],
  keys: string[]
): Array<Record<string, unknown>> => {
  const known = new Set(keys.map((key) => key.trim()).filter(Boolean));
  return normalizeApiKeySettings(settings)
    .filter((setting) => known.has(setting.key))
    .map((setting) => ({
      key: setting.key,
      ...(setting.name ? { name: setting.name } : {}),
      ...(setting.excludedCredentials.length > 0
        ? { 'excluded-credentials': setting.excludedCredentials }
        : {}),
    }));
};

export const apiKeySettingsEqual = (left: ApiKeySetting[], right: ApiKeySetting[]): boolean =>
  JSON.stringify(normalizeApiKeySettings(left)) === JSON.stringify(normalizeApiKeySettings(right));

export const findApiKeySetting = (
  settings: ApiKeySetting[],
  key: string
): ApiKeySetting | undefined => settings.find((setting) => setting.key === key.trim());

/**
 * Stores the settings for `key`, moving them from `previousKey` when the key itself was edited.
 * Settings of other keys are left alone.
 */
export const upsertApiKeySetting = (
  settings: ApiKeySetting[],
  next: ApiKeySetting,
  previousKey?: string
): ApiKeySetting[] => {
  const key = next.key.trim();
  const previous = previousKey?.trim();
  const others = settings.filter((setting) => setting.key !== key && setting.key !== previous);
  return normalizeApiKeySettings([...others, { ...next, key }]);
};

export const removeApiKeySetting = (settings: ApiKeySetting[], key: string): ApiKeySetting[] =>
  settings.filter((setting) => setting.key !== key.trim());

export type ApiKeyCredentialChoice = {
  /** Auth file name, as stored in excluded-credentials. */
  name: string;
  label: string;
  detail: string;
  /** Listed in the settings but no longer present on the server. */
  missing: boolean;
};

/**
 * Lists the server's credentials for the key dialog. Excluded names the server no longer has are
 * kept, so the exclusion stays visible and can be cleared instead of lingering unseen.
 */
export const buildApiKeyCredentialChoices = (
  files: AuthFileItem[],
  excluded: string[]
): ApiKeyCredentialChoice[] => {
  const choices = new Map<string, ApiKeyCredentialChoice>();
  files.forEach((file) => {
    const name = file.name?.trim();
    if (!name || file.runtimeOnly) return;
    const provider = String(file.provider ?? file.type ?? '').trim();
    const email = file.email?.trim();
    choices.set(name, {
      name,
      label: email || file.note?.trim() || name,
      detail: [provider, email ? name : ''].filter(Boolean).join(' · '),
      missing: false,
    });
  });
  excluded.forEach((name) => {
    if (!choices.has(name)) choices.set(name, { name, label: name, detail: '', missing: true });
  });
  return [...choices.values()].sort((left, right) =>
    left.label.localeCompare(right.label, undefined, { sensitivity: 'base' })
  );
};
