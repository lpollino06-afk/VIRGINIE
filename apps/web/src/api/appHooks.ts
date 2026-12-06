/**
 * Hooks des écrans métier : contrôle, historique, règles, praticiens, vérification, système.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  controlViewSchema,
  historyStatsSchema,
  practitionersSchema,
  rulesSchema,
  suggestionsSchema,
  timelineSchema,
  verifyViewSchema,
  type IssueStatus,
  type Severity,
  type VerifyInput,
} from '@cfs/shared';
import { api } from './client';
import { importKeys } from './importHooks';

export const keys = {
  control: ['control'] as const,
  history: ['history'] as const,
  rules: ['rules'] as const,
  practitioners: ['practitioners'] as const,
  timeline: (p: string) => ['timeline', p] as const,
};

// --- Contrôle -------------------------------------------------------------------------------

export const useCurrentControl = () =>
  useQuery({
    queryKey: keys.control,
    queryFn: () => api.getOrNull('/api/controls/current', controlViewSchema),
  });

export function useRunControl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/api/controls', controlViewSchema, {}),
    onSuccess: (v) => {
      qc.setQueryData(keys.control, v);
      void qc.invalidateQueries({ queryKey: keys.history });
    },
  });
}

export function useRunDemo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/api/controls/demo', controlViewSchema, {}),
    onSuccess: (v) => qc.setQueryData(keys.control, v),
  });
}

export function useSetIssueStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, status, comment }: { key: string; status: IssueStatus | null; comment: string }) =>
      api.put(`/api/issues/${encodeURIComponent(key)}/status`, z.object({ ok: z.boolean() }), {
        status,
        comment,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.control }),
  });
}

export const useSaveReport = () =>
  useMutation({
    mutationFn: () => api.post('/api/controls/current/report', z.object({ file: z.string() }), {}),
  });

// --- Historique -----------------------------------------------------------------------------

export const useHistoryStats = () =>
  useQuery({ queryKey: keys.history, queryFn: () => api.get('/api/history/stats', historyStatsSchema) });

export function useHistoryMutations() {
  const qc = useQueryClient();
  const done = () => {
    void qc.invalidateQueries({ queryKey: keys.history });
    void qc.invalidateQueries({ queryKey: ['timeline'] });
  };
  return {
    importFile: useMutation({
      mutationFn: (file: File) =>
        api.upload(
          '/api/history/imports',
          file,
          z.object({ fileName: z.string(), rows: z.number(), added: z.number() }),
        ),
      onSuccess: done,
    }),
    removeImport: useMutation({
      mutationFn: (id: number) => api.del(`/api/history/imports/${id}`, z.object({ removed: z.number() })),
      onSuccess: done,
    }),
    restore: useMutation({
      mutationFn: (file: File) =>
        api.upload('/api/history/restore', file, z.object({ restored: z.number(), total: z.number() })),
      onSuccess: done,
    }),
    clear: useMutation({
      mutationFn: () => api.del('/api/history?confirm=VIDER', z.object({ removed: z.number() })),
      onSuccess: done,
    }),
    purge: useMutation({
      mutationFn: (years: number) =>
        api.post('/api/history/purge', z.object({ removed: z.number() }), { years }),
      onSuccess: done,
    }),
  };
}

export const useTimeline = (patient: string | null) =>
  useQuery({
    queryKey: keys.timeline(patient ?? ''),
    queryFn: () => api.get(`/api/patients/${encodeURIComponent(patient!)}/timeline`, timelineSchema),
    enabled: !!patient,
  });

// --- Règles et praticiens ---------------------------------------------------------------------

export const useRules = () =>
  useQuery({ queryKey: keys.rules, queryFn: () => api.get('/api/rules', rulesSchema) });

export function useRuleMutations() {
  const qc = useQueryClient();
  const set = (data: unknown) => qc.setQueryData(keys.rules, data);
  return {
    update: useMutation({
      mutationFn: ({
        id,
        enabled,
        severity,
      }: {
        id: string;
        enabled?: boolean | null;
        severity?: Severity | null;
      }) => api.put(`/api/rules/${id}`, rulesSchema, { enabled, severity }),
      onSuccess: set,
    }),
    reset: useMutation({ mutationFn: () => api.post('/api/rules/reset', rulesSchema, {}), onSuccess: set }),
    importConfig: useMutation({
      mutationFn: (file: File) =>
        api.upload('/api/rules/config', file, z.object({ applied: z.number(), rules: rulesSchema })),
      onSuccess: (r) => set(r.rules),
    }),
  };
}

export const usePractitioners = () =>
  useQuery({
    queryKey: keys.practitioners,
    queryFn: () => api.get('/api/practitioners', practitionersSchema),
  });

export function useUpdatePractitioner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      name,
      ...p
    }: {
      name: string;
      specialty: string;
      sector: '1' | '2' | 'OPTAM' | '';
      active: boolean;
    }) => api.put(`/api/practitioners/${encodeURIComponent(name)}`, z.object({ ok: z.boolean() }), p),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.practitioners }),
  });
}

// --- Vérifier un acte ---------------------------------------------------------------------------

export const useVerify = () =>
  useMutation({ mutationFn: (v: VerifyInput) => api.post('/api/verify', verifyViewSchema, v) });

export const useSuggestions = (kind: 'codes' | 'patients' | 'practitioners', q: string) =>
  useQuery({
    queryKey: ['suggest', kind, q],
    queryFn: () => api.get(`/api/autocomplete/${kind}?q=${encodeURIComponent(q)}`, suggestionsSchema),
    enabled: kind === 'practitioners' || q.trim().length >= 1,
    staleTime: 60_000,
  });

// --- Système ------------------------------------------------------------------------------------

export const useOpenFolder = () =>
  useMutation({
    mutationFn: (target: 'data' | 'reports' | 'logs' | 'backups') =>
      api.post('/api/system/open-folder', z.object({ path: z.string() }), { target }),
  });

export const useDesktopShortcut = () =>
  useMutation({
    mutationFn: () => api.post('/api/system/desktop-shortcut', z.object({ path: z.string() }), {}),
  });

export function useMigrateV16() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (json: string) =>
      api.post(
        '/api/migration/v16-params',
        z.object({ settings: z.number(), practitioners: z.number(), rules: z.number(), tariffs: z.number() }),
        { json },
      ),
    onSuccess: () => qc.invalidateQueries(),
  });
}

/** Après un import (le serveur lance le contrôle) : rafraîchit le contrôle et l'historique. */
export function useAfterImport() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: keys.control });
    void qc.invalidateQueries({ queryKey: keys.history });
    void qc.invalidateQueries({ queryKey: importKeys.current });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
