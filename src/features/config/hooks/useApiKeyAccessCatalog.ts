import { useEffect, useState } from 'react';
import type {
  ExcludedModelCandidate,
  ExcludedModelsCatalogState,
} from '@/components/excludedModels';
import { apiClient, authFilesApi } from '@/services/api';
import type { AuthFileItem } from '@/types';
import { mergeModelCandidates } from '../apiKeySettings';

export type ApiKeyCredentialsState = 'loading' | 'ready' | 'error';

/**
 * Loads the server's accounts and, from each account's model list, every model the proxy
 * serves, for the client key dialog. Runs while `enabled` (the dialog is open).
 */
export function useApiKeyAccessCatalog(enabled: boolean) {
  const [files, setFiles] = useState<AuthFileItem[]>([]);
  const [filesState, setFilesState] = useState<ApiKeyCredentialsState>('loading');
  const [models, setModels] = useState<ExcludedModelCandidate[]>([]);
  const [modelsState, setModelsState] = useState<ExcludedModelsCatalogState>('loading');

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    // Answers from a previous server connection must not fill this dialog.
    const revision = apiClient.getConnectionRevision();
    const isStale = () => cancelled || revision !== apiClient.getConnectionRevision();
    setFilesState('loading');
    setModelsState('loading');
    void authFilesApi
      .list()
      .then(async (response) => {
        if (isStale()) return;
        setFiles(response.files);
        setFilesState('ready');
        const names = response.files
          .filter((file) => file.name && !file.runtimeOnly)
          .map((file) => file.name);
        const results = await Promise.allSettled(
          names.map((name) => authFilesApi.getModelsForAuthFile(name))
        );
        if (isStale()) return;
        setModels(
          mergeModelCandidates(
            results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
          )
        );
        const anyLoaded = results.some((result) => result.status === 'fulfilled');
        setModelsState(anyLoaded || names.length === 0 ? 'ready' : 'error');
      })
      .catch(() => {
        if (isStale()) return;
        setFilesState('error');
        setModelsState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { files, filesState, models, modelsState };
}
