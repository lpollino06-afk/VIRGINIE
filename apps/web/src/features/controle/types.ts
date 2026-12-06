/**
 * Types de l'écran Contrôle du jour (alimenté par l'API : résultat réel du moteur).
 */
export type {
  ControlActeView as ControlActe,
  ControlGroupView as ControlGroup,
  ControlIssueView as ControlIssue,
  ControlSummaryView as ControlSummary,
} from '@cfs/shared';

export type Severity = 'bloq' | 'alerte' | 'info';
export type GroupBy = 'patient' | 'facture';

export const SEVERITY_ORDER: Record<Severity, number> = { bloq: 0, alerte: 1, info: 2 };
