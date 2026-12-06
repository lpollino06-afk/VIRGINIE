/**
 * Hooks des référentiels (écran Nomenclatures).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  c2sOdfRowSchema,
  c2sRowSchema,
  ccamCodeSchema,
  ccamImportResultSchema,
  hlfRowSchema,
  ngapCodeSchema,
  refVersionSchema,
  searchResultSchema,
  tariffRowSchema,
  type TariffInput,
} from '@cfs/shared';
import { api } from './client';

export const useRefVersions = () =>
  useQuery({
    queryKey: ['ref', 'versions'],
    queryFn: () => api.get('/api/ref/versions', z.array(refVersionSchema)),
  });

export const useCcamSearch = (q: string) =>
  useQuery({
    queryKey: ['ref', 'ccam', q],
    queryFn: () =>
      api.get(`/api/ref/ccam?limit=150&q=${encodeURIComponent(q)}`, searchResultSchema(ccamCodeSchema)),
    placeholderData: keepPreviousData,
  });

export const useNgapSearch = (q: string) =>
  useQuery({
    queryKey: ['ref', 'ngap', q],
    queryFn: () =>
      api.get(`/api/ref/ngap?limit=300&q=${encodeURIComponent(q)}`, searchResultSchema(ngapCodeSchema)),
    placeholderData: keepPreviousData,
  });

const tariffList = z.array(tariffRowSchema);
export const useTariffs = () =>
  useQuery({ queryKey: ['ref', 'tarifs'], queryFn: () => api.get('/api/ref/tarifs-ngap', tariffList) });

export function useAddTariff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (t: TariffInput) => api.post('/api/ref/tarifs-ngap', tariffList, t),
    onSuccess: (data) => qc.setQueryData(['ref', 'tarifs'], data),
  });
}

export function useDeleteTariff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ code, date }: { code: string; date: string }) =>
      api.del(`/api/ref/tarifs-ngap/${encodeURIComponent(code)}/${date}`, tariffList),
    onSuccess: (data) => qc.setQueryData(['ref', 'tarifs'], data),
  });
}

export const useHlf = () =>
  useQuery({ queryKey: ['ref', 'hlf'], queryFn: () => api.get('/api/ref/hlf', z.array(hlfRowSchema)) });
export const useC2s = () =>
  useQuery({ queryKey: ['ref', 'c2s'], queryFn: () => api.get('/api/ref/c2s', z.array(c2sRowSchema)) });
export const useC2sOdf = () =>
  useQuery({
    queryKey: ['ref', 'c2s-odf'],
    queryFn: () => api.get('/api/ref/c2s-odf', z.array(c2sOdfRowSchema)),
  });

export function useImportCcam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => api.upload('/api/ref/ccam/import', file, ccamImportResultSchema),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ref'] }),
  });
}
