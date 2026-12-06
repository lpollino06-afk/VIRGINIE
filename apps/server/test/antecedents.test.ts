import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  AntecedentImportResult,
  AntecedentsView,
  CentreView,
  ControlView,
  PatientAntecedentView,
  RuleView,
} from '@cfs/shared';
import { createTestApp, HOST, type TestApp } from './helpers.js';

// Données FICTIVES (dossiers 9001, 9002).
const ANTECEDENTS = [
  'N° dossier patient;Date;Catégorie;Antécédent;Dents',
  '9001;10/03/2026;Dentaire;Extraction;36',
  '9001;01/02/2026;Médical;ALD diabète;',
  '9002;15/05/2026;Médical;Hypertension;',
  ';15/05/2026;Médical;Sans dossier;',
].join('\r\n');
const FACTURATION = [
  'Date Acte;Praticien;N° dossier patient;Code Acte;Dents;Honoraire facturé',
  '04/12/2026;Dr A;9001;HBMD038;36;68,12',
  '04/12/2026;Dr A;9002;HBMD038;16;68,12',
].join('\r\n');

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp({ seeds: true });
});
afterEach(() => t.close());

const headers = (centre?: number) => ({ ...HOST, ...(centre ? { 'x-cfs-centre': String(centre) } : {}) });
const send = (url: string, file: string, text: string, centre?: number) =>
  t.app.inject({
    method: 'POST',
    url,
    headers: { ...headers(centre), 'content-type': 'application/octet-stream', 'x-file-name': file },
    payload: Buffer.from(text, 'utf8'),
  });
const get = <T>(url: string, centre?: number) =>
  t.app.inject({ method: 'GET', url, headers: headers(centre) }).then((r) => r.json<T>());

describe('import des antécédents', () => {
  it('ajoute les lignes, ignore les doublons et les lignes sans dossier', async () => {
    const first = (
      await send('/api/antecedents', 'antecedents.csv', ANTECEDENTS)
    ).json<AntecedentImportResult>();
    expect(first).toMatchObject({ rows: 4, added: 3, duplicates: 0, invalid: 1, missing: [] });

    // Import régulier : le même contenu plus une ligne nouvelle → seule la nouvelle est ajoutée.
    const next = (
      await send('/api/antecedents', 'maj.csv', `${ANTECEDENTS}\r\n9002;01/12/2026;Médical;Grossesse;`)
    ).json<AntecedentImportResult>();
    expect(next).toMatchObject({ rows: 5, added: 1, duplicates: 3, invalid: 1 });

    const view = await get<AntecedentsView>('/api/antecedents');
    expect(view).toMatchObject({ entries: 4, patients: 2 });
    expect(view.imports.map((i) => i.added)).toEqual([1, 3]);
    expect(view.lastFile?.fields.find((f) => f.key === 'libelle')?.header).toBe('Antécédent');

    const p = await get<PatientAntecedentView[]>('/api/patients/9001/antecedents');
    expect(p.map((a) => a.label)).toEqual(['Extraction', 'ALD diabète']);
  });

  it('colonnes non reconnues : correction manuelle puis nouvelle lecture du fichier', async () => {
    const text = 'Num;Quand;Texte\r\n9001;10/03/2026;Extraction 36\r\n';
    const r = (await send('/api/antecedents', 'autre.csv', text)).json<AntecedentImportResult>();
    expect(r.missing).toEqual(['N° dossier patient', 'Type, libellé ou code']);
    expect(r.added).toBe(0);

    const put = await t.app.inject({
      method: 'PUT',
      url: '/api/antecedents/mapping',
      headers: HOST,
      payload: { patient: 'Num', date: 'Quand', libelle: 'Texte' },
    });
    expect(put.json<{ result: AntecedentImportResult }>().result).toMatchObject({ added: 1, missing: [] });
    const view = await get<AntecedentsView>('/api/antecedents');
    expect(view.lastFile?.fields.find((f) => f.key === 'patient')).toMatchObject({
      header: 'Num',
      manual: true,
    });
  });

  it('refuse un fichier d’un autre format', async () => {
    const r = await send('/api/antecedents', 'dossier.pdf', '%PDF');
    expect(r.statusCode).toBe(422);
  });

  it('retrait d’un import et vidage protégé', async () => {
    const r = (await send('/api/antecedents', 'a.csv', ANTECEDENTS)).json<AntecedentImportResult>();
    await t.app.inject({ method: 'DELETE', url: `/api/antecedents/imports/${r.importId}`, headers: HOST });
    expect((await get<AntecedentsView>('/api/antecedents')).entries).toBe(0);

    await send('/api/antecedents', 'a.csv', ANTECEDENTS);
    const refused = await t.app.inject({ method: 'DELETE', url: '/api/antecedents', headers: HOST });
    expect(refused.statusCode).toBe(400);
    const ok = await t.app.inject({ method: 'DELETE', url: '/api/antecedents?confirm=VIDER', headers: HOST });
    expect(ok.json()).toEqual({ removed: 3 });
  });
});

describe('contrôle avec les antécédents', () => {
  it('signale l’acte sur une dent extraite (AT1) et l’antécédent à vérifier (AT2)', async () => {
    await send('/api/antecedents', 'antecedents.csv', ANTECEDENTS);
    await send('/api/imports', 'jour.csv', FACTURATION);
    const v = await get<ControlView>('/api/controls/current');
    const issues = v.groups.flatMap((g) => g.issues.map((i) => ({ ...i, patient: g.patientId })));
    const at1 = issues.filter((i) => i.ruleId === 'AT1');
    expect(at1).toHaveLength(1);
    expect(at1[0]).toMatchObject({ patient: '9001', severity: 'alerte', category: 'Antécédents' });
    expect(at1[0]!.message).toContain('dent 36 : dent notée absente au dossier patient le 10/03/2026');
    const at2 = issues.filter((i) => i.ruleId === 'AT2');
    expect(at2.map((i) => i.patient)).toEqual(['9001']); // « Hypertension » n'est pas dans la liste
    expect(at2[0]!.message).toContain('« Médical : ALD diabète »');
  });

  it('les mots recherchés se règlent par centre', async () => {
    await send('/api/antecedents', 'antecedents.csv', ANTECEDENTS);
    await t.app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers: HOST,
      payload: { antecedentsAVerifier: 'hypertension' },
    });
    await send('/api/imports', 'jour.csv', FACTURATION);
    const v = await get<ControlView>('/api/controls/current');
    const at2 = v.groups.filter((g) => g.issues.some((i) => i.ruleId === 'AT2')).map((g) => g.patientId);
    expect(at2).toEqual(['9002']);
  });

  it('les antécédents sont propres à chaque centre', async () => {
    const b = (
      await t.app.inject({
        method: 'POST',
        url: '/api/centres',
        headers: HOST,
        payload: { name: 'Centre B' },
      })
    ).json<CentreView>().id;
    await send('/api/antecedents', 'antecedents.csv', ANTECEDENTS, 1);
    expect((await get<AntecedentsView>('/api/antecedents', b)).entries).toBe(0);
    await send('/api/imports', 'jour.csv', FACTURATION, b);
    const v = await get<ControlView>('/api/controls/current', b);
    expect(v.groups.flatMap((g) => g.issues).some((i) => i.category === 'Antécédents')).toBe(false);
  });

  it('les deux règles figurent au catalogue, réglables comme les autres', async () => {
    const rules = await get<RuleView[]>('/api/rules');
    expect(rules.filter((r) => r.category === 'Antécédents').map((r) => r.id)).toEqual(['AT1', 'AT2']);
  });
});
