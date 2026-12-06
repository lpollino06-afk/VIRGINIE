# Analyse du legacy v1.6 — `legacy/controle-facturation.html`

> Livrable de la **phase 0**. Ce document décrit le fonctionnement exact du prototype pour le porter sans perte.
> Il sert de cahier de portage : chaque règle y est décrite (déclencheur, données, cas limites, ambiguïtés).
> Les points qui semblent faux ou discutables sont **seulement signalés** ici ; ils sont détaillés dans
> `docs/QUESTIONS-METIER.md` (référence `Qn`). Le comportement legacy est conservé tant qu'ils ne sont pas tranchés.

---

## 1. Vue d'ensemble du fichier

| Lignes | Contenu |
|---|---|
| 1–214 | HTML + CSS (7 onglets : Contrôle, Vérifier un acte, Données importées, Nomenclatures, Historique patients, Règles appliquées, Paramètres) |
| 216 | `<script id="ngapData">` : **NGAP version 16/11/2026** en JSON — 253 actes `{lc, alt, coef, ap, lib, sect}` et 99 lettres clés `{lc, lib}` |
| 217 | SheetJS 0.18.5 chargé depuis **cdnjs** (requête sortante à supprimer) ; ligne 8–9 : Google Fonts (idem) |
| 220–363 | Utilitaires, alias de colonnes `F`, paramètres `DEF`, référentiels codés en dur |
| 322 | `MEMO2026` : plafonds HLF 2026 (`hlf`, 127 codes `[panier, plafond]`) et tarifs C2S (`c2s`, `[codification, tarif de responsabilité, tarif maximum]`) |
| 365–528 | Table `R` : **163 règles** `id: [catégorie, gravité, libellé, source]` — identique à `docs/catalogue-regles.json` (vérifié : mêmes id, mêmes 22 règles désactivées) |
| 530–567 | Historique patient (IndexedDB `cfs-historique`), `prep()` |
| 569–574 | `pairs()` : factures / avoirs |
| 577–579 | `rateOf()` : déduction du taux d'association |
| 580–795 | **`run()`** : toutes les règles |
| 799 | `DEFOFF` : règles désactivées par défaut |
| 801–823 | Rendu (KPI, filtres, liste par séance, données, règles) |
| 826–883 | Chargement, mapping des colonnes, lecture CSV/Excel, import CCAM (`ccamFrom`), recherche |
| 886–920 | Exemple fictif (`demo()`, `demoHist()`) |
| 923–1021 | Navigation, paramètres, copie CSV, intégration bureau (Electron / Claude desktop), historique, Vérifier un acte |

Le fichier `legacy/ccam.json` (CCAM v84 du 31/07/2026, 8 261 codes) est chargé par `fetch('ccam.json')`.
Format compact par code : `[lib, tarif, tarif2, sous-paragraphe, drapeaux, exo, regroupement, modificateurs, gestes complémentaires, notes, type]`
— décodé par `fromEmbedded()` en `{lib, tarif, t2, sp, rsc: drapeaux∋'R', ap: drapeaux∋'A', exo, grp, mods[], gc[], notes, mod}`.

---

## 2. Chaîne de traitement

```
fichier ─► readFile() ─► parseCSV() / SheetJS ─► lignes brutes {en-tête: valeur}
        ─► mapCols()  (en-têtes → champs normalisés via alias F)
        ─► prep()     (une ligne normalisée par ligne de données)
        ─► run()      (pairs() puis règles) ─► issues [{id, r, msg, cat, sev}]
        ─► histAttach() (relance run() avec l'historique, puis enregistre l'export dans l'historique)
```

### 2.1 Lecture (`readFile`, `parseCSV`)
- **Excel** (`.xls`, `.xlsx`) : première feuille, `sheet_to_json({raw: true, defval: ''})`, `cellDates: true` (les dates arrivent en objets `Date`).
- **Texte** : détection d'encodage sur les octets
  - BOM `FF FE` ou plus de 50 octets nuls aux positions impaires dans les 400 premiers octets → UTF-16LE ;
  - BOM `FE FF` → UTF-16BE ;
  - sinon UTF-8, et si le décodage produit un caractère de remplacement `U+FFFD` → **windows-1252**.
- **Séparateur** déterminé sur la 1re ligne : `;` si nb(`;`) ≥ nb(`,`), sinon tabulation si présente, sinon `,`.
  ⚠ Un fichier tabulé sans `;` ni `,` est lu avec `;` (0 ≥ 0) → voir Q1.
- Guillemets RFC 4180 (`""` échappé), CRLF/LF/CR. Lignes entièrement vides ignorées. En-têtes `trim()`.

### 2.2 Mapping des colonnes (`F`, `mapCols`)
- `norm(s)` : décomposition NFD, suppression des diacritiques, minuscules, tout caractère non alphanumérique → `_`, `_` de bord retirés.
  Exemple : `N° dossier patient` → `n_dossier_patient`.
