import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { SelectionCheckbox } from '@/components/ui/SelectionCheckbox';
import { IconFlame } from '@/components/ui/icons';
import { useNow } from '@/hooks/useNow';
import { authFilesApi } from '@/services/api';
import { useQuotaStore } from '@/stores';
import type { AuthFileItem } from '@/types';
import { getQuotaCacheKey } from '@/utils/quota/identity';
import { formatInstantShort, formatRelativeInstant } from '@/utils/quota/relativeTime';
import {
  burnFirstModelOptions,
  fromDateTimeLocalValue,
  parseBurnFirstUntil,
  sameBurnFirstModels,
  toBurnFirstTimestamp,
  toDateTimeLocalValue,
  weeklyResetAtMs,
} from '@/features/authFiles/burnFirst';
import { shiftIntoBounds, visibleBounds } from '@/features/authFiles/burnFirstPopover';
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
  onChange: (file: AuthFileItem, until: string | null, models: string[]) => void;
};

/** Card button and popover that set or clear a credential's burn-first deadline and models. */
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
  const [models, setModels] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<string[]>([]);
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading');
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCatalogState('loading');
    authFilesApi
      .getModelsForAuthFile(file.name)
      .then((items) => {
        if (cancelled) return;
        setCatalog(items.map((item) => item.id ?? ''));
        setCatalogState('ready');
      })
      .catch(() => {
        if (!cancelled) setCatalogState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [file.name, open]);

  const storedModels = activeUntilMs ? (file.burnFirstModels ?? []) : [];
  const options = burnFirstModelOptions(catalog, [...storedModels, ...models]);
  const isSelected = (model: string) =>
    models.some((item) => item.toLowerCase() === model.toLowerCase());
  const toggleModel = (model: string, checked: boolean) =>
    setModels((prev) => {
      const rest = prev.filter((item) => item.toLowerCase() !== model.toLowerCase());
      return checked ? [...rest, model] : rest;
    });

  // The popover grows once the models arrive, so follow its size as well as the window's.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const popover = popoverRef.current;
    if (!open || !root || !popover) return;
    const place = () => {
      // Layout sizes, not the popover's own rect: the opening animation scales that.
      const anchor = root.getBoundingClientRect();
      const bottom = anchor.top - 8;
      const box = {
        left: anchor.right - popover.offsetWidth,
        top: bottom - popover.offsetHeight,
        right: anchor.right,
        bottom,
      };
      const { x, y } = shiftIntoBounds(box, visibleBounds(root));
      popover.style.translate = `${x}px ${y}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(popover);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setModels(storedModels);
      setCatalog([]);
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
    onChange(file, value, value ? models : []);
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
          ref={popoverRef}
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

          <div
            className={styles.section}
            role="group"
            aria-labelledby={`${popoverId}-models`}
            aria-busy={catalogState === 'loading'}
          >
            <span id={`${popoverId}-models`} className={styles.sectionLabel}>
              {t('auth_files.burn_first_models')}
            </span>
            {options.length > 0 && (
              <div className={styles.models}>
                {options.map((model) => (
                  <SelectionCheckbox
                    key={model.toLowerCase()}
                    className={styles.model}
                    labelClassName={styles.modelLabel}
                    checked={isSelected(model)}
                    onChange={(checked) => toggleModel(model, checked)}
                    label={model}
                    title={model}
                  />
                ))}
              </div>
            )}
            <p className={styles.hint}>
              {catalogState === 'loading'
                ? t('auth_files.burn_first_models_loading')
                : catalogState === 'error'
                  ? t('auth_files.burn_first_models_failed')
                  : t('auth_files.burn_first_models_hint')}
            </p>
            {activeUntilMs && !sameBurnFirstModels(models, storedModels) && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => choose(toBurnFirstTimestamp(activeUntilMs))}
              >
                {t('auth_files.burn_first_models_apply')}
              </Button>
            )}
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
