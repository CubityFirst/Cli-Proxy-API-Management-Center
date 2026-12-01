import { memo, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { useAuthStore, useNotificationStore } from '@/stores';
import { apiKeyNameFingerprint, readApiKeyNames } from '../../apiKeyNames';
import {
  findApiKeySetting,
  removeApiKeySetting,
  upsertApiKeySetting,
  type ApiKeySetting,
} from '../../apiKeySettings';
import { ApiKeyCredentialsField } from './ApiKeyCredentialsField';
import { ApiKeyModelsField } from './ApiKeyModelsField';
import { useApiKeyAccessCatalog } from '../../hooks/useApiKeyAccessCatalog';
import { copyToClipboard } from '@/utils/clipboard';
import { makeClientId } from '@/types/visualConfig';
import { generateSecureApiKey } from '@/utils/apiKey';
import { maskApiKey } from '@/utils/format';
import { isValidApiKeyCharset } from '@/utils/validation';
import { ApiKeyStrengthMeter } from './ApiKeyStrengthMeter';
import styles from './Blocks.module.scss';

interface ApiKeysCardEditorProps {
  value: string;
  /** Per-key settings (access.api-key-settings); they follow keys that are edited or deleted. */
  settings: ApiKeySetting[];
  disabled?: boolean;
  onChange: (nextValue: string, nextSettings: ApiKeySetting[]) => void;
}

export const ApiKeysCardEditor = memo(function ApiKeysCardEditor(props: ApiKeysCardEditorProps) {
  const apiBase = useAuthStore((state) => state.apiBase);
  return <ScopedApiKeysCardEditor key={apiBase} {...props} apiBase={apiBase} />;
});

function ScopedApiKeysCardEditor({
  value,
  settings,
  disabled,
  onChange,
  apiBase,
}: ApiKeysCardEditorProps & { apiBase: string }) {
  // Names used to live only in this browser; they still show until the key is saved with one.
  const [names, setNames] = useState(() => readApiKeyNames(apiBase));
  const [nameValue, setNameValue] = useState('');
  const [excludedValue, setExcludedValue] = useState<string[]>([]);
  const [excludedModelsValue, setExcludedModelsValue] = useState<string[]>([]);
  const { t } = useTranslation();
  const showNotification = useNotificationStore((state) => state.showNotification);
  const apiKeys = useMemo(
    () =>
      value
        .split('\n')
        .map((key) => key.trim())
        .filter(Boolean),
    [value]
  );
  const nameFingerprints = useMemo(
    () => apiKeys.map((key) => apiKeyNameFingerprint(apiBase, key)),
    [apiBase, apiKeys]
  );
  const [apiKeyIds, setApiKeyIds] = useState(() => apiKeys.map(() => makeClientId()));
  const renderApiKeyIds = useMemo(() => {
    if (apiKeyIds.length === apiKeys.length) return apiKeyIds;
    if (apiKeyIds.length > apiKeys.length) return apiKeyIds.slice(0, apiKeys.length);
    return [
      ...apiKeyIds,
      ...Array.from({ length: apiKeys.length - apiKeyIds.length }, () => makeClientId()),
    ];
  }, [apiKeyIds, apiKeys.length]);

  const apiKeyInputId = useId();
  const apiKeyHintId = `${apiKeyInputId}-hint`;
  const apiKeyErrorId = `${apiKeyInputId}-error`;
  const [modalOpen, setModalOpen] = useState(false);
  const accessCatalog = useApiKeyAccessCatalog(modalOpen);
  const [editingApiKeyId, setEditingApiKeyId] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [formError, setFormError] = useState('');

  const openAddModal = () => {
    setNameValue('');
    setExcludedValue([]);
    setExcludedModelsValue([]);
    setEditingApiKeyId(null);
    setInputValue('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (apiKeyId: string) => {
    const editingIndex = renderApiKeyIds.findIndex((id) => id === apiKeyId);
    const latestNames = readApiKeyNames(apiBase);
    setNames(latestNames);
    const setting = findApiKeySetting(settings, apiKeys[editingIndex] ?? '');
    setNameValue(setting?.name || (latestNames[nameFingerprints[editingIndex]] ?? ''));
    setExcludedValue(setting?.excludedCredentials ?? []);
    setExcludedModelsValue(setting?.excludedModels ?? []);
    setEditingApiKeyId(apiKeyId);
    setInputValue(apiKeys[editingIndex] ?? '');
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setInputValue('');
    setEditingApiKeyId(null);
    setFormError('');
  };

  const updateApiKeys = (nextKeys: string[], nextSettings: ApiKeySetting[] = settings) => {
    onChange(nextKeys.join('\n'), nextSettings);
  };

  const handleDelete = (apiKeyId: string) => {
    const index = renderApiKeyIds.findIndex((id) => id === apiKeyId);
    if (index < 0) return;
    setApiKeyIds(renderApiKeyIds.filter((id) => id !== apiKeyId));
    updateApiKeys(
      apiKeys.filter((_, i) => i !== index),
      removeApiKeySetting(settings, apiKeys[index])
    );
  };

  const handleSave = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setFormError(t('config_management.visual.api_keys.error_empty'));
      return;
    }
    if (!isValidApiKeyCharset(trimmed)) {
      setFormError(t('config_management.visual.api_keys.error_invalid'));
      return;
    }

    const editingIndex = editingApiKeyId
      ? renderApiKeyIds.findIndex((id) => id === editingApiKeyId)
      : -1;
    const nextKeys =
      editingApiKeyId === null
        ? [...apiKeys, trimmed]
        : apiKeys.map((key, idx) => (idx === editingIndex ? trimmed : key));
    const nextSettings = upsertApiKeySetting(
      settings,
      {
        key: trimmed,
        name: nameValue,
        excludedCredentials: excludedValue,
        excludedModels: excludedModelsValue,
      },
      editingIndex >= 0 ? apiKeys[editingIndex] : undefined
    );
    if (editingApiKeyId === null) {
      setApiKeyIds([...renderApiKeyIds, makeClientId()]);
    }
    updateApiKeys(nextKeys, nextSettings);
    closeModal();
  };

  const handleCopy = async (apiKey: string) => {
    const copied = await copyToClipboard(apiKey);
    showNotification(
      t(copied ? 'notification.link_copied' : 'notification.copy_failed'),
      copied ? 'success' : 'error'
    );
  };

  const handleGenerate = () => {
    setInputValue(generateSecureApiKey());
    setFormError('');
  };

  return (
    <div className={styles.apiKeys}>
      <div className={styles.apiKeysHeader}>
        <span className={styles.apiKeysTitle}>{t('config_management.visual.api_keys.label')}</span>
        <Button size="sm" onClick={openAddModal} disabled={disabled}>
          {t('config_management.visual.api_keys.add')}
        </Button>
      </div>

      {apiKeys.length === 0 ? (
        <div className={styles.emptyState}>{t('config_management.visual.api_keys.empty')}</div>
      ) : (
        <ol className={styles.apiKeyList}>
          {apiKeys.map((key, index) => (
            <li key={renderApiKeyIds[index] ?? `${key}-${index}`} className={styles.apiKeyRow}>
              <span className={styles.apiKeyIndex}>#{index + 1}</span>
              <span className={styles.apiKeyMeta}>
                <span className={styles.apiKeyName}>
                  {findApiKeySetting(settings, key)?.name ||
                    (names[nameFingerprints[index]] ??
                      t('config_management.visual.api_keys.input_label'))}
                </span>
                <span className={styles.apiKeyValue}>{maskApiKey(String(key || ''))}</span>
                {(findApiKeySetting(settings, key)?.excludedCredentials.length ?? 0) > 0 && (
                  <span className={styles.apiKeyRestriction}>
                    {t('config_management.visual.api_keys.excluded_count', {
                      count: findApiKeySetting(settings, key)?.excludedCredentials.length ?? 0,
                    })}
                  </span>
                )}
                {(findApiKeySetting(settings, key)?.excludedModels.length ?? 0) > 0 && (
                  <span className={styles.apiKeyRestriction}>
                    {t('config_management.visual.api_keys.blocked_models_count', {
                      count: findApiKeySetting(settings, key)?.excludedModels.length ?? 0,
                    })}
                  </span>
                )}
              </span>
              <span className={styles.apiKeyActions}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopy(key)}
                  disabled={disabled}
                >
                  {t('common.copy')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEditModal(renderApiKeyIds[index] ?? '')}
                  disabled={disabled}
                >
                  {t('config_management.visual.common.edit')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className={styles.apiKeyDelete}
                  onClick={() => handleDelete(renderApiKeyIds[index] ?? '')}
                  disabled={disabled}
                >
                  {t('config_management.visual.common.delete')}
                </Button>
              </span>
            </li>
          ))}
        </ol>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={
          editingApiKeyId !== null
            ? t('config_management.visual.api_keys.edit_title')
            : t('config_management.visual.api_keys.add_title')
        }
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={disabled}>
              {t('config_management.visual.common.cancel')}
            </Button>
            <Button onClick={handleSave} disabled={disabled}>
              {editingApiKeyId !== null
                ? t('config_management.visual.common.update')
                : t('config_management.visual.common.add')}
            </Button>
          </>
        }
      >
        {/* 两条说明都收进标签后的 InfoTip，并以视觉隐藏副本留给 aria-describedby。 */}
        <Input
          label={t('config_management.visual.api_keys.name_label')}
          hint={t('config_management.visual.api_keys.name_hint')}
          value={nameValue}
          onChange={(event) => setNameValue(event.target.value)}
          placeholder={t('config_management.visual.api_keys.name_placeholder')}
          disabled={disabled}
        />
        <div className="form-group">
          <FieldLabel
            htmlFor={apiKeyInputId}
            label={t('config_management.visual.api_keys.input_label')}
            hint={t('config_management.visual.api_keys.input_hint')}
            hintId={apiKeyHintId}
          />
          <div className={styles.apiKeyModalInputRow}>
            <input
              id={apiKeyInputId}
              className="input"
              placeholder={t('config_management.visual.api_keys.input_placeholder')}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={disabled}
              aria-describedby={formError ? `${apiKeyErrorId} ${apiKeyHintId}` : apiKeyHintId}
              aria-invalid={Boolean(formError)}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGenerate}
              disabled={disabled}
            >
              {t('config_management.visual.api_keys.generate')}
            </Button>
          </div>
          <ApiKeyStrengthMeter value={inputValue} />
          {formError && (
            <div id={apiKeyErrorId} className="error-box">
              {formError}
            </div>
          )}
        </div>
        {modalOpen && (
          <>
            <ApiKeyCredentialsField
              excluded={excludedValue}
              files={accessCatalog.files}
              state={accessCatalog.filesState}
              disabled={disabled}
              onChange={setExcludedValue}
            />
            <ApiKeyModelsField
              rules={excludedModelsValue}
              candidates={accessCatalog.models}
              catalogState={accessCatalog.modelsState}
              disabled={disabled}
              onChange={setExcludedModelsValue}
            />
          </>
        )}
      </Modal>
    </div>
  );
}
