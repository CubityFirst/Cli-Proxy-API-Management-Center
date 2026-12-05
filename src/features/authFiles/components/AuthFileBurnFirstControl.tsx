import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { IconFlame } from '@/components/ui/icons';
import { useNow } from '@/hooks/useNow';
import { useQuotaStore } from '@/stores';
import type { AuthFileItem } from '@/types';
import { getQuotaCacheKey } from '@/utils/quota/identity';
import { formatInstantShort, formatRelativeInstant } from '@/utils/quota/relativeTime';
import {
  fromDateTimeLocalValue,
  parseBurnFirstUntil,
  toBurnFirstTimestamp,
  toDateTimeLocalValue,
  weeklyResetAtMs,
} from '@/features/authFiles/burnFirst';
import styles from './AuthFileBurnFirstControl.module.scss';

const HOUR_MS = 60 * 60 * 1000;
const PRESET_HOURS = [1, 6, 24] as const;

export type AuthFileBurnFirstControlProps = {
  file: AuthFileItem;
  providerKey: string;
  disabled: boolean;
  updating: boolean;
  /** Class for the trigger, so it matches the card's other icon buttons. */
  buttonClassName?: string;
  onChange: (file: AuthFileItem, until: string | null) => void;
};

/** Card button and popover that set or clear a credential's burn_first_until. */
export function AuthFileBurnFirstControl({
  file,
  providerKey,
  disabled,
  updating,
  buttonClassName,
  onChange,
}: AuthFileBurnFirstControlProps) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();
  const now = useNow();

  const cacheKey = getQuotaCacheKey(file);
  const quota = useQuotaStore((state) => {
    if (providerKey === 'claude') return state.claudeQuota[cacheKey];
    if (providerKey === 'codex') return state.codexQuota[cacheKey];
    return undefined;
  });
  const resetAtMs = weeklyResetAtMs(providerKey, quota, now);

  const until = parseBurnFirstUntil(file.burnFirstUntil);
  const activeUntilMs = until && until.getTime() > now ? until.getTime() : null;
  const customUntil = fromDateTimeLocalValue(custom);
  const customValid = customUntil !== null && new Date(customUntil).getTime() > now;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setCustom(
        toDateTimeLocalValue(
          activeUntilMs ? file.burnFirstUntil : toBurnFirstTimestamp(now + HOUR_MS)
        )
      );
    }
    setOpen((value) => !value);
  };

  const choose = (value: string | null) => {
    setOpen(false);
    onChange(file, value);
  };

  const title = activeUntilMs
    ? t('auth_files.burn_first_button_active', { time: formatInstantShort(activeUntilMs) })
    : t('auth_files.burn_first_button');

  return (
    <div className={`${styles.root} ${open ? styles.rootOpen : ''}`} ref={rootRef}>
      <Button
        variant="secondary"
        size="sm"
        className={`${buttonClassName ?? ''} ${activeUntilMs ? styles.triggerActive : ''}`}
        onClick={toggle}
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        disabled={disabled || updating}
      >
        {updating ? <LoadingSpinner size={14} /> : <IconFlame size={15} />}
      </Button>

      {open && (
        <div
          id={popoverId}
          className={styles.popover}
          role="dialog"
          aria-label={t('auth_files.burn_first_button')}
        >
          <div className={styles.head}>
            <span className={`${styles.status} ${activeUntilMs ? styles.statusActive : ''}`}>
              <IconFlame size={13} />
              {activeUntilMs
                ? t('auth_files.burn_first_active', {
                    time: formatInstantShort(activeUntilMs),
                    relative: formatRelativeInstant(activeUntilMs, now, i18n.language),
                  })
                : t('auth_files.burn_first_inactive')}
            </span>
            <p className={styles.hint}>{t('auth_files.burn_first_popover_hint')}</p>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionLabel}>{t('auth_files.burn_first_presets')}</span>
            <div className={styles.presets}>
              {resetAtMs !== null && (
                <button
                  type="button"
                  className={`${styles.preset} ${styles.presetWide}`}
                  onClick={() => choose(toBurnFirstTimestamp(resetAtMs))}
                >
                  <span>{t('auth_files.burn_first_until_reset')}</span>
                  <span className={styles.presetMeta}>{formatInstantShort(resetAtMs)}</span>
                </button>
              )}
              {PRESET_HOURS.map((hours) => (
                <button
                  key={hours}
                  type="button"
                  className={styles.preset}
                  onClick={() => choose(toBurnFirstTimestamp(Date.now() + hours * HOUR_MS))}
                >
                  {t('auth_files.burn_first_preset_hours', { hours })}
                </button>
              ))}
            </div>
          </div>

          <form
            className={styles.section}
            onSubmit={(event) => {
              event.preventDefault();
              if (customValid) choose(customUntil);
            }}
          >
            <label className={styles.sectionLabel} htmlFor={`${popoverId}-until`}>
              {t('auth_files.burn_first_custom')}
            </label>
            <div className={styles.customRow}>
              <input
                id={`${popoverId}-until`}
                className={styles.customInput}
                type="datetime-local"
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
              />
              <Button type="submit" variant="primary" size="sm" disabled={!customValid}>
                {t('auth_files.burn_first_set')}
              </Button>
            </div>
          </form>

          {activeUntilMs && (
            <Button variant="ghost" size="sm" className={styles.stop} onClick={() => choose(null)}>
              {t('auth_files.burn_first_stop')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
