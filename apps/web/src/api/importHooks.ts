/**
 * Hooks de l'import d'un export et de la correspondance des colonnes.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  importRowsSchema,
  importSummarySchema,
  mappingProfileSchema,
  type ExtractSlot,
  type ImportSummary,
} from '@cfs/shared';
import { api } from './client';

export const importKeys = {
  current: ['imports', 'current'] as const,
  rows: (id: string) => ['imports', id, 'rows'] as const,
};

/** Import courant de la session (null s'il n'y en a pas). */
export const useCurrentImport = () =>
  useQuery({
    queryKey: importKeys.current,
    queryFn: () => api.getOrNull('/api/imports/current', importSummarySchema),
  });

export const useImportRows = (id: string | undefined) =>
  useQuery({
    queryKey: importKeys.rows(id ?? ''),
    queryFn: () => api.get(`/api/imports/${id}/rows?offset=0&limit=5000`, importRowsSchema),
    enabled: !!id,
    staleTime: Infinity,
  });

export function useUploadImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['imports', 'upload'],
    mutationFn: ({ file, slot }: { file: File; slot: ExtractSlot | null }) =>
      api.upload('/api/imports', file, importSummarySchema, slot ? { 'x-cfs-slot': slot } : {}),
    // Chaque import a son propre identifiant : ses lignes ont donc leur propre entrée de cache.
    onSuccess: (summary) => qc.setQueryData<ImportSummary | null>(importKeys.current, summary),
  });
}

/** Enregistre les corrections de colonnes du profil, puis recharge le résumé de l'import. */
export function useSaveMapping() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ profile, overrides }: { profile: string; overrides: Record<string, string | null> }) =>
      api.put(`/api/mappings/${encodeURIComponent(profile)}`, mappingProfileSchema, { overrides }),
    onSuccess: () => qc.invalidateQueries({ queryKey: importKeys.current }),
  });
}
