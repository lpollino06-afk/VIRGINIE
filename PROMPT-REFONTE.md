# Refonte « Contrôle facturation santé » en web app locale

> **À donner à Claude Code.** Ouvre ce dossier dans Claude Code, puis écris :
> « Lis PROMPT-REFONTE.md et CLAUDE.md, puis commence la phase 0. »
> Claude Code doit s'arrêter à la fin de chaque phase pour validation.

---

## 1. Contexte

Tu reprends un logiciel de **contrôle quotidien de la facturation** pour des centres de santé (dentaire, médical toutes spécialités, orthodontie / ODF, paramédical) en France.

Chaque jour, le centre exporte depuis son logiciel de gestion (Veasy, éditeur Visiodent) la liste des actes facturés (CSV ou Excel). Le logiciel :
- vérifie chaque ligne selon les nomenclatures **NGAP** et **CCAM v84** ;
- applique les règles d'association, les plafonds et tarifs, et les contrôles de cohérence ;
- confronte les actes à l'**historique des patients**.

Il produit ensuite une liste de points **Bloquant / Alerte / Info** à corriger avant télétransmission.

La version actuelle (v1.6) fonctionne, mais c'est un prototype. Tout tient dans un seul fichier HTML d'environ 230 Ko, en JavaScript sans framework, avec des fonctions très compactes. Elle est livrée dans une coque Electron de 140 Mo.

**Objectif :** la reconstruire proprement avec une vraie architecture, un front moderne et maintenable, et un moteur de règles testé. Elle devient une **web app locale** :
- elle se lance sous Windows par un double-clic sur un **`.bat`** ;
- elle s'ouvre dans le navigateur par défaut ;
- elle fonctionne **sans installation, sans droits administrateur et sans Internet**.

### Ce qui est fourni dans ce dossier

| Chemin | Contenu | Usage |
|---|---|---|
| `legacy/controle-facturation.html` | Application actuelle complète (v1.6) | **Source de vérité métier** : logique exacte de chaque règle |
| `legacy/ccam.json` | CCAM v84 convertie (8 261 codes) | Format actuel des données CCAM |
| `legacy/electron/` | Coque Electron actuelle (main.js, preload.js) | Pour comprendre l'accès fichiers actuel (dossier d'exports, rapports) |
| `docs/catalogue-regles.json` | Les **163 règles** : id, catégorie, gravité, libellé, source réglementaire, actif par défaut | Liste exhaustive à porter |
| `docs/Referentiel des controles.pdf` | Référentiel lisible de tous les contrôles | Documentation métier |
| `docs/veasy-entete-colonnes.txt` | En-tête réel de l'export Veasy | Mapping des colonnes |
| `docs/sources/` | NGAP, Liste des actes (16/11/2026), CCAM v84 (xls ameli), mémo dentaire 2026, tarifs ODF C2S, guides CCAM bucco-dentaire | Textes officiels |
| `fixtures/*.csv` | Jeux de test **fictifs** (aucune donnée réelle), un par famille de règles | Tests de non-régression |

---

## 2. Contraintes non négociables

1. **Local uniquement.**
   - Le serveur écoute **exclusivement sur `127.0.0.1`**, jamais sur `0.0.0.0`.
   - Aucune requête sortante : pas de CDN, pas de Google Fonts, pas de télémétrie. Tout est embarqué.
   - Ce sont des **données de santé** (RGPD, secret médical).
2. **Windows 10/11, sans installation ni droits admin.**
   - Le runtime est embarqué dans le dossier (**Node.js portable `node.exe`**). L'utilisateur ne doit rien installer.
3. **Lancement par `start.bat`** :
   - il démarre le serveur et ouvre le navigateur sur la bonne URL ;
   - un second double-clic ne relance pas un second serveur, il rouvre seulement le navigateur.
4. **Parité fonctionnelle avec la v1.6.** Toutes les règles et toutes les fonctionnalités listées en section 7 sont reprises, avec **les mêmes résultats sur les mêmes fichiers**. Une différence de résultat est un bug, sauf si elle est documentée et validée.
5. **Interface 100 % en français**, adaptée à des secrétaires et responsables de facturation, pas à des développeurs.
6. **Performance.** Un export de **25 000 lignes** est contrôlé en **moins de 3 secondes** sur un PC de bureau ordinaire, historique compris.
7. **Données persistantes hors du dossier applicatif.** Une mise à jour remplace le dossier de l'application sans toucher aux données (voir section 6).

