import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ExcludedModelsPicker,
  type ExcludedModelCandidate,
  type ExcludedModelsCatalogState,
} from '@/components/excludedModels';
import { FieldLabel } from '@/components/ui/FieldLabel';

interface ApiKeyModelsFieldProps {
  rules: string[];
  candidates: ExcludedModelCandidate[];
  catalogState: ExcludedModelsCatalogState;
  disabled?: boolean;
  onChange: (rules: string[]) => void;
}

/** Models a client key may not use, picked from every model the proxy serves. */
export function ApiKeyModelsField({
  rules,
  candidates,
  catalogState,
  disabled,
  onChange,
}: ApiKeyModelsFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="form-group">
      <FieldLabel
        id={`${id}-label`}
        label={t('config_management.visual.api_keys.models_label')}
        hint={t('config_management.visual.api_keys.models_hint')}
      />
      <ExcludedModelsPicker
        value={rules}
        onChange={onChange}
        candidates={candidates}
        catalogState={catalogState}
        disabled={disabled}
        labelledBy={`${id}-label`}
      />
    </div>
  );
}
