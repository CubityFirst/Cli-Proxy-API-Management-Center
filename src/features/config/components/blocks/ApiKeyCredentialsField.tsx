import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { SelectionCheckbox } from '@/components/ui/SelectionCheckbox';
import { authFilesApi } from '@/services/api';
import type { AuthFileItem } from '@/types';
import { buildApiKeyCredentialChoices } from '../../apiKeySettings';
import styles from './Blocks.module.scss';

interface ApiKeyCredentialsFieldProps {
  excluded: string[];
  disabled?: boolean;
  onChange: (excluded: string[]) => void;
}

export function ApiKeyCredentialsField({
  excluded,
  disabled,
  onChange,
}: ApiKeyCredentialsFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const [files, setFiles] = useState<AuthFileItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    void authFilesApi
      .list()
      .then((response) => {
        if (cancelled) return;
        setFiles(response.files);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const choices = useMemo(() => buildApiKeyCredentialChoices(files, excluded), [files, excluded]);
  const excludedSet = useMemo(() => new Set(excluded), [excluded]);

  const toggle = (name: string, allowed: boolean) =>
    onChange(allowed ? excluded.filter((item) => item !== name) : [...excluded, name]);

  return (
    <div className="form-group">
      <FieldLabel
        id={`${id}-label`}
        label={t('config_management.visual.api_keys.credentials_label')}
        hint={t('config_management.visual.api_keys.credentials_hint')}
      />
      {state === 'loading' && choices.length === 0 ? (
        <p className="hint">{t('config_management.visual.api_keys.credentials_loading')}</p>
      ) : state === 'error' && choices.length === 0 ? (
        <p className="hint">{t('config_management.visual.api_keys.credentials_error')}</p>
      ) : choices.length === 0 ? (
        <p className="hint">{t('config_management.visual.api_keys.credentials_empty')}</p>
      ) : (
        <ul className={styles.apiKeyCredentials} aria-labelledby={`${id}-label`}>
          {choices.map((choice) => (
            <li key={choice.name}>
              <SelectionCheckbox
                checked={!excludedSet.has(choice.name)}
                disabled={disabled || (choice.missing && !excludedSet.has(choice.name))}
                onChange={(allowed) => toggle(choice.name, allowed)}
                label={
                  <span className={styles.apiKeyCredentialText}>
                    <span className={styles.apiKeyCredentialLabel}>{choice.label}</span>
                    <span className={styles.apiKeyCredentialDetail}>
                      {choice.missing
                        ? t('config_management.visual.api_keys.credentials_missing')
                        : choice.detail}
                    </span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
