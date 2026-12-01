import type { SelectOption } from '@/components/ui/Select';
import type { AuthFileModelItem } from '@/features/authFiles/constants';

/**
 * Account-specific extra models: the auth file's `extra_models` list. The backend routes each
 * one to this account alone and copies the settings of the catalog model it is `like`.
 */

export type ExtraModelDraft = {
  name: string;
  /** Catalog model whose settings the extra model copies; empty when not set. */
  like: string;
  /** Kept from hand-written files so editing does not drop it; not edited in the panel. */
  displayName?: string;
};

export type ExtraModelEntry = string | { name: string; like?: string; display_name?: string };

/** Only Claude accounts support extra models in the backend. */
export const supportsExtraModels = (providerKey: string): boolean => providerKey === 'claude';

const readEntry = (value: unknown): ExtraModelDraft | null => {
  if (typeof value === 'string') return { name: value, like: '' };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.name !== 'string') return null;
  const draft: ExtraModelDraft = {
    name: record.name,
    like: typeof record.like === 'string' ? record.like : '',
  };
  if (typeof record.display_name === 'string' && record.display_name.trim()) {
    draft.displayName = record.display_name;
  }
  return draft;
};

/** Trims rows, drops rows without a name and repeated names, and clears `like` naming itself. */
export const normalizeExtraModels = (rows: ExtraModelDraft[]): ExtraModelDraft[] => {
  const seen = new Set<string>();
  const result: ExtraModelDraft[] = [];
  rows.forEach((row) => {
    const name = row.name.trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    const like = row.like.trim();
    const draft: ExtraModelDraft = { name, like: like.toLowerCase() === key ? '' : like };
    const displayName = row.displayName?.trim();
    if (displayName) draft.displayName = displayName;
    result.push(draft);
  });
  return result;
};

export const readExtraModels = (json: Record<string, unknown>): ExtraModelDraft[] => {
  const raw = json.extra_models;
  if (!Array.isArray(raw)) return [];
  return normalizeExtraModels(
    raw.map(readEntry).filter((entry): entry is ExtraModelDraft => entry !== null)
  );
};

export const serializeExtraModels = (rows: ExtraModelDraft[]): ExtraModelEntry[] =>
  normalizeExtraModels(rows).map((row) => {
    if (!row.like && !row.displayName) return row.name;
    return {
      name: row.name,
      ...(row.like ? { like: row.like } : {}),
      ...(row.displayName ? { display_name: row.displayName } : {}),
    };
  });

export const extraModelsEqual = (left: ExtraModelDraft[], right: ExtraModelDraft[]): boolean =>
  JSON.stringify(serializeExtraModels(left)) === JSON.stringify(serializeExtraModels(right));

/** Builds the "behaves like" choices from the account's models, leaving out the extra models. */
export const buildExtraModelLikeOptions = (
  models: AuthFileModelItem[],
  rows: ExtraModelDraft[],
  noneLabel: string
): SelectOption[] => {
  const extraNames = new Set(rows.map((row) => row.name.trim().toLowerCase()));
  const options = new Map<string, SelectOption>();
  models.forEach((model) => {
    const id = model.id?.trim();
    if (!id || extraNames.has(id.toLowerCase())) return;
    const label = model.display_name?.trim() ? `${model.display_name.trim()} (${id})` : id;
    options.set(id.toLowerCase(), { value: id, label });
  });
  // A configured template the catalog no longer lists must stay visible, not silently change.
  rows.forEach((row) => {
    const like = row.like.trim();
    if (like && !options.has(like.toLowerCase())) {
      options.set(like.toLowerCase(), { value: like, label: like });
    }
  });
  return [
    { value: '', label: noneLabel },
    ...[...options.values()].sort((left, right) =>
      left.label.localeCompare(right.label, undefined, { sensitivity: 'base' })
    ),
  ];
};
