/**
 * Antécédents des patients (dossier patient) du centre affiché.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  antecedentImportResultSchema,
  antecedentsViewSchema,
  patientAntecedentsSchema,
  type AntecedentImportResult,
} from '@cfs/shared';
import { api } from './client';

export const antecedentKeys = {
  view: ['antecedents'] as const,
  patient: (p: string) => ['antecedents', 'patient', p] as const,
};

export const useAntecedents = () =>
  useQuery({
    queryKey: antecedentKeys.view,
    queryFn: () => api.get('/api/antecedents', antecedentsViewSchema),
  });

export const usePatientAntecedents = (patient: string | null) =>
  useQuery({
    queryKey: antecedentKeys.patient(patient ?? ''),
    queryFn: () =>
      api.get(`/api/patients/${encodeURIComponent(patient!)}/antecedents`, patientAntecedentsSchema),
    enabled: !!patient,
  });

export function useAntecedentMutations() {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: antecedentKeys.view });
  return {
    importFile: useMutation({
      mutationFn: (file: File) => api.upload('/api/antecedents', file, antecedentImportResultSchema),
      onSuccess: done,
    }),
    saveMapping: useMutation({
      mutationFn: (overrides: Record<string, string | null>) =>
        api.put(
          '/api/antecedents/mapping',
          z.object({ result: z.custom<AntecedentImportResult | null>(() => true) }),
          overrides,
        ),
      onSuccess: done,
    }),
    removeImport: useMutation({
      mutationFn: (id: number) =>
        api.del(`/api/antecedents/imports/${id}`, z.object({ removed: z.number() })),
      onSuccess: done,
    }),
    clear: useMutation({
      mutationFn: () => api.del('/api/antecedents?confirm=VIDER', z.object({ removed: z.number() })),
      onSuccess: done,
    }),
  };
}
