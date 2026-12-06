/**
 * Contrôle d'un export : exécution du moteur (référentiels + historique + configuration),
 * vue par séance pour l'écran, suivi des points (vu / corrigé / justifié), versement dans
 * l'historique, rapport automatique, exports CSV et Excel.
 *
 * Un service par centre (contrôle courant, suivi des points, paramètres et règles du centre).
 * Aucune règle métier ici : tout vient de @cfs/engine.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import {
  demoHistory,
  demoRows,
  formatFr,
  historyChanges,
  normalizeRows,
  num,
  RULES_BY_ID,
  runControl,
  type Acte,
  type Antecedent,
  type HistAct,
  type Row,
  type RunIssue,
  type RunResult,
} from '@cfs/engine';
import {
  mapColumns,
  type ControlGroupView,
  type ControlIssueView,
  type ControlSummaryView,
  type ControlView,
  type ExtractSlot,
  type FieldKey,
  type IssueStatus,
  type Severity,
} from '@cfs/shared';
import type { AppPaths } from '../config.js';
import type { Database } from '../db/database.js';
import type { RefsProvider } from './engineRefs.js';
import type { AntecedentRepo } from './antecedentRepo.js';
import type { HistoryRepo } from './historyRepo.js';
import type { ImportService } from './import/importService.js';
import type { Logger } from './logger.js';
import { ruleOverrides, runParams } from './configService.js';
import { getSettings } from './settings.js';

interface CurrentControl {
  view: ControlView;
  issues: RunIssue[];
}

const SEV_LABEL: Record<Severity, string> = { bloq: 'Bloquant', alerte: 'Alerte', info: 'Info' };
const STATUS_LABEL: Record<IssueStatus, string> = { vu: 'Vu', corrige: 'Corrigé', justifie: 'Justifié' };
const stamp = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
/** Montants des messages au format français (« 193.50 € » → « 193,50 € »). */
export const frenchify = (msg: string): string => msg.replace(/(\d)\.(\d{2})(?= €)/g, '$1,$2');

export class ControlService {
  private current: CurrentControl | null = null;

  constructor(
    private readonly deps: {
      db: Database;
      imports: ImportService;
      refs: RefsProvider;
      history: HistoryRepo;
      antecedents: AntecedentRepo;
      logger: Logger;
      paths: AppPaths;
    },
    readonly centreId: number,
  ) {}

  /** Contrôle de l'import courant (ou de l'import donné). */
  runImport(importId?: string, opts: { auto?: boolean } = {}): ControlView {
    const input = this.deps.imports.controlInput(importId);
    if (!input) throw new Error('Aucun export importé : importez d’abord un fichier.');
    const settings = getSettings(this.deps.db, this.centreId);
    const patients = [...new Set(input.actes.map((a) => a.patient).filter(Boolean))];
    const history = this.deps.history.forPatients(patients);
    const antecedents = this.deps.antecedents.forPatients(patients);
    const result = this.execute(input.actes, input.columns, history, antecedents);

    // Versement dans l'historique (comme le legacy, après le contrôle).
    let historyAdded = 0;
    if (settings.historyAutoAdd) {
      const changes = historyChanges(result.allRows, input.fileName, true);
      historyAdded = this.deps.history.apply(changes.ops, input.dbImportId).added;
      this.deps.history.markImported(input.dbImportId);
    }

    const view = this.buildView(result, { fileName: input.fileName, demo: false, historyAdded });
    this.recordRun(view, input.dbImportId, input.slot);
    if (settings.autoReport) view.summary.reportFile = this.safeSaveReport(view, result.issues);
    this.current = { view, issues: result.issues };
    this.deps.logger.info(
      `Contrôle${opts.auto ? ' automatique' : ''} : ${view.summary.rows} lignes, ${view.summary.counts.bloq} bloquants, ${view.summary.counts.alerte} alertes, ${view.summary.durationMs} ms`,
    );
    return this.withStatuses(view);
  }

  /** Exemple fictif (rien n'est enregistré). */
  runDemo(today = new Date().toISOString().slice(0, 10)): ControlView {
    const { headers, rows } = demoRows(today);
    const mapping = mapColumns(headers);
    const runParamsValue = runParams(this.deps.db, this.centreId);
    const actes = normalizeRows(rows, { mapping, specialties: runParamsValue.specialties });
    const result = this.execute(actes, new Set(Object.keys(mapping) as FieldKey[]), demoHistory(today));
    const view = this.buildView(result, {
      fileName: 'Exemple fictif (démonstration)',
      demo: true,
      historyAdded: 0,
    });
    this.current = { view, issues: result.issues };
    return this.withStatuses(view);
  }

  getCurrent(): ControlView | null {
    return this.current ? this.withStatuses(this.current.view) : null;
  }

  private execute(
    actes: Acte[],
    columns: Set<FieldKey>,
    history: HistAct[],
    antecedents: Antecedent[] = [],
  ): RunResult {
    return runControl({
      actes,
      history,
      antecedents,
      columns,
      params: runParams(this.deps.db, this.centreId),
      refs: this.deps.refs.get(),
      overrides: ruleOverrides(this.deps.db, this.centreId),
    });
  }