- Les en-têtes sont collectés sur les **50 premières lignes**. Pour chaque champ de `F`, on retient le **premier en-tête (dans l'ordre du fichier)** dont la forme normalisée figure dans la liste d'alias — l'ordre des alias ne donne pas de priorité.
- 48 champs ; 4 indispensables (marqués `1`) : `date`, `praticien`, `patient`, `code`.
- `MAP[champ] = en-tête`. De nombreuses règles ne s'appliquent que si `MAP.x != null` (colonne présente), cf. colonne « Données » plus bas.
- Particularité Veasy : `famille` est alimenté par **« Code comptable »** (alias `code_comptable`), pas par la colonne « Famille » (Q2).

Champs et alias (repris tels quels dans `packages/shared/src/columns.ts`) :

| Champ | Libellé | Alias normalisés |
|---|---|---|
| date* | Date des soins | date_acte, date, date_soins, date_des_soins |
| dateFact | Date de facture | date_de_facture, date_facture |
| heure | Heure | heure, heure_acte |
| praticien* | Praticien | praticien, medecin, dentiste, ps, executant |
| spe | Spécialité | specialite, spe, qualification |
| centre | Centre | centre, site |
| patient* | N° dossier patient | n_dossier_patient, dossier, patient, id_patient, num_dossier, n_dossier |
| nom | Nom patient | nom, nom_patient, patient_nom |
| ddn | Date de naissance | ddn, date_naissance, naissance, date_de_naissance |
| nir | NIR | n_securite_sociale, nir, num_ss, secu, insee, n_ss, numero_ss |
| nature | Nature F/A | nature |
| numFact | N° facture | n_facture, num_facture, numero_facture |
| numAvoir | N° avoir | n_avoir, num_avoir |
| typeFact | Type de facture | type_de_facture, type_facture |
| modeFact | Mode de facture | mode_de_facture, mode_facture |
| amoFin | Fin des droits AMO | fin_droits_amo, droits_amo, amo_fin, fin_amo |
| amc | Mutuelle | nom_amc, mutuelle, amc, complementaire, organisme_amc |
| amcNum | N° adhérent AMC | n_adherent_amc, num_amc, adherent, n_adherent, num_adherent, numero_adherent |
| amcFin | Fin des droits AMC | fin_droits_amc, amc_fin, fin_amc |
| tp | Tiers payant | tiers_payant, tp |
| nomenc | Nomenclature | nomenclature, type_acte |
| code* | Code acte / lettre clé | code_acte, code, acte, lettre_cle, cotation |
| libelle | Libellé | libelle_acte, libelle |
| coef | Coefficient | coefficient_lettre_cle, coef, coefficient |
| prixU | Prix unitaire | prix_unitaire |
| dent | Dents | dents, dent, localisation, numero_dent |
| modif | Modificateurs | modificateurs, modif, modificateur |
| assoc | Code association | association, code_association, assoc |
| montant | Montant facturé | honoraire_facture, montant, honoraires, montant_facture, total |
| base | Base de remboursement | brss_facture, base, base_remboursement, br, brss |
| depass | Dépassement | depassement |
| motifDep | Motif de dépassement | motif_de_depassement |
| nr | Non remboursable | nr |
| famille | Famille | code_comptable, famille_acte |
| pAmo / pAmc / pPat | Parts | part_ro, part_amo / part_rc, part_amc / part_patient, reste_a_charge, rac |
| ap | Date accord préalable | date_ap, accord_prealable, date_accord |
| debutOdf | Début ODF | debut_odf, debut_traitement, date_debut_odf |
| semestre | N° semestre ODF | semestre, semestre_odf |
| denture | Denture | denture |
| chir | Pré-chirurgie | pre_chirurgie, chirurgie_orthognatique, chir |
| devis / consent / cr | Devis / consentement / compte rendu | devis, devis_signe / consentement, consent / compte_rendu, cr |
| regule / handicap / just | SAS-15 / AEEH-PCH / justification | regule, urgence_regulee, sas / handicap, aeeh, pch / justification, justif |

Sur l'en-tête Veasy réel (`docs/veasy-entete-colonnes.txt`), 28 champs sur 48 sont reconnus. **Absents de Veasy** : heure, spécialité, nom, fin de droits AMO/AMC, tiers payant, nomenclature, modificateurs, code association, accord préalable, début ODF, semestre, denture, pré-chirurgie, devis, consentement, compte rendu, régulation, handicap, justification. Les règles qui en dépendent sont donc muettes ou en mode « à vérifier » sur un export Veasy.

### 2.3 Normalisation d'une ligne (`prep`)
Pour chaque ligne brute d'index `i` (0-based) :
- `o.i = i + 1` : **numéro de ligne de données** (la ligne du fichier est `o.i + 1` à cause de l'en-tête).
- Tous les champs de `F` : `String(valeur).trim()` (une date Excel devient la chaîne `Date.toString()`, mais `D`, `B`, `F` sont reparsés depuis la valeur brute).
- `D` = date des soins, `B` = date de naissance, `F` = date de facture, via `pd()` :
  - `JJ/MM/AA(AA)` avec séparateurs `/ . -` (année à 2 chiffres : > 50 → 19xx, sinon 20xx) ;
  - `AAAA-MM-JJ` ;
  - entier à 5 chiffres = numéro de série Excel (base 30/12/1899) ;
  - objet `Date` → tronqué au jour local.
- `code` : majuscules, espaces retirés. `spe` : majuscules ; si vide, reprise de `P.spe[praticien]` (paramètres).
- `nomenc` : valeur de la colonne en majuscules, sinon `CCAM` si le code a la forme `AAAA999`, sinon `NGAP`.
- `mods` : si la valeur contient un séparateur (espace , ; + /), découpage ; sinon **un caractère = un modificateur** (`N9` → `N`, `9`).
- `dl` (liste des dents) : découpage sur espaces , ; / -, un chiffre seul est complété (`3` → `03`).
- `avoir` : nature commençant par `A` **ou** montant négatif.
- `semestre` : si absent, extrait du libellé (`semestre 3`) sauf si le libellé contient « demi ».
- `age` : âge en années révolues à la date des soins.
- `coefN` : coefficient numérique en **valeur absolue** (les avoirs ont des coefficients négatifs).
- `key` = `patient | JJ/MM/AAAA | praticien` → **la « séance »** (unité de regroupement de la plupart des règles d'association).

### 2.4 Utilitaires métier
| Fonction | Rôle | Point d'attention pour le portage |
|---|---|---|
| `num(v)` | nombre FR (`1 234,56`) | espaces supprimés, **première** virgule → point ; `parseFloat` (tolère un suffixe « € ») |
| `yes(v)` | O/oui/y/yes/1/x/vrai/true | insensible à la casse |
| `age(b,d)` | âge révolu | calcul calendaire |
| `days(a,b)` | écart en jours | `Math.round` sur millisecondes → robuste aux changements d'heure |
| `ouvres(a,b)` | jours ouvrés entre a (exclu) et b (inclus) | samedi/dimanche + fériés métropole (fixes + lundi de Pâques, Ascension, lundi de Pentecôte), plafonné à 400 |
| `isoWeek(d)` | semaine ISO `AAAA-S` | clé de regroupement hebdomadaire |
| `nirOk(n)` | NIR 15 caractères, clé 97 | Corse 2A→19, 2B→18 ; mois 01–12 ou 20–99 accepté |
| `validDent(d)` | ISO 3950 | `00,01,02,03–08,10,20,30,40,11–48,51–85` |
| `maxi(d)` / `mand(d)` | dent ou zone maxillaire / mandibulaire | utilisé par DA1/DA2 (deux arcades) |
| `ferie(d)` | jours fériés | sans Alsace-Moselle ni DROM |

### 2.5 Avoirs (`pairs`) — règles F1, F2, F3
- Index des factures par `numFact|code|patient` et par `patient|code`.
- Pour chaque avoir : on cherche la **première facture non encore annulée** de même `numFact|code|patient`.
  - trouvée → facture **et** avoir marqués `cancel` ; **F1** sur la facture ;
  - sinon → l'avoir est marqué `cancel` ; **F2** sur l'avoir.
  - puis, parmi les factures `patient|code` non annulées (hors celle annulée), la première trouvée : si praticien **ou** date différent(e) de l'avoir → **F3** (refacturation).
- Les lignes `cancel` sont exclues de toutes les autres règles (`rows = all.filter(r => !r.cancel)`).

### 2.6 Taux d'association déduit (`rateOf`)
Sert aux règles N14, N19, N13 (montant), IM6–IM9, DA1–DA3, CH1. Pour un code CCAM tarifé :
- montant de référence `b` = base (BRSS) sinon montant facturé ;
- `fix` = somme des modificateurs à montant fixe (`MODFIX`) ; `pc` = somme des pourcentages (`MODPCT`) ;
- candidats : si la ligne porte des modificateurs → `[pc]` seul ; sinon on **devine** un modificateur implicite parmi `0`, `N` (15,7 %), `9` (30 %), `N+9` (45,7 %), `E` (49 %) ;
- pour chaque taux `k` dans l'ordre **1, 0,5, 0,75** et chaque candidat : correspondance si `|b − (t·k + t·p + fix)| < 0,02` ou `|b − (t·(1+p) + fix)·k| < 0,02` ;
- résultat : `k` (taux) et `r.kMod` (modificateurs implicites devinés), ou `null` si rien ne correspond.

### 2.7 Contexte de `run()`
- **Configuration** : `P.ruleOv[id] = {off}` ou `{sev}` ; sinon `DEFOFF` (désactivées par défaut) et gravité de `R`. Appliquée dans `add()` → à reprendre dans `run.ts`, pas dans les règles.
- **Dédoublonnage** (`once`) :
  - règles « patient » `A2, A3, A4, M1, M2, M3, M5, C1` : une seule fois par **séance** (`r.key`) ;
  - `F5` : une seule fois par **n° de facture** (ou par ligne si pas de n°).
  - ⚠ l'ordre d'évaluation détermine la ligne retenue → l'ordre des règles doit être conservé.
- **Forfaits C2S `fdx`** : par séance, le montant des `FDO` est ajouté au premier `TO` 90/180/60 (et marque `fdoOk`) ; les forfaits `FDA/FDC/FDR` sont ajoutés au premier acte dont la codification C2S (`MEMO2026.c2s[code][0]`) correspond, et dont une dent coïncide (ou forfait sans dent).
- **HLF** : plafonds `MEMO2026.hlf`, surchargés par le texte libre `P.hlf` (`CODE=montant`, séparateurs retour ligne `;` `,`).
- **Préfixes paramétrables** (`P.devis`, `P.consent`, `P.radio`, `P.dent`), délai `P.delai` (défaut `8`).
- **Historique** :
  - `CURIDS` = clés `hKey` des lignes du fichier ; `avk` = `numFact|code|patient` des avoirs du fichier ;
  - `HX` = actes d'historique hors `CURIDS` et hors `avk` (l'export du jour déjà enregistré n'est pas compté deux fois) ;
  - `ALLR` = lignes du jour + `HX` dont la clé allégée `patient|date|code|dents|coef` n'existe pas dans le jour.
  - `addL(id, L, i)` / `pick` : l'issue est portée par la **première ligne du jour** (non historique) à partir de l'index `i` de la liste triée.

---

## 3. Règles — description détaillée

Légende **Portée** : L = ligne, S = séance (patient + jour + praticien), PJ = patient + jour (tous praticiens), P = patient (jour + historique), Pr = praticien, Sem = semaine ISO, H = historique.
« Données » : colonnes nécessaires ; *(col)* = la règle ne s'évalue que si la colonne est présente dans l'export.
Les messages exacts sont dans le legacy ; ils seront repris à l'identique (la parité compare id + ligne, mais les messages sont aussi testés).

### 3.1 Facturation (7) — `rules/facturation.ts`

| Id | Grav. / défaut | Portée | Déclencheur exact | Données | Cas limites / ambiguïtés |
|---|---|---|---|---|---|
| F1 | info / **off** | L | Avoir dont la facture `numFact+code+patient` est dans l'extraction : facture et avoir neutralisés | nature ou montant < 0, numFact, code, patient | Un avoir n'annule qu'**une** facture (la première non annulée) ; avoir sans n° de facture → F2 |
| F2 | info / **off** | L | Avoir sans facture correspondante dans l'extraction | idem | L'avoir est quand même neutralisé |
| F3 | alerte | L | Après un avoir, une facture `patient+code` non annulée existe avec praticien **ou** date différents | idem + praticien, date | Prend la **première** facture trouvée ; si elle a le même praticien et la même date, aucune autre n'est testée |
| F4 | bloq | S | Dans la séance, deux lignes de même `code|dents|coef` sur **deux factures différentes** | numFact | Même facture → S6 à la place ; évalué en fin de boucle séance |
| F5 | alerte / **off** | L | `modeFact` contient « dégrad » ou « non sécur » | modeFact | Une fois par facture |
| F6 | alerte / **off** | L | Facture émise plus de `P.delai` **jours ouvrés** après l'acte (pré-filtre : jours calendaires > délai) | dateFact | Un seul seuil (pas de distinction 3 j / 8 j malgré le libellé) — Q3 ; défaut 8 (le `‖30` du code n'est jamais atteint) |
| F7 | bloq / **off** | L | Facture plus de 730 jours après l'acte | dateFact | Exclut F6 pour la même ligne |

### 3.2 Administratif (4, tous **off**) — `rules/administratif.ts`

| Id | Grav. | Portée | Déclencheur | Données | Cas limites |
|---|---|---|---|---|---|
| A1 | bloq | L | date (non parsable), praticien, patient ou code vide | — | Message liste les champs manquants |
| A2 | bloq | L (1×/séance) | *(nir)* NIR vide ou `nirOk` faux | nir | Espaces tolérés |
| A3 | alerte | L (1×/séance) | *(ddn)* naissance absente, ou postérieure à la date des soins | ddn | — |
| A4 | info | L (1×/séance) | *(ddn)* NIR valide mais année (2 chiffres) ≠ année de naissance, ou mois NIR ≤ 12 ≠ mois de naissance | nir, ddn | Mois NIR 20–99 (inconnu) ignoré ; sert à repérer le NIR de l'ouvrant droit |

### 3.3 Mutuelle (13, tous **off**) — `rules/mutuelle.ts`

C2S = nom AMC contenant `C2S` ou `CMU`. `dep` (dépassement) = colonne Dépassement si présente, sinon `montant − base` si les deux existent, sinon 0.
`tp` = colonne tiers payant en majuscules, sinon `AMO+AMC` si part AMC > 0.

| Id | Grav. | Portée | Déclencheur | Données | Cas limites |
|---|---|---|---|---|---|
| M1 | bloq | L (1×/séance) | fin des droits AMO < date des soins | amoFin | — |
| M2 | bloq | L (1×/séance) | `tp` contient AMC et mutuelle vide | amc, pAmc ou tp | — |
| M5 | alerte | L (1×/séance) | `tp` contient AMC, mutuelle renseignée, n° adhérent vide, colonne n° adhérent présente, hors C2S | amcNum | Exclusif de M2 |
| M3 | bloq | L (1×/séance) | `tp` contient AMC et fin des droits AMC < date | amcFin | Évalué même si M2 |
| M4 | alerte | L | Montant présent, au moins une part présente, `|ΣAMO+AMC+patient − montant| > 0,01` | parts | Parts manquantes comptées 0 |
| C1 | bloq | L (1×/séance) | C2S et part patient > 0,009 | pPat | — |
| C8 | alerte | L | C2S, code `FDO` sans TO 90/180/60 dans la séance | — | `fdoOk` calculé avant la boucle |
| C2 | bloq | L | C2S, dépassement > 0,009, code hors table C2S, hors TO avec coefficient C2S, hors FDO, **et pas** ODF/prothèse | dep | Voir `isODForPro` (TO/ORT, famille ORTHO/PROTH/ODF/PFC/IMP, préfixes devis) |
| C3 | info | L | Même condition que C2 mais acte ODF / prothèse | dep | Exclusif de C2 |
| C4 | alerte | L | Dépassement sur `HB[MFGJBQ]…`, `CD`, `CSD`, hors C2S, hors ODF/prothèse, hors NR, **et l'acte n'est pas prothétique** (branche D6/D1 prioritaire) | dep | Chaîne `if / else if` avec D6/D1 puis D8/D7/D2 |
| C5 | bloq | L | C2S, code de la table C2S 2026, montant + forfaits `fdx` > tarif maximum C2S | montant | Table `MEMO2026.c2s` |
| C6 | bloq | L | C2S, TO avec coefficient de `C2SODF`, montant + FDO > maximum ; pour TO 90 en pré-chirurgie **ou patient ≥ 16 ans**, maximum fixé à **381,12 €** | montant, coef | La valeur 381,12 € est codée en dur sans source dans le legacy — Q4 |
| C7 | info | L | C2S, TO 90 hors pré-chirurgie, total entre 333 € et 464 € (sinon C6) | montant | — |

### 3.4 Nomenclature (24) — `rules/nomenclature.ts`

| Id | Grav. | Portée | Déclencheur | Données | Cas limites / ambiguïtés |
|---|---|---|---|---|---|
| N1 | bloq | L | (a) CCAM mal formé ; (b) NGAP : lettre absente des lettres NGAP **et** de la liste `NGAPK` ; (c) lettre de `NGAPK` hors consultations, majorations, télé et liste d'actes forfaitaires **sans coefficient** | code, coef | Jusqu'à 3 issues N1 sur la même ligne |
| N16 | alerte | L | NGAP (hors TO), coefficient présent, lettre connue de la NGAP, coefficient absent des coefficients prévus | coef | Les coefficients viennent de `lc` **et** `alt` (TO/ORT partagent) |
| N17 | info | L | Comme N16 pour `Z`, après avoir aussi accepté la somme de deux coefficients prévus | coef | — |
| N2 | bloq | L | Spécialité connue, NGAP : TO hors dentiste, ORT hors médecin, Z dentaire hors ODF, CD/VD hors OMNI, CSD/VSD/ACD hors ODF/CO/MBD, G/VG hors MG | spe | Sans spécialité (colonne ou paramètres) : muette |
| N3 | bloq | L | (a) CCAM avec préfixe « dent obligatoire » (`P.dent`) sans dent ; (b) une dent invalide ISO 3950 ; (c) plus de 16 localisations | dent | (c) évalué plus loin dans la boucle (ordre des issues) |
| N4 | bloq | L | Plus de 4 modificateurs ; modificateur hors liste `MODS` | modif | Deux issues possibles |
| N10 | alerte | L | Modificateur sur un acte NGAP | modif | — |
| N5 | bloq | L | Modificateur N et (âge inconnu ou ≥ 13 ans, ou 1re dent non permanente `[1-4][1-8]`) | modif, ddn, dent | Seule la **première** dent est testée |
| N6 | bloq | L | Modificateur 9 et âge inconnu, < 1 ou > cohorte (26 en 2026, 27 en 2027, 28 à partir de 2028 ; 26 si date inconnue) | modif, ddn | `min(28, max(26, année − 2000))` |
| N7 | bloq | L | Modificateur E et (âge inconnu ou ≥ 5) ; modificateur A et (âge inconnu ou 4 ≤ âge ≤ 80) | modif, ddn | Deux issues possibles |
| N9 | alerte | L | U avec une heure entre 8 h et 20 h ; F un jour qui n'est ni dimanche ni férié | modif, heure | `parseInt(heure)` |
| N11 | bloq | L | Modificateur K, praticien dentiste non CO | modif, spe | — |
| N12 | bloq | L | CCAM (référentiel chargé) : code absent | — | — |
| N13 | bloq | L | (a) modificateur porté non autorisé pour le code ; (b) modificateur **deviné** par `rateOf` non autorisé | modif, base | (b) actif même sur un export sans colonne modificateurs (Veasy) |
| N14 | info | L | Code tarifé, base > 0, aucun taux ne correspond au tarif | base | — |
| N18 | alerte | L | Code tarifé, NR > 0, base = 0, acte **non** « remboursable sous conditions » | nr, base | Exclusif de N20 |
| N20 | info | L | Même chose pour un acte remboursable sous conditions | nr, base | — |
| N19 | alerte | L | Montant correspondant à N deviné hors conditions (< 13 ans, dent permanente), ou à 9 deviné hors cohorte | base | Deux issues possibles |
| N21 | bloq | L | Modificateur 9 (porté ou deviné) sur un CCAM hors liste `MOD9` | — | Pas de condition « référentiel chargé » |
| N22 | bloq | L | Code de la table `SUPPR` (HBLD425) | — | — |
| NT1 | alerte | L | Lettre avec tarif daté `NGT` : *(base)* base > 0 et ≠ valeur × coefficient (± 0,011) | base, date | Coefficient absent ou ≤ 0 → 1 ; surcharge utilisateur `P.ngapTar` valable **pour toutes les dates** |
| NT2 | info | L | Sans colonne base : montant > 0 et < tarif attendu − 0,011 | montant | Exclusif de NT1 |
| N15 | alerte | Pr | Un praticien facture CD/VD **et** (Z avec spécialité hors MG/MS/STOMATO, ou CSD/VSD/ACD), sans spécialité paramétrée | code | Priorité d'opérateurs : `Z && spe… ‖ CSD…` — Q5 |

### 3.5 Associations (27) — `rules/associations.ts`

| Id | Grav. | Portée | Déclencheur | Données | Cas limites / ambiguïtés |
|---|---|---|---|---|---|
| S1 | bloq | S | Consultation (`CONSULT`) + acte(s) CCAM **non dérogatoires** (`CUMUL`) | — | Issue sur la 1re consultation |
| S2 | alerte | S | *(assoc)* ≥ 2 actes CCAM dont un sans code association | assoc | — |
| S3 | bloq | L | Code association hors 1–5 | assoc | — |
| S4 | alerte | L | Code association 5 sans justification | assoc, just | — |
| S5 | alerte | S | Actes NGAP (hors TO, consultations, SNP) + CCAM, total > 2 | — | Les majorations (MCS, F…) et forfaits (FDO…) comptent comme NGAP — Q6 |
| S6 | alerte | S | Deux lignes `code|dents|coef` identiques, même facture (ou n° absent) | — | Issue sur chaque doublon suivant |
| S7 | bloq | S | SNP + acte CCAM | — | — |
| S8 | alerte | L | SNP sans régulation | regule | Pas de condition colonne : toujours levée sans colonne SAS — Q7 |
| S9 | bloq | Pr+Sem | Plus de 10 SNP pour un praticien sur une semaine ISO | — | Issue sur la 11e |
| S10 | bloq | L | CXD sans handicap renseigné | handicap | Même remarque que S8 |
| S11 | bloq | S | ≥ 2 HBJD001 à taux plein (code assoc 1/4, ou montant = prix unitaire) | — | **Uniquement si aucune CCAM n'est chargée** (`!REF`) : inactive en pratique car CCAM embarquée — Q8 |
| S12 | alerte | P+H | 3 HBJD001 en moins de 183 jours (fenêtre glissante, jour + historique) | — | Issue sur la plus récente ligne du jour de la fenêtre ; une seule par patient |
| DA1 | alerte | S | Acte bucco-dentaire associable à taux plein (`inG`) facturé à 50 %, aucun acte « autre » tarifé dans la séance | base, référentiel | Taux plein admis si pas de jumeau, ou `SELF100`, ou `SELF2ARC` sur deux arcades |
| DA2 | bloq | S | Actes bucco-dentaires identiques à taux plein alors que non associables à eux-mêmes à 100 % | base | Condition `twins.indexOf(x) < 0` toujours vraie (x n'est pas son propre jumeau) ; issue sur le 2e et suivants |
| DA3 | alerte | S | Actes CCAM « autres » (hors bucco-dentaire, hors chap. 18–19, hors YYYY, hors imagerie) tarifés : > 2, ou 2 à taux plein sans dérogation | base | Exclusif de CH1 |
| DA4 | bloq | S | Radio diagnostique (07.01.04.01) + endodontie (07.02.02.06) sur une même dent | dent | Une seule issue par séance |
| DA5 | bloq | S | Geste complémentaire (chap. 18) sans acte principal de la séance qui le liste dans `gc` | référentiel | — |
| DA6 | bloq | L | Scellement HBBD… (note « molaires permanentes ») hors dents 16/17/26/27/36/37/46/47 ou patient ≥ 16 ans | dent, ddn | — |
| DA7 | bloq | S | *(assoc)* code 4 et un autre code dans la séance | assoc | — |
| CH1 | info | S | Exactement 3 actes « autres » à 100 %, 75 %, 50 % | base | — |
| IC1 | bloq | PJ | Note CCAM « ne peut pas être facturé avec » visant un code ou un sous-paragraphe présent le même jour (tous praticiens) | référentiel | Analyse de texte libre (`buildInc`) ; paire dédoublonnée par jour |
| IC2 | alerte | PJ | Idem quand la phrase comporte une exception ou une condition (« sauf », « même dent », « lorsque »…) | référentiel | — |
| IC3 | alerte | PJ | Radio HBQK… le jour d'une pose d'implant (liste LBLD…) | — | — |
| IC4 | alerte | PJ | Téléradiographie LAQK001/008/012, patient ≥ 16 ans, TO le même jour, pas de pré-chirurgie | ddn | — |
| IC5 | bloq | PJ | YYYY044 avec un acte des chapitres 01–19 le même jour | référentiel | — |
| V1 | bloq | L | HBLD045, âge connu < 1 ou > cohorte (26/27/28) | ddn | Âge inconnu → pas d'issue (différent de N6) |
| V2 | alerte | P+H | Plus de 2 HBLD045 la même année civile (jour + historique) | — | Issue sur la 3e ligne du jour au plus tôt |

### 3.6 Médical (30) — `rules/medical.ts`

| Id | Grav. | Portée | Déclencheur | Données | Cas limites / ambiguïtés |
|---|---|---|---|---|---|
| MD1 | bloq | S | MCS/MCC/MCG + une ligne de la séance avec dépassement | depass ou base | Dépassement calculé ligne à ligne (colonne, ou montant − base) |
| MC1 | bloq | S | MCS et (un praticien MG dans la séance, ou G/GS/VG/VGS) | spe | — |
| MC2 | bloq | S | MCS sans consultation de spécialiste (C, CS, CNP, CNPSY, CsC, V, VS, APC, APY, ACD, COE, CCX) | — | Exclusif de MC1 |
| MC3 | bloq | S | Plus d'une MCS | — | Issue sur la 2e |
| MC4 | alerte | S | MCS + APC/APY/ACD | — | — |
| MD2 | bloq | S | Téléconsultation + MCS/F/MM/MN | — | — |
| MD3 | bloq | S | MU + F/MM/MN | — | — |
| MD4 | alerte | L | MN/MM avec heure entre 8 h et 20 h ; F un jour ni dimanche ni férié | heure | Le samedi est signalé avec une mention spécifique |
| MD5 | bloq | S | MHP + F/MN/MM/MDD/MDN | — | — |
| MD6 | bloq | S | TE2 + autre acte NGAP | — | — |
| MD7 | alerte | P+H | Plus de 4 TE2 par patient, praticien, année | — | Issue sur la 5e |
| MD8 | bloq | L | Lettre de `AGEL` hors tranche d'âge [min, max[ | ddn | Âge inconnu → muette |
| MD9 | alerte | P+H | GL1/GL2/GL3 plus d'une fois par an ; IMT plus d'une fois (à vie) | — | — |
| MD10 | alerte | P+H | APC/ACD/APY répété en moins de 122 jours | — | Les deux actes ne doivent pas être tous deux historiques |
| MD11 | bloq | L | Dépassement > 0 (hors C2S) pour un médecin (spé médicale, ou sans spé : consultation non dentaire ou majoration) | dep | — |
| MD12 | info | Pr | ≥ 10 consultations et part de téléconsultation > 20 % (40 % psychiatres) | — | `TE2` n'étant pas dans `CONSULT`, sa branche ne compte jamais — Q9 |
| MD13 | alerte | S | CsC + DEQP003 | — | — |
| MD14 | alerte | S | Consultation + acte dérogatoire à 50 % (`CUMUL` taux 0,5) facturé = prix unitaire | prixU | — |
| MD15 | alerte | S | Consultation + GLQP012 et patient ≤ 40 ans | ddn | — |
| MD16 | alerte | S | Consultation + acte dérogatoire réservé à des spécialités, spécialité du praticien absente de la liste | spe | — |
| MD17 | bloq | S | Consultation obligatoire de l'enfant (COE, COD, COB, COH, COK, COG) + MEG/NFE | — | — |
| MD18 | bloq | L | COD/COB par un pédiatre ; COH/COK/COG par un généraliste | spe | — |
| MD19 | alerte | P+H | CCP plus d'une fois (à vie), CDE plus d'une fois par an, VL plus de 4 par an | — | — |
| MD20 | bloq | S | CCX/MCX/CCP/VL + MCS/MCG/MCC | — | — |
| MD21 | bloq | S | MCC sans CsC | — | — |
| MD22 | bloq | L | CNPSY/VNPSY/APY/MCY par une spécialité hors PSY/NEURO/GERIA/MS | spe | — |
| MD23 | bloq | L | CsC (CARDIO), CDE (DERM), U03/U45 (URGENCE), CEP (PED), MCC (CARDIO) par une autre spécialité (MS toléré) | spe | — |
| OP1 | alerte | PJ | AMY 8,5 + CS/TC/TCS/APC d'ophtalmologue (ou sans spé) ou BLQP010/BJQP002 le même jour | — | — |
| OP2 | bloq | S | RNO + majoration, ou + AMY/C/CS/TC/TCS/APC/actes BGQP…/BLQP010/BJQP002 | — | — |
| OP3 | alerte | P+H | RNO plus d'une fois (à vie) | — | — |

### 3.7 Imagerie (10) — `rules/imagerie.ts` (nécessitent le référentiel CCAM, champ `mod` = type d'acte)

| Id | Grav. | Portée | Déclencheur | Cas limites |
|---|---|---|---|---|
| IM1 | alerte | S | Plus d'une échographie (`mod E`, hors YYYY028), sauf 1 abdomen/pelvis + sein/thyroïde/testicule (jusqu'à 4 actes) | Rubriques identifiées par sous-paragraphe et libellé |
| IM2 | bloq | S | YYYY028 sans autre acte dont le libellé ou la note mentionne « guidage échographique » | — |
| IM3 | bloq | S | Plus d'une scanographie (`mod S`, hors guidage) : > 2, même région, région « autre », ou examen conjoint | Régions déduites du chapitre |
| IM4 | bloq | S | IRM (`mod I`) avec une autre IRM, ou avec un autre acte CCAM non IRM hors guidage | Issue sur la 1re IRM |
| IM5 | alerte | S | Plus d'une endoscopie ORL (`mod N`, libellé nez/cavum/larynx/pharynx) | — |
| IM6 | alerte | S | Plus de 2 radios conventionnelles (`mod R`, hors bucco-dentaire) tarifées (taux > 0) | — |
| IM7 | alerte | S | Plus de 2 actes de médecine nucléaire (`mod L`) tarifés | — |
| IM8 | alerte | S | Plus de 2 actes de radiologie vasculaire (`mod V`) tarifés | — |
| IM9 | alerte | S | Acte `mod` P/M/T/L/V facturé à 50 % | Une issue par acte |
| AN1 | bloq | S | Geste d'anesthésie (sous-paragraphe 18.01) et autre acte du **même praticien** dans la séance | Toujours le même praticien (la séance inclut le praticien) — Q10 |

### 3.8 Paramédical (15) — `rules/paramedical.ts`

| Id | Grav. | Portée | Déclencheur | Cas limites |
|---|---|---|---|---|
| PM1 | bloq | L | Lettre de `LPROF` facturée par une autre profession paramédicale (SFI admise pour SF), ou par un non paramédical (AMY admis pour OPHTA) | Nécessite la spécialité |
| PM2 | bloq | L | AIS à partir du 02/06/2026 (ou date inconnue) | — |
| PM3 | alerte | S | Plus de 2 actes `L11B` (pas d'honoraires au 3e) ; ou exactement 2 dont les coefficients sont prévus mais pas leur double (second non minoré) | Code mort `x.code==='K'&&false` |
| PM4 | alerte | S | Plusieurs AMK/ARL/APM/TMK (hors coefficients 2,5 et 3,5) | — |
| PM5 | alerte | S | Plusieurs AMO/TMO | — |
| PM6 | bloq | S | MAU avec BSA/BSB/BSC/AMX/IFI/MCI, ou nombre d'AMI ≠ 1, ou AMI > 1,5 | — |
| PM7 | bloq | S | Plus d'une MCI | — |
| PM8 | bloq | PJ | AMI + BSA/BSB/BSC le même jour sans MIR | — |
| PM9 | bloq | Pr+Sem | Plus de 20 MIR par semaine pour un infirmier | — |
| PM10 | bloq | S | AMP 31,7 + POD/POT | — |
| PM11 | alerte | P | Plus de 4 AMP 31,7 pour un patient **dans l'export** | N'utilise pas l'historique — Q11 |
| PM12 | bloq | S | Sage-femme : C/V/CCP + autre acte SF hors majorations | — |
| PM13 | bloq | L | MIP entre 7 et 79 ans | — |
| PK1 | alerte | P+H | Plus de 30 séances de kinésithérapie sur 365 jours glissants (AMK/TMK/APM/ARL, ou tout acte d'un KINE hors IFD/IFS/IK/AMK et hors coefficient ≥ 20) | Une issue par patient, sur la première ligne du jour qui dépasse |
| PO1 | alerte | P+H | 51e séance d'orthophonie depuis le dernier bilan (coefficient ≥ 20) | Issue exactement sur la 51e si elle est du jour |

### 3.9 ODF (12) — `rules/odf.ts`

Pour une ligne `TO` : `trait` = coefficient renseigné, ≠ 15, et pas un TO 5 accompagnant un TO 15 dans la séance (céphalométrie).

| Id | Grav. | Portée | Déclencheur | Données |
|---|---|---|---|---|
| O10 | alerte | L | Coefficient TO hors `TOCOEF` (15, 5, 90, 75, 50, 180, 200, 100, 60) | coef |
| O1 | bloq | L | *(ap)* traitement sans date d'accord | ap |
| O9 | alerte | L | *(debutOdf)* TO 90 sans date de début | debutOdf |
| O2 | bloq | L | Âge au début ≥ 16 ans, hors pré-chirurgie | debutOdf, ddn |
| O11 | alerte | L | Sans date de début : début estimé = date − 6 × (semestre − 1) mois ; âge alors ≥ 16, hors pré-chirurgie | semestre, ddn |
| O12 | alerte | L | Sans date de début ni semestre : patient ≥ 16 ans, hors pré-chirurgie | ddn |
| O8 | bloq | L | Pré-chirurgie, âge au début ≥ 16, semestre > 1 | chir, debutOdf, semestre |
| O3 | bloq | L | Début plus de 183 jours après l'accord | ap, debutOdf |
| O4 | alerte | L | Accord de plus de 365 jours à la date des soins | ap |
| O5 | bloq | L | TO 90 et semestre > 6 | semestre |
| O6 | alerte | L | TO 90, semestre > 3, denture lactéale ou mixte | semestre, denture |
| O7 | alerte | P | Plus de 2 TO 5 (hors séances avec TO 15) par patient et par semestre (ou « ? ») | — |

Cas limite O11 : le recul de mois suit la sémantique `Date.setMonth` de JavaScript (31/08 − 6 mois → 03/03). À reproduire exactement.
**Seul `TO`** déclenche ce bloc (`ORT` non) alors que d'autres règles (C6, H7) traitent TO et ORT — Q12.

### 3.10 Dossier (11) — `rules/dossier.ts`

| Id | Grav. | Portée | Déclencheur | Données |
|---|---|---|---|---|
| D1 | bloq | L | *(devis)* acte prothétique (sous-paragraphe 07.02.03, ou plafond HLF, ou préfixe devis si pas de référentiel) sans devis signé | devis |
| D6 | info | L | Même acte, colonne devis absente | — |
| D2 | alerte | L | *(devis)* dépassement ≤ 70 € sans devis signé (hors C2S, hors branches D1/C4) | depass |
| D7 | info | L | Dépassement ≤ 70 €, colonne devis absente | depass |
| D8 | alerte | L | Dépassement > 70 € sans devis signé | depass |
| D9 | bloq | L | Montant + forfaits `fdx` > plafond HLF, acte à partir du 01/01/2026 (ou sans date, ou plafond saisi par l'utilisateur) | montant |
| D3 | alerte | L | *(cr)* imagerie (préfixes radio) ou Z sans compte rendu | cr |
| D4 | alerte | L | *(consent)* préfixe consentement sans consentement | consent |
| D5 | bloq | L | *(ap)* acte CCAM soumis à accord préalable sans date | ap |
| D10 | info | L | Même acte, colonne accord absente | — |
| D11 | info | L | Acte remboursable sous conditions, non facturé en NR | — |

### 3.11 Historique (10) — `rules/historique.ts` (seulement si `HX` non vide ; patients ayant un historique)

`prev` = actes du patient (jour + historique) **strictement antérieurs** à la date ; `sameDent` = au moins une dent individuelle (`[1-8][1-8]`) commune.

| Id | Grav. | Déclencheur | Cas limites |
|---|---|---|---|
| H1 | bloq | Acte HBMD/HBFD/HBGD/HBBD/HBFA avec dent, sur une dent ayant subi une avulsion antérieure (HBGD dont libellé commence par avulsion/germectomie ; sans référentiel : HBGD sauf 5 codes) | — |
| H2 | bloq | Scellement (codes dont la note contient « une fois par dent ») déjà facturé sur la dent | Liste par défaut sans référentiel |
| H3 | alerte | Même code HBFD déjà facturé sur la dent | — |
| H4 | alerte | Même prothèse (07.02.03, hors transitoire/provisoire) sur la même dent depuis moins de 1 826 jours | — |
| H5 | info | HBMD sur une dent ayant reçu un HBMD depuis moins de 183 jours | — |
| H6 | alerte | HBJD001 dans les 183 jours suivant un assainissement HBJA003/171/634 | — |
| H7 | bloq | TO/ORT 90 : plus de 6 actes de même coefficient jusqu'à la date | Compte aussi les actes du jour |
| H8 | alerte | TO/ORT 75 ou 50 déjà facturé | — |
| H9 | bloq | Acte identique (patient, date, code, dents, coefficient) dans l'historique sur une **autre** facture | Recherche linéaire dans `HX` : O(n×m) — à indexer |
| H10 | alerte | NIR ou date de naissance de la 1re ligne du jour différent d'un acte historique | Une issue par patient |

---

## 4. Historique patient (legacy)

- Stockage IndexedDB `cfs-historique`, magasin `actes`, clé `id = hKey(r) = patient|AAAA-MM-JJ|code|dents|numFact|coef|praticien`, index `p` (patient).
- Enregistrement compact : `{id, p, d, c, t, f, k, ps, s, m, n, b, sem, src, imp}`.
- `histSave(rows, src)` : ignore les lignes sans patient/date/code ; **un avoir supprime** les actes du patient ayant même n° de facture et même code ; ignore les lignes `cancel` ; `put` (pas de doublon par clé). Métadonnées dans `localStorage['cfs-histo']` : `n, min, max, last, at, files[30]`.
- Auto-ajout après chaque contrôle (option `P.histAuto`, vrai par défaut), jamais pour l'exemple.
- Import en lot : chaque fichier est mappé, préparé, passé dans `pairs()` puis enregistré (source = nom de fichier).
- Sauvegarde : JSON `{app: 'cfs-historique', v: 1, meta, actes: [enregistrements compacts]}` — **format à relire tel quel** pour la migration.
- Retrait par source (nom de fichier), vidage (une confirmation).

## 5. Vérifier un acte (`vfRows`, `vfRun`)

- Construit une ligne simulée (et une ligne par « autre acte de la séance ») avec : patient, date prévue, code, dents, coefficient, praticien (saisi ou dernier praticien de l'historique), date de naissance et NIR repris du dernier acte historique, facture `SIMULATION`.
- Exécute `run()` avec l'historique du seul patient ; ne garde que les issues portant sur la ligne principale, plus les issues « Associations » des lignes de la séance.
- Exclut les catégories Administratif, Mutuelle, Dossier et les règles F1, F2, NT1, NT2, A1, D7, D8, N3.
- Statut : **Non autorisé** (au moins un bloquant), **À vérifier** (alerte), **Autorisé**.
- « Possible à partir du » : si toutes les issues bloquantes (ou, à défaut, toutes les alertes) sont des règles de délai (`S12, V2, MD10, H5, H6, MD7, MD9, MD19, OP3, PK1, H4`), on relance la simulation jour par jour jusqu'à 730 jours.

## 6. Paramètres (`localStorage['cfs-params']`)

`{centre, devis, consent, radio, dent, delai, hlf, spe: {praticien: spécialité}, ruleOv: {id: {off} | {sev}}, ngapTar: {code: valeur}, histAuto, notif, dirIn, dirOut}` — format à importer par l'assistant de migration.
Valeurs par défaut : `devis 'HBLD,HBKD'`, `consent 'HBGD,HBFA,LBLD,LBMP'`, `radio 'HBQK,LAQK,HAQK'`, `dent 'HBMD,HBLD,HBFD,HBGD,HBBD,HBJD,HBPD,HBKD'`, `delai '8'`.

## 7. Référentiels à extraire en données (`data-seed/`)

| Constante legacy | Fichier cible | Date d'effet / source |
|---|---|---|
| `ngapData` (l. 216) | `ngap.json` | NGAP 16/11/2026 (PDF ameli) |
| `ccam.json` | `ccam-v84.json` | CCAM v84 du 31/07/2026 |
| `MEMO2026.hlf` | `hlf.json` | 01/01/2026, convention dentaire annexe V |
| `MEMO2026.c2s` | `c2s-dentaire.json` | 01/01/2026, annexe XVIII |
| `C2SODF` + 381,12 € | `c2s-odf.json` | Arrêté du 23/02/2024 |
| `NGT` + `NGTSRC` | `tarifs-ngap.json` | dates par ligne, sources par code |
| `MOD9`, `SUPPR` | `memo-dentaire-2026.json` | mémo ameli 01/01/2026 |
| `MODPCT`, `MODFIX`, `MODS` | `modificateurs.json` | Liste annexe 1 |
| `GSP`, `GCODES`, `SELF100`, `SELF2ARC`, `SELF2EXC`, `GCFREE` | `associations-dentaires.json` | Liste III-3 B 2 g |
| `CUMUL` | `cumul-consultation.json` | Liste III-3 A ; NGAP art. 11 et 18 |
| `AGEL` | `ages-ngap.json` | NGAP annexe 2 |
| `LPROF`, `L11B`, `PARAMED`, `DENTISTE`, `MEDECIN`, spécialités | `professions.json` | NGAP annexe 2 |
| `CONSULT`, `MAJ`, `TELE`, `NGAPK` | `lettres-ngap.json` | NGAP |
| `TOCOEF` | `odf.json` | NGAP titre III ch. VI art. 5 |
| Jours fériés | `feries.json` (règle de calcul) | Code du travail L3133-1 |

`GCFREE` est déclaré mais **jamais utilisé** (code mort).

## 8. Points techniques notables pour le portage

1. **Ordre des issues** : la parité porte sur (id, ligne). Les dédoublonnages dépendent de l'ordre d'évaluation : `run.ts` doit appeler les familles dans l'ordre du legacy (boucle ligne, boucle séance, praticien, compteurs, NGAP tarifs, rééducation, incompatibilités, historique). Les règles sont rangées par famille dans des fichiers, mais leur **ordre d'exécution** est fixé par un tableau dans `registry.ts`.
2. **Dates** : le legacy utilise des `Date` locales. Le moteur utilisera des dates civiles (`AAAA-MM-JJ` / numéro de jour) pour ne pas dépendre du fuseau, avec des fonctions qui reproduisent `age`, `days`, `ouvres`, `isoWeek`, `setMonth`.
3. **Performance** : plusieurs boucles O(n²) (H9 `HX.find`, PK1, PO1, `twins`) ; à indexer (Map par patient/clé) sans changer le résultat. Objectif : 25 000 lignes + 200 000 actes d'historique en moins de 3 s.
4. **Double exécution** : le legacy lance `run()` sans historique puis avec. Le nouveau moteur fait une seule passe avec l'historique (résultat identique : le second passage écrase le premier).
5. **Effets de bord** : `run()` mute les lignes (`cancel`, `fdx`, `kMod`, `k`, `f`, `fdoOk`). Le moteur travaillera sur des structures internes séparées, sans muter les entrées.
6. **Messages** : à reprendre à l'identique, nombres au format du legacy (`toFixed(2)` avec point décimal). La présentation française (`1 234,56 €`) sera faite dans l'interface, pas dans le moteur — voir Q13.
7. **Requêtes sortantes du legacy** : Google Fonts, cdnjs (SheetJS). Le script de parité doit les intercepter (SheetJS local) et servir le legacy en HTTP local (le `fetch('ccam.json')` échoue en `file://`).
8. **Import CCAM utilisateur** : `ccamFrom()` ne produit ni `mod` (type d'acte), ni `t2`, ni `exo` → après import d'une CCAM par l'utilisateur, les règles d'imagerie (IM1–IM9) deviennent muettes. Le nouvel import devra produire le format complet (à reconstituer depuis le xls ameli en phase 2) — Q14.
