import type { Dispatch, SetStateAction } from 'react';
import type { TFunction } from 'i18next';
import type { AuthFileItem, NotificationType } from '@/types';
import type { AuthFileFieldsPatch } from '@/services/api/authFiles';
import { formatDateTimeValue } from '@/utils/format';

export type AuthFileBurnFirstDeps = {
  patchFields: (name: string, fields: AuthFileFieldsPatch) => Promise<unknown>;
  getConnectionRevision: () => number;
  setFiles: Dispatch<SetStateAction<AuthFileItem[]>>;
  setBurnFirstUpdating: Dispatch<SetStateAction<Record<string, boolean>>>;
  invalidateInFlightLoads: () => void;
  notifyFilesMutated: (name: string) => void;
  showNotification: (message: string, type: NotificationType) => void;
  t: TFunction;
  locale?: string;
};

/**
 * Optimistically sets (RFC 3339 timestamp) or clears (null) a credential's burn_first_until
 * and the models it is limited to (none means every model),
 * and rolls the card back if the backend refuses. One write per credential at a time.
 */
export async function setAuthFileBurnFirst(
  deps: AuthFileBurnFirstDeps,
  pending: Set<string>,
  item: AuthFileItem,
  until: string | null,
  models: string[] = []
): Promise<void> {
  const { name } = item;
  if (pending.has(name)) return;
  const revision = deps.getConnectionRevision();
  const isCurrent = () => revision === deps.getConnectionRevision();
  const previous = { until: item.burnFirstUntil, models: item.burnFirstModels };
  const nextModels = until && models.length > 0 ? models : undefined;
  const apply = (value: typeof previous) =>
    deps.setFiles((prev) =>
      isCurrent()
        ? prev.map((file) =>
            file.name === name
              ? { ...file, burnFirstUntil: value.until, burnFirstModels: value.models }
              : file
          )
        : prev
    );

  pending.add(name);
  deps.setBurnFirstUpdating((prev) => ({ ...prev, [name]: true }));
  deps.invalidateInFlightLoads();
  apply({ until: until ?? undefined, models: nextModels });

  try {
    await deps.patchFields(name, {
      burn_first_until: until,
      ...(nextModels || previous.models ? { burn_first_models: nextModels ?? null } : {}),
    });
    if (!isCurrent()) return;
    deps.invalidateInFlightLoads();
    deps.notifyFilesMutated(name);
    deps.showNotification(
      until
        ? deps.t(
            nextModels
              ? 'auth_files.burn_first_set_models_success'
              : 'auth_files.burn_first_set_success',
            {
              name,
              models: nextModels?.join(', '),
              until: formatDateTimeValue(until, deps.locale),
            }
          )
        : deps.t('auth_files.burn_first_cleared_success', { name }),
      'success'
    );
  } catch (err: unknown) {
    if (!isCurrent()) return;
    apply(previous);
    const message = err instanceof Error ? err.message : '';
    deps.showNotification(`${deps.t('notification.update_failed')}: ${message}`, 'error');
  } finally {
    pending.delete(name);
    deps.setBurnFirstUpdating((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }
}