  // --- Vue par séance -------------------------------------------------------------------------

  private buildView(
    result: RunResult,
    meta: { fileName: string; demo: boolean; historyAdded: number },
  ): ControlView {
    const issueViews = new Map<string, ControlIssueView[]>();
    for (const i of result.issues) {
      const k = `${i.patient}|${i.date ?? ''}|${i.practitioner}`;
      const list = issueViews.get(k) ?? issueViews.set(k, []).get(k)!;
      list.push({
        key: i.key,
        ruleId: i.ruleId,
        category: i.category,
        severity: i.severity,
        label: i.label,
        source: i.source,
        message: frenchify(i.message),
        line: i.line,
        status: null,
        comment: '',
      });
    }

    const groups = new Map<string, Row[]>();
    for (const r of result.allRows) (groups.get(r.key) ?? groups.set(r.key, []).get(r.key)!).push(r);
    const groupViews: ControlGroupView[] = [...groups.entries()].map(([key, rows]) => {
      const r0 = rows[0]!;
      return {
        key,
        patientId: r0.patient,
        patientName: r0.nom,
        age: r0.age,
        date: r0.D,
        practitioner: r0.praticien,
        specialty: r0.spe,
        invoices: [...new Set(rows.map((x) => x.numFact).filter(Boolean))],
        actes: rows.map((x) => ({
          line: x.line,
          code: x.code,
          coef: x.coef,
          dent: x.dent,
          modifiers: x.mods.join(''),
          amount: num(x.montant),
          invoice: x.numFact,
          avoir: x.avoir,
          cancel: x.cancel,
        })),
        issues: issueViews.get(key) ?? [],
      };
    });

    const rows = result.rows;
    const lines = (sev: Severity) =>
      new Set(result.issues.filter((i) => i.severity === sev).map((i) => i.line));
    const blocking = lines('bloq');
    const alertLines = [...lines('alerte')].filter((l) => !blocking.has(l));
    const counts: Record<Severity, number> = { bloq: 0, alerte: 0, info: 0 };
    for (const i of result.issues) counts[i.severity]++;
    const dates = rows
      .map((r) => r.D)
      .filter((d): d is string => !!d)
      .sort();
    const amount = (rs: Row[]) => rs.reduce((s, r) => s + (num(r.montant) || 0), 0);

    const summary: ControlSummaryView = {
      id: randomUUID(),
      fileName: meta.fileName,
      demo: meta.demo,
      createdAt: new Date().toISOString(),
      rows: rows.length,
      patients: new Set(rows.map((r) => r.patient).filter(Boolean)).size,
      invoices: new Set(rows.map((r) => r.numFact).filter(Boolean)).size,
      practitioners: [...new Set(rows.map((r) => r.praticien).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, 'fr'),
      ),
      neutralized: result.neutralized,
      durationMs: result.durationMs,
      historyActs: result.historyActs,
      historyPatients: result.historyPatients,
      historyAdded: meta.historyAdded,
      counts,
      blockingLines: blocking.size,
      alertLines: alertLines.length,
      totalAmount: Math.round(amount(rows) * 100) / 100,
      blockedAmount: Math.round(amount(rows.filter((r) => blocking.has(r.line))) * 100) / 100,
      period: { start: dates[0] ?? null, end: dates.at(-1) ?? null },
      skipped: result.skipped.map((s) => ({
        ruleId: s.ruleId,
        label: RULES_BY_ID.get(s.ruleId)?.label ?? s.ruleId,
        missing: s.missing,
      })),
      reportFile: null,
    };
    return { summary, groups: groupViews };
  }

  // --- Suivi des points -----------------------------------------------------------------------

  private statuses(keys: string[]): Map<string, { status: IssueStatus; comment: string }> {
    const out = new Map<string, { status: IssueStatus; comment: string }>();
    for (let i = 0; i < keys.length; i += 500) {
      const chunk = keys.slice(i, i + 500);
      const rows = this.deps.db
        .prepare(
          `SELECT issue_key, status, comment FROM issue_status WHERE centre_id = ? AND issue_key IN (${chunk.map(() => '?').join(',')})`,
        )
        .all(this.centreId, ...chunk) as { issue_key: string; status: IssueStatus; comment: string }[];
      for (const r of rows) out.set(r.issue_key, { status: r.status, comment: r.comment });
    }
    return out;
  }

  private withStatuses(view: ControlView): ControlView {
    const st = this.statuses(view.groups.flatMap((g) => g.issues.map((i) => i.key)));
    return {
      summary: view.summary,
      groups: view.groups.map((g) => ({
        ...g,
        issues: g.issues.map((i) => ({
          ...i,
          status: st.get(i.key)?.status ?? null,
          comment: st.get(i.key)?.comment ?? '',
        })),
      })),
    };
  }