---

## 3. Stack technique imposée

| Couche | Choix | Raison |
|---|---|---|
| Langage | **TypeScript strict** partout | Fiabilité du moteur de règles |
| Runtime | **Node.js 24 LTS** portable (`node.exe` win-x64 officiel dans `runtime/`) | Aucune installation |
| Base de données | **SQLite via `node:sqlite`** (intégré à Node, aucun module natif) | Pas de compilation native ; fichier unique facile à sauvegarder |
| Serveur | **Fastify** + `@fastify/static` + validation **Zod** | Léger et rapide |
| Front | **React + Vite**, **TanStack Query**, **TanStack Table + Virtual** (listes de milliers de lignes), **React Router** | Standard, maintenable |
| UI | **Tailwind CSS** + composants accessibles (**Radix UI** / style shadcn), icônes **lucide-react**, polices embarquées (fichiers locaux) | Rien de chargé depuis Internet |
| Import | **papaparse** (CSV), **iconv-lite** (cp1252, UTF-16 avec ou sans BOM), **SheetJS** (xlsx/xls, installé depuis le tarball officiel `cdn.sheetjs.com`, pas le paquet npm obsolète) | Formats réels des exports |
| Surveillance de dossier | **chokidar** | Détection automatique d'un nouvel export |
| Export | CSV, XLSX (SheetJS), PDF (vue d'impression CSS ou `pdfmake`) | Rapports |
| Tests | **Vitest** (moteur, unitaires) et **Playwright** (bout en bout et parité legacy) | Non-régression |
| Bundling serveur | **esbuild** : un seul `server.mjs` | Pas de `node_modules` dans la release |
| Monorepo | **npm workspaces** | Simple |

Si un choix pose un vrai problème (par exemple une limite de `node:sqlite`), propose une alternative argumentée **avant** de changer.

---

## 4. Architecture et arborescence

```
controle-facturation/
├─ start.bat                  ← lancement (double-clic)
├─ stop.bat                   ← arrêt propre
├─ CLAUDE.md
├─ package.json               ← workspaces
├─ packages/
│  ├─ engine/                 ← moteur de règles PUR (aucun accès disque ni réseau)
│  │  ├─ src/model.ts         ← types : Acte, Issue, Severity, Category, Context…
│  │  ├─ src/normalize.ts     ← normalisation d'une ligne (dates, codes, dents ISO 3950, montants, NIR…)
│  │  ├─ src/context.ts       ← avoirs, groupes séance / patient / facture, index historique
│  │  ├─ src/referentiels/    ← accès typé CCAM, NGAP, tarifs datés, plafonds HLF, C2S, listes GSP…
│  │  ├─ src/rules/           ← UN fichier par famille : facturation.ts, administratif.ts, mutuelle.ts,
│  │  │                         nomenclature.ts, associations.ts, medical.ts, imagerie.ts, paramedical.ts,
│  │  │                         odf.ts, dossier.ts, historique.ts
│  │  ├─ src/registry.ts      ← catalogue des règles (métadonnées et fonctions)
│  │  ├─ src/run.ts           ← exécution : (actes, historique, config, référentiels) → Issue[]
│  │  └─ test/                ← un test par règle et tests de parité
│  ├─ shared/                 ← schémas Zod partagés front/serveur, mapping de colonnes
│  └─ ...
├─ apps/
│  ├─ server/                 ← Fastify : API REST, SQLite, import, surveillance de dossier, exports
│  │  └─ src/{index.ts, db/, routes/, services/, migrations/}
│  └─ web/                    ← React + Vite
│     └─ src/{pages/, components/, features/, api/, styles/}
├─ data-seed/                 ← référentiels livrés : ccam-v84.json, ngap.json, tarifs.json, hlf-2026.json…
├─ scripts/
│  ├─ build-release.mjs       ← construit le zip distribuable
│  ├─ import-ccam.mjs         ← convertit le xls ameli en data-seed/ccam-vXX.json
│  └─ legacy-parity.mjs       ← compare legacy et nouveau moteur sur fixtures/
├─ legacy/ docs/ fixtures/    ← fournis, ne pas modifier
└─ runtime/                   ← node.exe (téléchargé par le script de build, pas versionné)
```

**Principes**
- **Le moteur est une bibliothèque pure** : entrées → sorties, déterministe, testable sans serveur. Ni le front ni le serveur n'implémentent de logique métier.
- Le serveur orchestre : import, persistance, appel du moteur, exports.
- Le front affiche et pilote, par l'API REST uniquement. Le contrôle s'exécute **côté serveur** : le front ne charge jamais tout l'historique.
- Les référentiels sont des **données versionnées avec des dates d'effet**, pas des constantes dispersées dans le code. Un tarif ou un plafond qui change = une ligne de données.

---

## 5. Moteur de règles

### 5.1 Modèle d'une règle

```ts
interface RuleDef {
  id: string;                 // identifiant stable repris du legacy : 'F4', 'H9', 'MC1', 'IC2'…
  category: Category;         // 'Facturation' | 'Administratif' | 'Mutuelle' | 'Nomenclature' | 'Associations'
                              // | 'Médical' | 'Imagerie' | 'Paramédical' | 'ODF' | 'Dossier' | 'Historique'
  defaultSeverity: 'bloq' | 'alerte' | 'info';
  defaultEnabled: boolean;    // voir catalogue (22 règles désactivées par défaut)
  label: string;              // libellé affiché
  source: string;             // référence réglementaire
  scope: 'ligne' | 'seance' | 'facture' | 'patient' | 'historique' | 'jour';
  needs?: (keyof Acte)[];     // colonnes indispensables ; règle ignorée et signalée si absentes de l'export
  check(ctx: RuleContext): IssueDraft[];   // { acteId, message } ; le moteur ajoute id, catégorie, gravité effective
}
```

- La **configuration utilisateur** (activation, gravité) s'applique dans `run.ts`, jamais dans les règles.
- Chaque issue référence la ligne d'origine (n° de ligne du fichier, patient, facture, acte) pour que l'interface permette d'y aller directement.
- **Dédoublonnage :**
  - un problème qui concerne un patient n'est affiché qu'une fois par patient ;
  - un problème qui concerne une facture n'est affiché qu'une fois par facture.

  Le legacy gère déjà ces deux cas : reprends sa logique.

### 5.2 Portage depuis le legacy

`docs/catalogue-regles.json` liste les 163 règles. Pour la **logique exacte** de chacune, la référence est `legacy/controle-facturation.html` :

| Fonction legacy | Rôle |
|---|---|
| `const F=[...]` | Champs normalisés et **alias de colonnes** (mapping des en-têtes Veasy et autres) |
| `prep()` | Normalisation d'une ligne |
| `pairs()` | Appariement facture / avoir, neutralisation, refacturations (F1, F2, F3) |
| `rateOf()` | Déduction du taux d'association et des modificateurs à partir du montant |
| `run()` | **Toutes les règles** (lignes ~580–800) |
| `buildInc()` | Incompatibilités extraites des notes de facturation CCAM (IC1, IC2) |
| `histSave()` / `histFor()` / `histAttach()` | Historique patient, alimentation, dédoublonnage par clé d'acte |
| `vfRows()` / `vfRun()` | Simulation « Vérifier un acte » |
| `MEMO2026`, `GSP`, `SELF100`, `MOD9`, `CUMUL`, `AGEL`, `LPROF`, `NGT`, `C2SODF`, `SPES`… | Référentiels à extraire en **fichiers de données** |
| `ccamFrom()` | Import du xls CCAM ameli |

Méthode attendue :
1. Lis le legacy en entier et produis `docs/ANALYSE-LEGACY.md`. Pour chaque règle : déclencheur, données utilisées, cas limites, et ambiguïtés éventuelles.
2. Porte les règles **famille par famille**. Pour chaque règle, écris au moins **un test positif et un test négatif**.
3. Ne « corrige » pas une règle métier en silence. Si tu penses qu'une règle legacy est fausse, note-le dans `docs/QUESTIONS-METIER.md` et garde le comportement legacy en attendant.

### 5.3 Parité

`scripts/legacy-parity.mjs` :
1. charge `legacy/controle-facturation.html` dans Playwright (Chromium) ;
2. importe chaque fichier de `fixtures/` ;
3. récupère les issues (id de règle et ligne) ;
4. les compare au nouveau moteur sur le même fichier.

La parité doit être de **100 %** avant la phase 4. L'historique se teste avec `fixtures/hpast*.csv` importés dans l'historique, puis `htoday.csv` contrôlé.

---

## 6. Données et persistance

**Dossier de données.** Par défaut `%LOCALAPPDATA%\ControleFacturation\`. On peut le surcharger par la variable `CFS_DATA_DIR` dans `start.bat`, utile pour un dossier partagé ou une clé.

Contenu du dossier :
- `cfs.sqlite` : la base ;
- `logs/` : journaux tournants, 10 fichiers maximum ;
- `rapports/` : rapports exportés par défaut ;
- `sauvegardes/` : sauvegardes automatiques quotidiennes de la base, 30 jours glissants.

**Tables minimales** (migrations versionnées) :

| Table | Contenu |
|---|---|
| `settings` | Dossiers d'import/export, options, centre |
| `practitioners` | Nom tel qu'exporté → spécialité, secteur (1, 2, OPTAM), actif |
| `rule_overrides` | id de règle → activé, gravité |
| `column_mappings` | Profil de mapping des colonnes par source (Veasy par défaut) |
| `imports` | Fichier, empreinte SHA-256, date, nombre de lignes, période couverte, ajouté à l'historique oui/non |
| `history_acts` | Actes non annulés : clé unique (patient, date, code, dents, n° facture, coefficient, praticien), NIR, date de naissance, montant, semestre, import source. Index sur `(patient)` et `(patient, code)` |
| `runs` | Historique des contrôles (date, fichier, nombre de points par gravité) |
| `ref_versions` | Version et date d'effet des référentiels chargés (CCAM, NGAP, tarifs) |
| Référentiels | `ccam_codes`, `ngap_codes`, `tariffs (code, date_effet, valeur)`, `hlf_ceilings`, `c2s_max`… chargés depuis `data-seed/` au premier lancement et lors des mises à jour |

**Règles de gestion**
- Un **avoir** retire de l'historique l'acte qu'il annule.
- **Réimporter un même fichier** ne crée aucun doublon (empreinte du fichier et clé d'acte).
- Possibilités à prévoir :
  - **retirer un import** de l'historique ;
  - **sauvegarder et restaurer** en un fichier, avec reprise du format JSON du legacy (`app: 'cfs-historique'`) pour migrer l'historique des utilisateurs actuels ;
  - **vider l'historique**, avec double confirmation.

---

## 7. Fonctionnalités et écrans (parité v1.6 et améliorations)

Navigation latérale ou par onglets. Chaque écran est utilisable au clavier.

1. **Accueil / Contrôle du jour**
   - Import par glisser-déposer ou bouton.
   - **Contrôle automatique du dernier export** du dossier surveillé, avec notification à l'arrivée d'un nouveau fichier.
   - Indicateurs :
     - nombre de lignes, de patients et de factures ;
     - nombre de points par gravité ;
     - temps de contrôle ;
     - état de l'historique, par exemple « 36 actes antérieurs pris en compte pour 27 patients ».
   - Liste des points :
     - filtres par gravité, catégorie, praticien et patient, plus une recherche ;
     - regroupement par patient ou par facture ;
     - tri, et pagination virtuelle sur des milliers de points.
   - Détail d'un point : la ligne d'origine complète, la règle, la source réglementaire, l'historique utile du patient.
   - Possibilité de marquer un point comme **« vu / corrigé / justifié »** avec un commentaire, conservé en base (nouveau).
   - Exports : CSV, XLSX, PDF imprimable, et enregistrement automatique du rapport dans le dossier `rapports`.
   - Bouton **« Charger un exemple »** (démo avec historique fictif, sans rien enregistrer), comme dans le legacy.
2. **Vérifier un acte** (avant facturation)
   - Saisie : n° de dossier, acte (CCAM ou NGAP), coefficient, dent(s), date prévue, praticien, autres actes de la séance.
   - Résultat :
     - **Autorisé / À vérifier / Non autorisé**, avec les règles en cause ;
     - **date à partir de laquelle l'acte redevient possible** pour les règles de délai ;
     - actes antérieurs du patient pour ce code ou ces dents.
   - Autocomplétion des codes (libellé CCAM / NGAP) et des patients connus de l'historique.
3. **Données importées.** Tableau de l'export brut, mapping des colonnes détecté, et **correction manuelle du mapping** enregistrée par profil (nouveau). Colonnes manquantes et règles désactivées faute de données.
4. **Nomenclatures**
   - Recherche CCAM et NGAP : code, libellé, tarif, modificateurs, notes.
   - **Import d'une nouvelle CCAM** (xls ameli).
   - **Tarifs NGAP datés et modifiables** par l'utilisateur, avec sources.
   - Plafonds HLF 2026 et tarifs C2S.
5. **Historique patients.** Statistiques (actes, patients, période couverte, liste des imports), import d'exports passés en lot, retrait d'un import, sauvegarde, restauration, vidage. Fiche patient : chronologie des actes (nouveau).
6. **Règles.** Catalogue complet, recherche, filtre par catégorie. Pour chaque règle : activation, gravité (avec la valeur par défaut indiquée), source. Bouton « Rétablir les valeurs par défaut ». **Export et import de la configuration** pour l'appliquer à plusieurs centres (nouveau).
7. **Paramètres.** Dossier d'exports surveillé, dossier de rapports, praticiens et spécialités (déduits des imports et modifiables), secteur et OPTAM des praticiens, centre, dossier de données.
8. **À propos.** Version de l'application et des référentiels, emplacement des données, journal des dernières erreurs.

---

## 8. Front et UX

- **Sobre, lisible et dense sans être chargé.** Public : secrétaires médicales et responsables de facturation. Grandes zones cliquables, typographie confortable (16 px minimum pour le corps), contrastes AA.
- Gravités repérables **par la couleur et par le texte**, jamais par la couleur seule : rouge = Bloquant, orange = Alerte, bleu ou gris = Info.
- Libellés métier, pas de jargon technique. Pas de messages en anglais. Montants au format français (`1 234,56 €`), dates `JJ/MM/AAAA`.
- États vides, états de chargement et erreurs explicites (« Colonne "Date Acte" introuvable dans le fichier »), jamais une page blanche.
- Thème clair par défaut, thème sombre facultatif.
- Responsive jusqu'à 1280 px de large au minimum : c'est un poste de bureau, le mobile n'est pas prioritaire.
- Raccourcis clavier :
  - `/` : rechercher ;
  - `J` / `K` : point suivant / précédent ;
  - `Ctrl+O` : importer un fichier.

---

## 9. Lancement Windows : `start.bat` et `stop.bat`

### `start.bat`
1. `chcp 65001`, puis se placer dans le dossier du script (`cd /d "%~dp0"`).
2. Vérifier la présence de `runtime\node.exe`. S'il manque, afficher un message clair en français et faire une pause.
3. Port par défaut **5178**, surchargeable par la variable `CFS_PORT`.
4. **Instance unique.** Si `http://127.0.0.1:%PORT%/api/health` répond déjà avec l'identifiant de l'application, ouvrir seulement le navigateur et quitter. Si le port est occupé par autre chose, essayer les ports suivants (jusqu'à +10). Le serveur écrit le port choisi dans `%CFS_DATA_DIR%\port.txt`.
5. Démarrer le serveur **en arrière-plan, sans fenêtre console persistante**, par exemple `start "" /min` ou un petit `launcher.vbs` qui masque la console. Ses sorties vont dans `logs\`.
6. Attendre que `/api/health` réponde (30 s maximum, avec un message d'attente), puis ouvrir `http://127.0.0.1:PORT` dans le navigateur par défaut (`start "" http://...`).
7. En cas d'échec : message clair et chemin du journal.

### `stop.bat`
- Appelle `POST /api/shutdown`. Cette route n'est accessible que depuis 127.0.0.1 et exige un jeton local, lu dans le dossier de données.
- En secours, termine le processus dont le PID est écrit au démarrage.

### Mises en route facultatives
- **Arrêt automatique :** option dans les paramètres, par exemple après 12 h sans requête.
- **Raccourci bureau :** script facultatif `creer-raccourci.bat` (raccourci sur le bureau avec l'icône de l'application).
- **Démarrage avec Windows :** option qui ajoute un raccourci dans le dossier Démarrage de l'utilisateur, sans droits admin.

---

## 10. Build et livraison

`npm run release` (script `scripts/build-release.mjs`) :
1. build du front (Vite), servi en statique par le serveur ;
2. bundle du serveur avec esbuild → `app/server.mjs` ;
3. téléchargement de **Node.js 24 LTS win-x64** officiel (`nodejs.org/dist`), vérification de la somme SHA-256, puis extraction de `node.exe` seul dans `runtime/` ;
4. copie de `data-seed/`, `start.bat`, `stop.bat`, de l'icône et d'un `LISEZ-MOI.txt` ;
5. production de `dist/ControleFacturation-<version>.zip`, cible **moins de 60 Mo**.

**Mise à jour.** On dézippe la nouvelle version par-dessus ou à côté. Les données restent dans `%LOCALAPPDATA%`. Au démarrage, les migrations SQLite et la mise à jour des référentiels s'appliquent automatiquement, après une **sauvegarde préalable** de la base.

**Migration depuis la v1.6** (assistant au premier lancement) :
- importer une sauvegarde JSON de l'historique ;
- importer les paramètres et règles exportés depuis la v1.6. Ajoute au besoin un mode d'emploi pour les récupérer, car la v1.6 les stocke dans `localStorage`, sous les clés `cfs-params` et `cfs-histo`.

---

## 11. Sécurité et RGPD

- Écoute sur **127.0.0.1 uniquement**. Vérifie l'en-tête `Host` et l'origine pour éviter le DNS rebinding.
- En-têtes de sécurité : CSP stricte (`default-src 'self'`), `X-Content-Type-Options`, pas de CORS.
- Aucune donnée patient dans les journaux : numéros de ligne et identifiants techniques uniquement.
- Aucune dépendance chargée à l'exécution depuis Internet. Les dépendances sont auditées (`npm audit`) et verrouillées (`package-lock.json`).
- Les fichiers d'export importés ne sont pas recopiés intégralement en base. On garde seulement les actes utiles à l'historique et l'empreinte du fichier.
- Option de **purge de l'historique** au-delà de N années (par défaut 5).

---

## 12. Tests et qualité

- **Moteur :** 100 % des règles ont au moins un test positif et un test négatif (Vitest). Couverture du package `engine` ≥ 90 %.
- **Parité legacy :** `npm run parity` à 100 % sur `fixtures/`.
- **Bout en bout (Playwright) :**
  - import d'un fichier, filtres, export CSV ;
  - « Vérifier un acte » ;
  - historique (import en lot, retrait, sauvegarde et restauration) ;
  - modification d'une règle ;
  - instance unique de `start.bat`, simulée par l'API health.
- **Performance :** test automatisé sur un fichier généré de 25 000 lignes avec un historique de 200 000 actes, en moins de 3 s.
- **Qualité :** ESLint, Prettier, `tsc --noEmit` sans erreur. Pas de `any` non justifié.

---

## 13. Plan de travail (arrête-toi à la fin de chaque phase)

| Phase | Contenu | Livrable à valider |
|---|---|---|
| **0. Analyse** | Lecture complète du legacy, des sources et du catalogue | `docs/ANALYSE-LEGACY.md`, `docs/QUESTIONS-METIER.md`, plan détaillé et éventuelles objections à la stack |
| **1. Socle** | Monorepo, serveur Fastify et SQLite (migrations), front vide avec navigation, `start.bat` et `stop.bat` fonctionnels, script de release | Zip qui démarre sur Windows et affiche l'application vide |
| **2. Import et référentiels** | Lecture CSV / XLSX (encodages), mapping de colonnes, normalisation, chargement CCAM, NGAP, tarifs et plafonds dans SQLite, écran Nomenclatures | Import de `fixtures/` et de l'en-tête Veasy OK |
| **3. Moteur** | Portage des 163 règles, famille par famille, avec tests et parité | `npm test` et `npm run parity` à 100 % |
| **4. Écrans métier** | Contrôle du jour, détail, exports, Vérifier un acte, Historique, Règles, Paramètres | Parcours complets en bout en bout |
| **5. Finitions** | Surveillance de dossier, notifications, sauvegardes automatiques, migration v1.6, À propos, accessibilité, performance | Release candidate, `LISEZ-MOI.txt` |

À chaque phase : courte liste de ce qui est fait, de ce qui reste et des décisions prises, plus les commandes pour tester.

---

## 14. Critères d'acceptation finaux

- [ ] Double-clic sur `start.bat` sur un Windows vierge (sans Node) : l'application s'ouvre dans le navigateur en moins de 10 s.
- [ ] Second double-clic : pas de second serveur, le navigateur s'ouvre sur l'application existante.
- [ ] Les 163 règles sont présentes, avec les mêmes id, catégories, gravités et activations par défaut que `docs/catalogue-regles.json`.
- [ ] Parité à 100 % avec le legacy sur `fixtures/`.
- [ ] 25 000 lignes contrôlées en moins de 3 s, historique compris.
- [ ] Aucune requête réseau sortante, vérifié par un test qui bloque tout hors 127.0.0.1.
- [ ] Données conservées après remplacement du dossier de l'application.
- [ ] Interface entièrement en français, utilisable au clavier, contrastes AA.

---

## 15. À ne pas faire

- Ne pas inventer de règle de facturation, de tarif ou de plafond. Toute valeur réglementaire vient du legacy, des documents de `docs/sources/` ou d'une source officielle citée (ameli, Légifrance), avec sa date d'effet.
- Ne pas mettre de logique métier dans le front ou dans les routes du serveur.
- Ne pas utiliser Electron, Docker, un service Windows ni un installeur MSI.
- Ne pas exposer le serveur sur le réseau, ni ajouter d'authentification distante.
- Ne pas laisser de données réelles de patients dans le dépôt, les tests ou les journaux.
- Ne pas modifier `legacy/`, `docs/sources/` ni `fixtures/` (ajoute de nouvelles fixtures dans `fixtures/nouveau/`).

---

## Annexe A. Répartition des 163 règles

| Catégorie | Nombre | Exemples |
|---|---|---|
| Médical | 30 | Majorations, cumuls consultation et acte technique, MCS (MC1–MC4), téléconsultation, pédiatrie |
| Associations | 27 | Règles CCAM III-3 (taux, codes 1 à 4), dentaire GSP, incompatibilités tirées des notes CCAM (IC1–IC5) |
| Nomenclature | 24 | Code inexistant ou supprimé, tarif CCAM, modificateurs, tarifs NGAP datés (NT1, NT2) |
| Paramédical | 15 | Infirmiers (MAU, BSI…), kinés, orthophonie, séances (PK1, PO1) |
| Mutuelle | 13 | Droits, tiers payant, parts, C2S (dont orthodontie C6–C8) — **désactivées par défaut** |
| ODF | 12 | Semestres, contention, âge, accord préalable, TO |
| Dossier | 11 | Devis, consentement, accord préalable, compte rendu |
| Imagerie | 10 | Échographie, scanner, IRM, radiologie conventionnelle, anesthésie |
| Historique | 10 | Dent extraite, 1 fois par dent, semestres ODF, doublon inter-exports, identité |
| Facturation | 7 | Doublons (F3, F4) actifs ; les 5 autres **désactivées par défaut** |
| Administratif | 4 | NIR, champs obligatoires — **désactivées par défaut** |

22 règles sont désactivées par défaut, selon le choix du centre : tout Administratif, tout Mutuelle, et en Facturation tout sauf les doublons. L'utilisateur peut les réactiver.

## Annexe B. Limites connues à conserver telles quelles (et à afficher dans « À propos »)

- Les montants des consultations CS / C (variables selon spécialité et secteur) et les tarifs DROM ne sont pas contrôlés.
- Les conditions de remboursement et indications médicales ne se lisent pas dans l'export.
- La période postopératoire n'est pas fournie par le fichier CCAM.
- Les notes CCAM en texte libre ne sont pas toutes traduites en règles.
- Certaines données sont absentes de l'export Veasy : modificateurs, codes association, accord préalable, devis, médecin traitant, secteur. Les règles qui en ont besoin restent des alertes « à vérifier ».
