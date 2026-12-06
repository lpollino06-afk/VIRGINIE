/**
 * Hooks TanStack Query : cache, rechargement et états de chargement des données serveur.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aboutSchema, healthSchema, settingsSchema, type SettingsPatch } from '@cfs/shared';
import { api } from './client';

export const queryKeys = {
  health: ['health'] as const,
  about: ['about'] as const,
  settings: ['settings'] as const,
};

/** État du serveur local, vérifié toutes les 15 secondes. */
export const useHealth = () =>
  useQuery({
    queryKey: queryKeys.health,
    queryFn: () => api.get('/api/health', healthSchema),
    refetchInterval: 15_000,
    retry: false,
  });

export const useAbout = () =>
  useQuery({ queryKey: queryKeys.about, queryFn: () => api.get('/api/about', aboutSchema) });

export const useSettings = () =>
  useQuery({ queryKey: queryKeys.settings, queryFn: () => api.get('/api/settings', settingsSchema) });

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: SettingsPatch) => api.put('/api/settings', settingsSchema, patch),
    onSuccess: (data) => qc.setQueryData(queryKeys.settings, data),
  });
}
