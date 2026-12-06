/**
 * Incompatibilités tirées des notes de facturation de la CCAM (legacy `buildInc`) :
 * phrases du type « ne peut pas être facturé avec HBQK002 » ou « … avec les actes du
 * sous-paragraphe 07.01.04.01 ». Une phrase avec exception ou condition (« sauf », « même dent »,
 * « lorsque »…) donne une alerte (IC2) plutôt qu'un blocage (IC1).
 */
import type { CcamEntry } from './refs.js';

export interface IncompatRule {
  codes: string[];
  sps: string[];
  cond: boolean;
  txt: string;
}

const NEG =
  /ne (?:peut|peuvent|doit|doivent) (?:pas |plus )?(?:être |se |s[’'])?(?:factur|cod|associ|cumul|tarif)|non cumulable|n[’']est pas (?:facturable|cumulable)|pas facturable|ne se cumule|ne sont pas (?:facturables|cumulables)|incompatible/i;
const EXC = /(?:à l[’']exception|\bsauf\b|\bexcepté\b|\bhormis\b)/i;
const COND =
  /\bm[êe]me (?:membre|dent|côté|site|séance|œil|oeil|organe|sextant|arcade|vaisseau|segment|lésion)|\blors\b|\ben cas\b|\bsi |\bquand\b|\blorsque\b/i;
const CODE = /\b[A-Z]{4}\d{3}\b/g;
const SP = /(?:sous-paragraphe|paragraphe|subdivision)s? ((?:\d{2}\.){2,4}\d{2})/gi;

const cache = new WeakMap<Map<string, CcamEntry>, Record<string, IncompatRule[]>>();

export function buildIncompatibilities(ccam: Map<string, CcamEntry> | null): Record<string, IncompatRule[]> {
  if (!ccam) return {};
  const hit = cache.get(ccam);
  if (hit) return hit;
  const inc: Record<string, IncompatRule[]> = {};
  for (const [k, entry] of ccam) {
    const no = String(entry.notes || '').replace(/\n/g, ' ');
    if (!no || !NEG.test(no)) continue;
    for (const sg of no.split(/\s\|\s|\s-\s|(?<=\.)\s+(?=[A-Z])|\s{3,}/)) {
      const m = NEG.exec(sg);
      if (!m) continue;
      const t = sg.slice(m.index);
      const e = EXC.exec(t);
      const main = sg.slice(0, m.index) + (e ? t.slice(0, e.index) : t);
      const codes = [...new Set(main.match(CODE) ?? [])].filter((x) => x !== k && ccam.has(x));
      const sps = [...main.matchAll(SP)].map((x) => x[1]!);
      if (!codes.length && !sps.length) continue;
      (inc[k] ??= []).push({
        codes,
        sps,
        cond: !!(e || COND.test(t)),
        txt: sg
          .trim()
          .replace(/^Facturation\s*:\s*/i, '')
          .slice(0, 180),
      });
    }
  }
  cache.set(ccam, inc);
  return inc;
}
