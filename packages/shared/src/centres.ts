/**
 * Centres suivis et écran d'accueil (suivi des extracts du jour).
 */
import { z } from 'zod';
import type { ExtractSlot } from './imports.js';

/** En-tête HTTP qui désigne le centre concerné par une requête (ou paramètre `?centre=`). */
export const CENTRE_HEADER = 'x-cfs-centre';

export interface CentreView {
  id: number;
  name: string;
}
export const centresSchema = z.custom<CentreView[]>((v) => Array.isArray(v));
export const centreViewSchema = z.custom<CentreView>((v) => typeof v === 'object' && v !== null && 'id' in v);

export const centreInputSchema = z.object({
  name: z.string().trim().min(1, 'nom du centre obligatoire').max(120),
});

/** Résultat d'un créneau du jour pour un centre (null si l'extract n'a pas été fait). */
export interface SlotStatusView {
  /** Heure du contrôle (horodatage ISO). */
  at: string;
  fileName: string;
  rows: number;
  blockingLines: number;
  alertLines: number;
}

export interface DashboardCentreView {
  id: number;
  name: string;
  slots: Record<ExtractSlot, SlotStatusView | null>;
}

export interface DashboardView {
  /** Jour affiché (AAAA-MM-JJ, heure locale du poste). */
  date: string;
  centres: DashboardCentreView[];
}
export const dashboardSchema = z.custom<DashboardView>(
  (v) => typeof v === 'object' && v !== null && 'centres' in v,
);