  setStatus(key: string, status: IssueStatus | null, comment: string): void {
    if (status === null && !comment.trim()) {
      this.deps.db
        .prepare('DELETE FROM issue_status WHERE centre_id = ? AND issue_key = ?')
        .run(this.centreId, key);
      return;
    }
    this.deps.db
      .prepare(
        `INSERT INTO issue_status (centre_id, issue_key, status, comment, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT (centre_id, issue_key) DO UPDATE SET status = excluded.status, comment = excluded.comment, updated_at = excluded.updated_at`,
      )
      .run(this.centreId, key, status ?? 'vu', comment.trim());
  }

  // --- Exports --------------------------------------------------------------------------------

  /** Tableau des points (une ligne par point), commun au CSV, à l'Excel et au rapport. */
  table(): string[][] {
    const cur = this.getCurrent();
    if (!cur) throw new Error('Aucun contrôle à exporter.');
    const header = [
      'Ligne',
      'Dossier',
      'Patient',
      'Date des soins',
      'Praticien',
      'Code',
      'Gravité',
      'Catégorie',
      'Contrôle',
      'Détail',
      'Référence',
      'Règle',
      'Suivi',
      'Commentaire',
    ];
    const rows: string[][] = [];
    for (const g of cur.groups) {
      for (const i of g.issues) {
        const acte = g.actes.find((a) => a.line === i.line);
        rows.push([
          String(i.line),
          g.patientId,
          g.patientName,
          formatFr(g.date),
          g.practitioner,
          acte?.code ?? '',
          SEV_LABEL[i.severity],
          i.category,
          i.label,
          i.message,
          i.source,
          i.ruleId,
          i.status ? STATUS_LABEL[i.status] : '',
          i.comment,
        ]);
      }
    }
    rows.sort((a, b) => Number(a[0]) - Number(b[0]));
    return [header, ...rows];
  }

  csv(): string {
    const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
    return (
      '﻿' +
      this.table()
        .map((r) => r.map(q).join(';'))
        .join('\r\n') +
      '\r\n'
    );
  }

  xlsx(): Buffer {
    const cur = this.getCurrent()!;
    const s = cur.summary;
    const wb = XLSX.utils.book_new();
    const points = XLSX.utils.aoa_to_sheet(this.table());
    points['!cols'] = [6, 12, 22, 12, 18, 10, 10, 14, 50, 60, 40, 6, 10, 30].map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, points, 'Points de contrôle');
    const synth = XLSX.utils.aoa_to_sheet([
      ['Contrôle facturation santé'],
      ['Fichier', s.fileName],
      ['Contrôlé le', new Date(s.createdAt).toLocaleString('fr-FR')],
      ['Actes contrôlés', s.rows],
      ['Patients', s.patients],
      ['Lignes bloquantes', s.blockingLines],
      ['Points bloquants', s.counts.bloq],
      ['Alertes', s.counts.alerte],
      ['Informations', s.counts.info],
      ['Montant facturé (€)', s.totalAmount],
      ['Montant bloqué (€)', s.blockedAmount],
      ['Actes antérieurs pris en compte', s.historyActs],
    ]);
    synth['!cols'] = [{ wch: 32 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, synth, 'Synthèse');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  /** Dossier des rapports du centre (par défaut : rapports\<nom du centre> du dossier de données). */
  reportsDir(): string {
    const s = getSettings(this.deps.db, this.centreId);
    // Nom de dossier Windows valide : caractères interdits et de contrôle remplacés, sans point final.
    const safe = Array.from(s.centreName, (ch) =>
      ch.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(ch) ? '_' : ch,
    )
      .join('')
      .trim()
      .replace(/[. ]+$/, '');
    const folder = safe || `centre-${this.centreId}`;
    return s.reportsDir.trim() || join(this.deps.paths.reportsDir, folder);
  }

  /** Enregistre le rapport CSV dans le dossier des rapports ; renvoie le chemin. */
  saveReport(): string {
    const dir = this.reportsDir();
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `Controle facturation ${stamp()}.csv`);
    writeFileSync(file, this.csv(), 'utf8');
    return file;
  }

  private safeSaveReport(view: ControlView, _issues: RunIssue[]): string | null {
    this.current = { view, issues: _issues };
    try {
      return this.saveReport();
    } catch (err) {
      this.deps.logger.error('Rapport automatique impossible', err);
      return null;
    }
  }

  private recordRun(view: ControlView, importId: number, slot: ExtractSlot | null): void {
    const s = view.summary;
    this.deps.db
      .prepare(
        `INSERT INTO runs (centre_id, slot, blocking_lines, alert_lines, import_id, file_name, row_count, patient_count,
           invoice_count, bloq_count, alerte_count, info_count, duration_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        this.centreId,
        slot,
        s.blockingLines,
        s.alertLines,
        importId,
        s.fileName,
        s.rows,
        s.patients,
        s.invoices,
        s.counts.bloq,
        s.counts.alerte,
        s.counts.info,
        s.durationMs,
      );
  }
}
