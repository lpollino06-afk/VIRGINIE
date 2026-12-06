/**
 * Centres suivis et écran d'accueil (extracts du jour).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { centresSchema, centreViewSchema, dashboardSchema } from '@cfs/shared';
import { api } from './client';

export const centreKeys = {
  list: ['centres'] as const,
  dashboard: ['dashboard'] as const,
};

export const useCentres = () =>
  useQuery({ queryKey: centreKeys.list, queryFn: () => api.get('/api/centres', centresSchema), retry: 1 });

/** État du jour de chaque centre ; relu chaque minute (et après chaque import). */
export const useDashboard = () =>
  useQuery({
    queryKey: centreKeys.dashboard,
    queryFn: () => api.get('/api/dashboard', dashboardSchema),
    refetchInterval: 60_000,
  });

export function useCentreMutations() {
  const qc = useQueryClient();
  const done = () => {
    void qc.invalidateQueries({ queryKey: centreKeys.list });
    void qc.invalidateQueries({ queryKey: centreKeys.dashboard });
    void qc.invalidateQueries({ queryKey: ['settings'] });
  };
  return {
    create: useMutation({
      mutationFn: (name: string) => api.post('/api/centres', centreViewSchema, { name }),
      onSuccess: done,
    }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: number; name: string }) =>
        api.put(`/api/centres/${id}`, centreViewSchema, { name }),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: ({ id, name }: { id: number; name: string }) =>
        api.del(`/api/centres/${id}?confirm=${encodeURIComponent(name)}`, z.object({ ok: z.boolean() })),
      onSuccess: done,
    }),
  };
}
