import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { Select } from '@/components/ui/Select';
import { authFilesApi } from '@/services/api';
import type { AuthFileModelItem } from '@/features/authFiles/constants';
import { buildExtraModelLikeOptions, type ExtraModelDraft } from '@/features/authFiles/extraModels';
import styles from './AuthFileExtraModelsField.module.scss';

interface AuthFileExtraModelsFieldProps {
  fileName: string;
  rows: ExtraModelDraft[];
  disabled: boolean;
  onChange: (rows: ExtraModelDraft[]) => void;
}

export function AuthFileExtraModelsField({
  fileName,
  rows,
  disabled,
  onChange,
}: AuthFileExtraModelsFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const [models, setModels] = useState<AuthFileModelItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    setModels([]);
    void authFilesApi
      .getModelsForAuthFile(fileName)
      .then((items) => {
        if (!cancelled) setModels(items);
      })
      .catch(() => {
        // The template list is a convenience; typed rows still save without it.
      });
    return () => {
      cancelled = true;
    };
  }, [fileName]);

  const likeOptions = useMemo(
    () => buildExtraModelLikeOptions(models, rows, t('auth_files.extra_models_like_none')),
    [models, rows, t]
  );

  const update = (index: number, patch: Partial<ExtraModelDraft>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <div className="form-group">
      <FieldLabel
        as="label"
        id={`${id}-label`}
        label={t('auth_files.extra_models_label')}
        hint={t('auth_files.extra_models_hint')}
        hintId={`${id}-hint`}
      />
      {rows.length === 0 ? (
        <p className="hint">{t('auth_files.extra_models_empty')}</p>
      ) : (
        <ul className={styles.rows} aria-labelledby={`${id}-label`}>
          {rows.map((row, index) => (
            <li key={index} className={styles.row}>
              <input
                className="input"
                value={row.name}
                placeholder={t('auth_files.extra_models_name_placeholder')}
                aria-label={t('auth_files.extra_models_name_label')}
                aria-describedby={`${id}-hint`}
                disabled={disabled}
                onChange={(event) => update(index, { name: event.target.value })}
              />
              <Select
                value={row.like}
                options={likeOptions}
                ariaLabel={t('auth_files.extra_models_like_label')}
                disabled={disabled}
                onChange={(like) => update(index, { like })}
              />
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              >
                {t('auth_files.extra_models_remove')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        onClick={() => onChange([...rows, { name: '', like: '' }])}
      >
        {t('auth_files.extra_models_add')}
      </Button>
    </div>
  );
}
