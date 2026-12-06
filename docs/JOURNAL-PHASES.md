# Journal des phases

## Phase 0 — Analyse (06/12/2026) — livrée
`docs/ANALYSE-LEGACY.md`, `docs/QUESTIONS-METIER.md` (Q1–Q15), `docs/PLAN.md` (ajustements S1–S10).
Validée par l'utilisateur (« autorisation complète »), y compris l'ajout de `motion` et les téléchargements de développement.

## Phase 1 — Socle (06/12/2026) — à valider

### Fait
- **Monorepo** npm workspaces : `packages/shared`, `packages/engine` (squelette pur + types), `apps/server`, `apps/web`.
  TypeScript strict partout, ESLint (dont la règle « moteur pur » : aucun import Node dans `packages/engine/src`), Prettier.
- **Node 24.23.0 portable** dans `runtime/` (SHA-256 vérifiée), utilisé aussi pour le développement.
- **Serveur Fastify** sur 127.0.0.1 uniquement :
  - contrôle de l'en-tête `Host` et de l'origine (anti DNS rebinding), CSP `default-src 'self'`, pas de CORS ;
  - `GET /api/health`, `POST /api/shutdown` (127.0.0.1 + jeton local), `GET /api/about`, `GET/PUT /api/settings` ;
  - SQLite (`node:sqlite`) avec migrations versionnées (toutes les tables du §6 + `issue_status`), sauvegarde avant migration et sauvegarde quotidienne (30 jours) ;
  - journaux quotidiens tournants (10 fichiers), sans donnée patient (modèle de route, jamais l'URL réelle) ;
  - instance unique ; port 5178 ou suivants (+10) ; `port.txt`, `serveur.pid`, `jeton.txt` dans le dossier de données.
- **Lanceur** `app/launch.mjs` + `start.bat` / `stop.bat` : serveur détaché sans console, attente de `/api/health` (30 s), ouverture du navigateur, messages clairs en français, arrêt de secours par PID.
- **Front React** :
  - design system « bordereau de contrôle » (clair et sombre AA) ;
  - barre latérale animée et repliable, transitions entre écrans ;
  - raccourcis `/`, `Ctrl+O`, `J`/`K`, `Entrée`, `Échap` ;
  - maquette cliquable du Contrôle du jour (données fictives) : zone de dépôt animée, progression, compteurs animés, tampon, filtres, panneau de détail ;
  - « À propos » et « Paramètres » (nom du centre) branchés sur l'API ;
  - autres écrans en « prévu en phase N ».
- **Build** : `scripts/build.mjs` (Vite + esbuild → `app/`), `scripts/build-release.mjs` (zip de 34,8 Mo, cible < 60 Mo).
- **Tests** : 16 tests Vitest (sécurité, arrêt, paramètres, migrations, catalogue) ; 5 tests Playwright (navigation, maquette, clavier, thème, paramètres) avec **blocage de toute requête hors 127.0.0.1**.

### Vérifié
- Zip décompressé dans un dossier vierge, sans Node installé : prêt en environ 1 s ; second lancement sans second serveur ; `stop.bat` ; repli sur 5179 si 5178 est occupé.

### Décisions
- Lanceur en Node (et non en batch pur) pour la recherche d'instance, l'attente et les messages.
- `style-src 'unsafe-inline'` dans la CSP : nécessaire aux styles posés par Radix et `motion` ; aucun script en ligne n'est autorisé.
- Version 2.0.0-alpha.1.

### Retouches demandées après la première présentation
- Interface plus claire et moins « Claude » :
  - fond gris-bleu très clair (`#f6f8fb`, pas blanc), cartes blanches, barre latérale blanche ;
  - bleu médical (`#1d5bd8`) comme couleur principale ;
  - titres en Plus Jakarta Sans à la place de la serif Source Serif 4 ;
  - surtitre discret à la place de l'onglet rouge.
- Indicateurs refaits en un **panneau de synthèse** :
  - statut du contrôle ;
  - barre segmentée « bloquantes / à vérifier / conformes » avec légende chiffrée ;
  - quatre indicateurs à pastille d'icône, chiffres dans la couleur du texte ;
  - le tampon incliné est supprimé.

  Les couleurs de remplissage des gravités sont validées pour le daltonisme, en clair comme en sombre.
- Nouveau logo : ligne de pouls terminée par une coche, sur un dégradé bleu → turquoise (favicon compris).
- Vite n'intègre plus de fichiers en `data:` (`assetsInlineLimit: 0`), sinon la CSP stricte bloquait les petites polices.

Validée par l'utilisateur (« go pour la phase 2 »).

### Reste / limites (phase 1)
- Git n'est pas installé sur le poste : dépôt non initialisé (`.gitignore` prêt).
- Icône `.ico` pour les raccourcis, arrêt automatique, démarrage avec Windows : phase 5.
- ESLint 9 est signalé comme obsolète par npm : passage à ESLint 10 à prévoir.

## Phase 2 — Import et référentiels (06/12/2026) — validée

### Fait
- **Lecture des exports** (serveur) :
  - CSV et TXT via papaparse, encodage détecté via iconv-lite (UTF-8, Windows-1252, UTF-16 avec ou sans BOM), séparateur `;`, `,` ou tabulation (correction Q1) ;
  - Excel `.xlsx` et `.xls` via SheetJS 0.20.3, installé depuis `cdn.sheetjs.com` ; les cellules date sont converties en JJ/MM/AAAA (correction Q16).
- **Correspondance des colonnes** (`packages/shared/columns.ts`) : les 48 champs et leurs alias repris à l'identique du legacy, même règle de rapprochement, profil Veasy détecté automatiquement. Les corrections manuelles sont enregistrées par profil (table `column_mappings`).
- **Normalisation** (`packages/engine/normalize.ts`) : portage exact de `prep()`, sur des dates civiles indépendantes du fuseau (`dates.ts`) et avec les mêmes lectures de valeurs (`values.ts`).
- **Import** (`ImportService`) :
  - le contenu reste en mémoire pendant la session ; seuls l'empreinte SHA-256 et des compteurs vont en base (table `imports`) ;
  - un réimport du même fichier est reconnu ;
  - les erreurs sont explicites, en français.
- **Référentiels** dans `data-seed/` (datés et sourcés), chargés dans SQLite au démarrage (migration n° 2) :
  - CCAM v84 ;
  - NGAP du 16/11/2026 ;
  - 41 tarifs NGAP datés ;
  - 127 plafonds HLF 2026 ;
  - 62 tarifs C2S dentaires ;
  - 8 tarifs C2S orthodontie ;
  - types d'actes CCAM.

  Une CCAM importée par l'utilisateur n'est jamais écrasée par une CCAM livrée plus ancienne, et les tarifs saisis par le centre sont conservés.
- **Import d'une nouvelle CCAM** (fichier ameli), par l'écran Nomenclatures ou par `npm run import-ccam`. La conversion de `ccam-v84.xls` est **identique** à `legacy/ccam.json`, ce qui résout Q14.
- **Écrans** :
  - **Contrôle du jour** : import réel par glisser-déposer, bouton ou Ctrl+O, puis carte de résultat (chiffres, avertissements) ; la maquette reste accessible par « Voir l'exemple de contrôle ».
  - **Données importées** : chiffres, avertissements, correspondance des colonnes modifiable avec les contrôles concernés, tableau virtualisé des lignes avec filtre.
  - **Nomenclatures** : versions et sources ; recherche CCAM (détail : notes, gestes complémentaires, tarif hors secteur 1, type d'acte) ; recherche NGAP ; tarifs NGAP datés avec ajout et suppression des valeurs du centre ; plafonds HLF ; tarifs C2S.

### Vérifié
- **Tests unitaires (69)** :
  - les 11 fixtures sont importées, toutes lignes comprises, sans colonne indispensable manquante ;
  - l'en-tête Veasy réel donne 28 colonnes sur 48 ;
  - Windows-1252, UTF-16, fichiers tabulés, Excel avec dates ;
  - erreurs, réimport, correction de colonne, absence de contenu en base ;
  - référentiels, tarifs datés, conversion CCAM identique au legacy ;
  - import de 25 000 lignes en environ 0,35 s.
- **Tests de bout en bout (10)** : import par Ctrl+O, Données importées, correction puis rétablissement d'une colonne, fichier incomplet, fichier refusé, Nomenclatures. Aucune requête hors de 127.0.0.1.

### Décisions
- Envoi des fichiers en `application/octet-stream`, avec le nom dans l'en-tête `x-file-name` (pas de multipart, pas de dépendance supplémentaire).
- Tarifs saisis par le centre : valeurs **datées** (Q17).
- Le moteur dépend de `@cfs/shared` (constantes pures) ; aucun accès disque ni réseau dans `packages/engine/src`.

### Reste
- Phase 3 : portage des 163 règles, tests positif et négatif par règle, `npm run parity` (Playwright sur le legacy).

## Phase 3 — Moteur de règles et parité (06/12/2026)

### Fait
- **Moteur pur** (`packages/engine`) :
  - `context.ts` précalcule une fois ce que le legacy calculait au début de `run()` : appariement factures / avoirs, forfaits C2S, historique, séances, taux et modificateurs, branche devis, incompatibilités ;
  - un fichier par famille de règles dans `rules/` (11 familles, 163 règles) ;
  - `registry.ts` fusionne le code et `catalogue.json` (libellé, catégorie, gravité, source, colonnes nécessaires) ;
  - `run.ts` applique les réglages du centre, le dédoublonnage « une fois par séance » du legacy et saute proprement les règles dont une colonne manque (liste affichée à l'utilisateur).
- **Messages identiques au legacy** (points décimaux) : le serveur les met au format français à l'affichage (Q13).
- **Historique** : `history.ts` produit des opérations ordonnées (ajout, remplacement, retrait) ; conversion aller-retour avec le format de sauvegarde v1.6 (`cfs-historique`).
- **Vérifier un acte** (`verify.ts`) et **exemple fictif** (`demo.ts`) passent par le même moteur.
- **Parité** : `npm run parity` pilote le legacy dans Chromium (servi en local, SheetJS intercepté, règles activées par `cfs-params`) et capture ses anomalies. Les résultats de référence sont dans `packages/engine/test/parity/golden/`.
- **Scénarios** : `scripts/generate-rule-scenarios.mjs` écrit 13 scénarios (325 cas) dans `fixtures/nouveau/`, avec la convention patient R+ / R−.

### Vérifié
- **Parité 100 %** : 738 points identiques sur 25 scénarios (les 11 fixtures d'origine et les 13 scénarios générés).
- **Chaque règle (163)** a un cas positif et un cas négatif confirmés par le legacy. Exception : le cas positif de S11 est un test unitaire sans CCAM (voir Q8).
- **Performance** : 25 000 lignes et 200 000 actes d'historique contrôlés en environ 2 s (cible < 3 s).

## Phase 4 — Écrans métier (06/12/2026)

### Fait
- **Serveur** :
  - `controlService` : contrôle de l'export (lancé dès l'import), exemple fictif, suivi des points (vu / corrigé / justifié, avec commentaire, retrouvé au réimport), exports CSV et Excel, rapport enregistré automatiquement ;
  - `historyRepo` : statistiques, import en lot, retrait d'un import, sauvegarde et restauration (format v1.6 compris), vidage protégé (`confirm=VIDER`, sauvegarde de la base avant), purge, chronologie d'un patient ;
  - `configService` : règles (activation, gravité, export / import de la configuration), praticiens (spécialité, secteur, actif) ;
  - surveillance du dossier des exports (chokidar), événements temps réel (SSE), notifications ;
  - raccourci Bureau, démarrage avec Windows, ouverture des dossiers dans l'Explorateur ;
  - reprise des paramètres de la v1.6 (`cfs-params` collé dans Paramètres).
- **Écrans** :
  - **Contrôle du jour** : résultat réel, liste virtualisée, filtres (gravité, catégorie, praticien, suivi), détail avec historique utile du patient et suivi, exports CSV / Excel / PDF (page imprimable `/rapport`) ;
  - **Vérifier un acte** : autocomplétion (codes, patients, praticiens), résultat Autorisé / À vérifier / Non autorisé, date « possible à partir du », historique utile ;
  - **Historique patients** : statistiques, imports, import en lot avec progression, sauvegarde, restauration, purge, vidage (taper VIDER), fiche patient ;
  - **Règles** : recherche, catégorie, gravité par règle (valeur par défaut indiquée), export / import, valeurs par défaut ;
  - **Paramètres** : un formulaire unique avec barre « Enregistrer » ; praticiens ; reprise v1.6 ; raccourci ;
  - **À propos** : boutons d'ouverture des dossiers (données, rapports, sauvegardes, journaux).
- Un export sans colonne indispensable n'est **jamais** annoncé « conforme » : statut « Contrôle incomplet ».
- Les écrans secondaires sont chargés à la demande (ouverture plus rapide).

### Vérifié
- **451 tests unitaires** (moteur, partagé, serveur), dont la parité.
- **15 tests de bout en bout** : import et contrôle immédiat, fichier incomplet, suivi d'un point conservé après rechargement, export CSV, Vérifier un acte, import en lot, sauvegarde, fiche patient, règles modifiées puis rétablies, vidage protégé, paramètres, thème sombre, clavier. Aucune requête hors de 127.0.0.1, aucune erreur de console.

## Phase 5 — Distribution (06/12/2026)

### Fait
- **Icône Windows** `apps/web/public/icone.ico` (16 à 256 px), générée depuis le logo par `npm run make-icon`.
- **`creer-raccourci.bat`** : raccourci Bureau avec l'icône (`app/launch.mjs --raccourci`) ; aussi disponible dans Paramètres.
- **`npm run release`** : zip avec Node officiel vérifié par SHA-256, `app/`, `data-seed/`, `start.bat`, `stop.bat`, `creer-raccourci.bat`, `LISEZ-MOI.txt`.
- **LISEZ-MOI** : raccourci et première utilisation (paramètres, import de l'historique, reprise de la v1.6).

### Reste / limites
- Questions métier ouvertes : Q2 à Q12, Q15 et Q17 (comportement legacy conservé en attendant une décision).
- Git n'est pas installé sur le poste : dépôt non initialisé.

## Multi-centres et accueil (06/12/2026)

Demande : une page d'accueil sobre pour suivre, chaque jour et pour chaque centre suivi, les deux extracts (mi-journée et fin de journée). Choix validés avec l'utilisateur : le centre est choisi à l'import ; tout est séparé par centre (historique, réglages, praticiens, règles) ; le créneau est choisi explicitement ; l'accueil montre le statut et les lignes bloquantes.

### Fait
- **Base** (migration v3, sauvegarde préalable automatique) :
  - table `centres` ; le centre n° 1 reprend le nom du centre déjà saisi (sinon « Mon centre ») ;
  - `centre_id` sur les réglages, praticiens, règles, suivi des points, imports et historique ; les données existantes sont rattachées au centre n° 1 ;
  - réglages communs au logiciel (démarrage avec Windows, arrêt automatique) sous `centre_id = 0` ;
  - `imports.slot` et `runs.slot` (`midi` / `soir`), et `runs.blocking_lines` / `alert_lines` pour l'accueil.
- **Serveur** :
  - `CentreRegistry` : un ensemble de services par centre (import, historique, contrôle) ;
  - le centre arrive par l'en-tête `x-cfs-centre` (ou `?centre=` pour les téléchargements) et le créneau par l'en-tête `x-cfs-slot` ;
  - routes `/api/centres` (liste, ajout, renommage, suppression avec le nom exact, sauvegarde préalable, jamais le dernier centre) et `/api/dashboard` ;
  - une surveillance de dossier par centre : le premier export du jour compte comme mi-journée, les suivants comme fin de journée ;
  - les rapports sont rangés par centre (`rapports\<nom du centre>`).
- **Interface** :
  - **Accueil** (`/`) : date du jour, « N extracts faits sur M », une ligne par centre avec Mi-journée / Fin de journée (« Fait à HH:MM » et lignes bloquantes, ou « À faire » avec un bouton Importer), ajout de centre ;
  - le Contrôle du jour passe à `/controle` ;
  - **sélecteur « Centre affiché »** dans la barre supérieure ; changer de centre recharge les données propres au centre ;
  - **fenêtre d'import** (Ctrl+O, bouton, dépôt de fichier) : centre et extract (mi-journée, fin de journée, hors suivi), avec « déjà fait à … : sera remplacé » ;
  - **Paramètres** : carte « Centres suivis » (ajouter, renommer, afficher, supprimer en tapant le nom) ; section « Logiciel (tous les centres) » ;
  - les écrans Règles et Historique rappellent le centre concerné ;
  - les notifications de la surveillance indiquent le centre, et « Voir » bascule sur ce centre.

### Vérifié
- **461 tests unitaires**. Nouveaux tests serveur : isolation par centre (historique, contrôle, réglages, règles), réglages communs, centre inconnu, accueil (le dernier extract d'un créneau l'emporte, import hors suivi, autre jour), créneau invalide, suppression (nom exact, données effacées, dernier centre protégé), migration d'une base v2.
- **19 tests de bout en bout**, dont l'accueil : ajout de deux centres, import depuis l'accueil, choix dans la fenêtre Ctrl+O, historique séparé, suppression confirmée.

## Antécédents des patients (06/12/2026)

Demande : pouvoir importer, pour chaque centre, les antécédents des 12 derniers mois (un fichier), puis les mises à jour régulières, afin de vérifier que la facturation est cohérente avec le dossier patient. Contrôles demandés : antécédents médicaux et incohérence de dent. Le format du fichier n'est pas encore connu : la fonction est livrée réglable (Q18, Q19).

### Fait
- **Base** (migration v4) : tables `antecedent_imports` (empreinte et compteurs, pas le contenu) et `antecedents` (dossier, date, type, libellé, dents, code), par centre, sans doublon.
- **Partagé** : champs du fichier et alias, reconnaissance des colonnes (même principe que l'export), réglages `antecedentsDentAbsente` et `antecedentsAVerifier`.
- **Moteur** :
  - normalisation des lignes d'antécédents ;
  - catégorie **Antécédents** ;
  - règles **AT1** (soin sur une dent notée absente au dossier) et **AT2** (antécédent à rapprocher de la facturation) ;
  - ces règles sont propres à la refonte (`origin: 'refonte'`), hors catalogue officiel et hors parité ; les 163 règles du legacy sont inchangées.
- **Serveur** : `AntecedentRepo` par centre ; routes `/api/antecedents` (import, colonnes, imports, vidage avec VIDER et sauvegarde) et `/api/patients/:id/antecedents` ; les antécédents des patients du jour sont transmis au contrôle.
- **Interface** :
  - écran **Antécédents** : import, fichiers importés, colonnes corrigeables avec nouvelle lecture du fichier, mots recherchés par AT1 et AT2, antécédents d'un patient, vidage ;
  - les antécédents du patient apparaissent dans le détail d'un point, avec la dent concernée mise en évidence ;
  - écran Règles : badge « Nouveau » sur AT1 et AT2.

### Vérifié
- Tests du moteur : AT1 et AT2, avec cas positifs et négatifs (autre dent, antécédent postérieur, autre patient, prothèse, mot inclus dans un autre mot, liste vide), normalisation et recherche de mots.
- Tests du serveur : ajout sans doublon, lignes sans dossier ignorées, colonnes corrigées puis fichier relu, format refusé, retrait d'un import, vidage protégé, contrôle complet (AT1 et AT2), mots réglés par centre, séparation par centre, catalogue.
- **21 tests de bout en bout**, dont 2 pour l'écran Antécédents.
