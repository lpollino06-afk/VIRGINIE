# Plan détaillé de la refonte

> Livrable de la **phase 0**, à valider avant la phase 1.
> Références : `PROMPT-REFONTE.md` (cahier des charges), `docs/ANALYSE-LEGACY.md`, `docs/QUESTIONS-METIER.md`.

---

## 1. Remarques sur la stack imposée

La stack du §3 convient. Aucune objection bloquante. Voici les ajustements que je propose, à valider :

| # | Sujet | Constat | Proposition |
|---|---|---|---|
| S1 | **Version de Node** | En décembre 2026, Node 24 est en LTS de maintenance (jusqu'en avril 2028) ; Node 26 est la LTS active. | Garder **Node 24** comme demandé. La version est une seule constante dans `build-release.mjs`, donc passer à 26 plus tard ne coûte rien. |
| S2 | **`node:sqlite`** | Intégré à Node 24 et sans compilation, mais il affiche un avertissement « expérimental » au démarrage. Son API est synchrone (`DatabaseSync`). | Le garder. Démarrer avec `--disable-warning=ExperimentalWarning`. Les écritures volumineuses (import de 200 000 actes) passent par des transactions et des requêtes préparées. Pour un seul utilisateur local, le mode synchrone suffit. Alternative de secours : `better-sqlite3`, mais c'est un module natif, ce que le cahier des charges exclut. |
| S3 | **Réactivité pendant un contrôle** | Un contrôle de 25 000 lignes occupe le processeur pendant 1 à 3 s. | Exécuter le moteur dans un **`worker_thread`** : le serveur continue de répondre (barre de progression, autres écrans). |
| S4 | **Animations** | La demande inclut un front animé. Les animations de Radix (Tailwind) suffisent pour les menus et fenêtres, mais pas pour les transitions de page, les listes et les compteurs. | Ajouter **`motion`** (ex-Framer Motion, licence MIT, embarqué dans le bundle, rien ne vient d'Internet). Animations courtes (150 à 250 ms) et désactivées si Windows demande moins d'animations (`prefers-reduced-motion`). |
| S5 | **Polices** | Le legacy charge Inter et Source Serif 4 depuis Google Fonts. | Paquets **`@fontsource/inter`** et **`@fontsource/source-serif-4`** : fichiers woff2 embarqués par Vite, licence OFL. |
| S6 | **Script de parité** | Le legacy charge SheetJS depuis cdnjs et Google Fonts, et `fetch('ccam.json')` échoue en `file://`. | `legacy-parity.mjs` sert le dossier `legacy/` par un petit serveur HTTP local. Playwright intercepte cdnjs (SheetJS servi depuis `node_modules`) et **bloque** toute autre requête externe. Le dossier `legacy/` n'est pas modifié. |
| S7 | **Fenêtre console cachée** | `launcher.vbs` (wscript) est parfois bloqué par les stratégies informatiques des centres. | `start.bat` essaie `wscript launcher.vbs`, puis replie sur `start "" /min`. |
| S8 | **Environnement de développement** | Node n'est pas installé sur ce poste. | La phase 1 commence par télécharger Node 24 portable (zip officiel, SHA-256 vérifié) dans `runtime/`. Il sert aussi au développement (`runtime\npm`). Internet n'est nécessaire qu'au développement (npm, Playwright), jamais à l'exécution. |
| S9 | **Messages des issues** | Le legacy écrit `193.50 €` (cf. Q13). | Le moteur produit `{gabarit, valeurs}`. L'interface affiche `193,50 €` et `JJ/MM/AAAA`. La parité compare id, ligne et valeurs. |
| S10 | **Git** | Le dossier n'est pas un dépôt git. | `git init` en phase 1, avec un `.gitignore` (`runtime/`, `dist/`, `node_modules/`, fichiers de données). |

---

## 2. Direction visuelle (« joli front, logiciel professionnel »)

On garde l'esprit du legacy (« bordereau de contrôle annoté en rouge »), modernisé :

- **Mise en page** : barre latérale de navigation repliable (icônes lucide et libellés) et barre supérieure avec le centre, l'import (`Ctrl+O`), la recherche globale (`/`) et le thème. Contenu centré, largeur maximale de 1 440 px, adapté dès 1 280 px.
- **Couleurs** : fond blanc cassé, encre presque noire. Rouge pour **Bloquant**, ambre pour **Alerte**, bleu ardoise pour **Info**, vert sauge pour **Conforme**. Chaque gravité porte aussi un libellé et une icône, jamais la couleur seule. Thème sombre complet. Contrastes AA vérifiés par un test.
- **Typographie** : Inter 16 px pour le texte, Source Serif 4 pour les titres et les grands chiffres (continuité avec la v1.6).
- **Écran Contrôle du jour** :
  - zone d'import en glisser-déposer, avec un contour animé au survol d'un fichier ;
  - bandeau d'indicateurs dont les chiffres défilent jusqu'à leur valeur ;
  - liste virtualisée des points, groupée par patient ou par facture ;
  - panneau de détail qui glisse depuis la droite : ligne d'origine, règle, source, historique utile ;
  - `J` / `K` pour passer d'un point au suivant ;
  - tampon « Conforme / À corriger » animé à la fin du contrôle.
- **Mouvement** :
  - fondu et léger glissement entre les pages ;
  - apparition échelonnée des cartes ;
  - squelettes de chargement plutôt que des sabliers ;
  - notifications (toasts) pour l'arrivée d'un nouvel export ;
  - barre de progression pendant le contrôle.

  Tout est désactivable par le réglage système de réduction des animations.
- **États** : chaque écran a un état vide illustré, un état de chargement et des erreurs explicites, en français et en termes métier.

Une **maquette cliquable** de l'écran Contrôle sera livrée en début de phase 1, pour valider le style avant de construire les autres écrans.

---

## 3. Architecture cible

Elle suit l'arborescence du §4 du cahier des charges. Précisions :

### 3.1 `packages/engine` (bibliothèque pure)
```
src/
  model.ts            types Acte (normalisé), HistAct, Issue, IssueDraft, RuleDef, RunConfig, RunResult
  dates.ts            dates civiles : parse (pd), age, days, ouvres, feries, isoWeek, addMonthsJs
  normalize.ts        prep() : ligne brute + mapping → Acte
  columns.ts          (dans shared) alias F, norm(), mapCols()
  pairs.ts            factures / avoirs (F1, F2, F3)
  rate.ts             rateOf()
  context.ts          séances, patient-jour, index historique (HX, ALLR), fdx, incompatibilités (buildInc)
  referentiels/       chargement typé et validé (Zod) des fichiers data-seed, accès daté (tarifs NGAP)
  rules/*.ts          une famille par fichier ; chaque règle = RuleDef
  registry.ts         catalogue + ORDRE D'EXÉCUTION (reproduit l'ordre legacy)
  run.ts              configuration (activation, gravité), dédoublonnage, needs, mesure du temps
  verify.ts           simulation « Vérifier un acte » + date de déblocage
test/
  rules/<famille>.test.ts   ≥ 1 test positif + 1 négatif par règle
  parity/                   instantanés legacy (générés par legacy-parity.mjs)
  perf.test.ts              25 000 lignes + 200 000 actes d'historique < 3 s
```
Les règles « de séance » ou « de compteur » reçoivent des vues précalculées (groupes, index) par `context.ts` : aucune règle ne refait de parcours complet. C'est la clé de la performance.

### 3.2 `apps/server` (Fastify, 127.0.0.1)
| Domaine | Routes principales |
|---|---|
| Système | `GET /api/health`, `POST /api/shutdown` (jeton local), `GET /api/about`, `GET /api/events` (SSE : nouveau fichier, progression) |
| Contrôle | `POST /api/controls` (fichier), `POST /api/controls/demo`, `GET /api/controls/:id`, `GET /api/controls/:id/issues` (filtres, tri, pagination), `GET /api/controls/:id/rows`, `GET /api/controls/:id/export.{csv,xlsx,pdf}` |
| Suivi des points | `PUT /api/issues/:cle/statut` (vu / corrigé / justifié + commentaire) |
| Vérifier | `POST /api/verify`, `GET /api/autocomplete/{codes,patients,praticiens}` |
| Historique | `GET /api/history/stats`, `POST /api/history/imports` (lot), `DELETE /api/history/imports/:id`, `GET /api/history/backup`, `POST /api/history/restore`, `DELETE /api/history` (double confirmation), `GET /api/patients/:id/chronologie`, purge à N ans |
| Règles | `GET /api/rules`, `PUT /api/rules/:id`, `POST /api/rules/reset`, `GET/POST /api/rules/config` (export / import) |
| Référentiels | `GET /api/ref/{ccam,ngap,hlf,c2s}`, `GET/PUT /api/ref/tarifs-ngap`, `POST /api/ref/ccam/import` |
| Paramètres | `GET/PUT /api/settings`, `GET/PUT /api/practitioners`, `GET/PUT /api/mappings` |
| Migration | `POST /api/migration/v16` (JSON `cfs-historique` + `cfs-params`) |

Sécurité : écoute sur `127.0.0.1` uniquement ; en-têtes `Host` et `Origin` vérifiés (anti DNS rebinding) ; CSP `default-src 'self'` ; pas de CORS ; journaux sans donnée patient.

### 3.3 Base SQLite
Tables du §6 et quelques ajouts :
- `issue_status` : clé stable de l'issue (règle + patient + date + code + facture + dents), statut, commentaire, date. Le statut survit à une réimportation.
- `schema_migrations`.
- `ref_*` : référentiels versionnés avec date d'effet.

Une sauvegarde de la base est faite avant chaque migration et chaque jour (30 jours glissants).

### 3.4 `apps/web` (React + Vite)
`pages/` (8 écrans), `features/` (logique d'écran : contrôle, vérifier, historique…), `components/ui/` (boutons, badges de gravité, tableaux, panneaux, toasts… style shadcn), `api/` (client typé et hooks TanStack Query), `lib/format.ts` (montants et dates en français).

---

## 4. Découpage des phases

| Phase | Contenu détaillé | Livrable vérifiable |
|---|---|---|
| **1. Socle** | Node portable ; `git init` ; workspaces ; TypeScript strict, ESLint, Prettier ; Fastify (health, shutdown, sécurité) ; SQLite et migrations ; dossier de données `%LOCALAPPDATA%` ; journaux tournants ; front avec navigation, thèmes, design system et maquette du Contrôle ; `start.bat` (instance unique, recherche de port, console cachée), `stop.bat` ; `build-release.mjs` | Zip qui démarre sur Windows et affiche l'application vide (navigation et thèmes) ; second double-clic sans second serveur |
| **2. Import et référentiels** | Lecture CSV (encodages, séparateurs) et XLSX ; mapping et profils ; `prep()` ; `data-seed/*.json` extraits du legacy (avec sources) ; `import-ccam.mjs` (contrôle d'égalité avec `ccam.json`, Q14) ; écrans Données importées et Nomenclatures | Toutes les fixtures et l'en-tête Veasy importés ; 28 colonnes Veasy reconnues |
| **3. Moteur** | Utilitaires, `pairs`, `rateOf`, contexte ; 163 règles famille par famille (Facturation → Historique), avec tests ; `legacy-parity.mjs` ; test de performance | `npm test` vert, couverture ≥ 90 %, `npm run parity` à 100 %, perf < 3 s |
| **4. Écrans métier** | Contrôle du jour (filtres, regroupements, détail, statuts, exports, exemple) ; Vérifier un acte ; Historique (lot, retrait, sauvegarde, restauration, chronologie patient) ; Règles (export / import) ; Paramètres | Parcours Playwright bout en bout verts |
| **5. Finitions** | Surveillance de dossier (chokidar) et notifications ; sauvegardes automatiques ; assistant de migration v1.6 ; À propos (limites connues, journal des erreurs) ; accessibilité clavier et AA ; arrêt automatique ; raccourci bureau ; démarrage avec Windows ; `LISEZ-MOI.txt` | Release candidate et critères du §14 cochés |

**Ordre de portage des règles en phase 3**, du plus fondamental au plus dépendant :
1. Facturation (`pairs`), puis Administratif et Mutuelle ;
2. Nomenclature (dont `rateOf`), puis Dossier et ODF ;
3. Associations, Médical, Imagerie et Paramédical (séances, compteurs) ;
4. Incompatibilités IC1 à IC5 ;
5. Historique.

---

## 5. Ce que j'attends pour lancer la phase 1

1. Validation (ou correction) des ajustements **S1 à S10**, en particulier **S4** (ajout de `motion` pour les animations).
2. Réponses aux questions **Q1 à Q15** quand c'est possible. Elles ne bloquent pas les phases 1 et 2 ; Q2, Q7 et Q14 sont utiles avant la phase 3.
3. Accord pour télécharger pendant le développement Node 24 portable (nodejs.org), les paquets npm et Chromium pour Playwright. Rien de tout cela n'est utilisé à l'exécution.
