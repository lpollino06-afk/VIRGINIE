# CLAUDE.md : règles permanentes du projet

Projet : refonte de « Contrôle facturation santé » en web app locale Windows (lancée par `start.bat`).
Le cahier des charges complet est dans **PROMPT-REFONTE.md** : lis-le au début de chaque session.
Nouveau poste ou nouvelle session sans historique : lis aussi **REPRISE-CLAUDE-CODE.md** (installation, état du projet).
Dépôt Git **public** : https://github.com/lpollino06-afk/VIRGINIE (jamais de donnée patient).

## Règles de travail
- Réponds et documente **en français**. Le code (identifiants) peut être en anglais, mais les libellés affichés sont en français.
- Travaille **phase par phase** (section 13 du prompt) et arrête-toi à la fin de chaque phase pour validation.
- La logique métier de référence est `legacy/controle-facturation.html`. En cas de doute sur une règle, ne devine pas : consigne la question dans `docs/QUESTIONS-METIER.md`.
- Ne modifie jamais `legacy/`, `docs/sources/` ni `fixtures/`.
- Aucune donnée réelle de patient dans le dépôt, les tests ou les journaux.
- Aucune ressource chargée depuis Internet à l'exécution. Le serveur écoute sur 127.0.0.1 uniquement.
- Toute valeur réglementaire (tarif, plafond, liste) est une **donnée datée** dans `data-seed/`, avec sa source.

## Commandes (à tenir à jour)
Node n'est pas installé sur le poste : utiliser le Node portable du dépôt.
En PowerShell, préfixer chaque session par `$env:Path="$PWD\runtime;$env:Path"`.
- `powershell -ExecutionPolicy Bypass -File scripts/installer-node.ps1` : installe ce Node portable dans `runtime/` (après un clone)
- `npm install` : installation
- `npm run dev` : serveur (http://127.0.0.1:5178, données dans `.data/`) et front Vite (http://127.0.0.1:5173)
- `npm run build` : construit `app/` (front + `server.mjs` + `launch.mjs`) ; ensuite `start.bat` fonctionne dans le dépôt
- `npm test` : tests unitaires (Vitest : moteur, partagé, serveur) ; les fichiers `perf.test.ts` forment un projet « performance » lancé après les autres, seul (mesures sans concurrence)
- `npm run typecheck` / `npm run lint` / `npm run format` : qualité (TypeScript strict, ESLint, Prettier)
- `npm run e2e` : tests Playwright sur `app/` construit (bloque toute requête hors 127.0.0.1) ; `CFS_SHOTS=<dossier>` produit des captures
- `npm run parity` : comparaison avec le legacy sur `fixtures/` (phase 3)
- `npm run import-ccam -- [fichier.xls] [--verifier]` : convertit une CCAM ameli en `data-seed/ccam-vXX.json` (`--verifier` compare à `legacy/ccam.json`)
- `npm run extract-legacy` : régénère les référentiels `data-seed/*.json` extraits du legacy (NGAP, tarifs, HLF, C2S, types d'actes)
- `npm run release` : zip distribuable dans `dist/` (Node officiel vérifié par SHA-256)
- `npm run make-icon` : régénère `apps/web/public/icone.ico` depuis `favicon.svg` (si le logo change)
- `creer-raccourci.bat` (ou `node app/launch.mjs --raccourci`) : raccourci Bureau

## Pièges connus
- Tailwind v4 ignore les chemins du `.gitignore` : y ancrer les dossiers de build à la racine (`/app/`, `/dist/`).
- npm 11 n'exécute pas les scripts d'installation non approuvés : esbuild n'en a pas besoin (binaire en dépendance optionnelle).
- L'outil d'écriture de fichiers peut transformer les échappements `\uXXXX` en caractères réels (BOM, accents combinants) : vérifier les expressions régulières après écriture.
- Vite : `assetsInlineLimit: 0` est obligatoire (la CSP `font-src 'self'` bloque les polices intégrées en `data:`).
- Le contenu des exports reste en mémoire (service `ImportService`) ; seule l'empreinte va en base.
- L'import (`POST /api/imports`) lance aussitôt le contrôle : un test d'import mesure donc la chaîne complète.
- Tests e2e : la base temporaire est partagée par tous les fichiers (ordre alphabétique) ; ne pas supposer un écran vide.
- Multi-centres : toute donnée propre à un centre porte `centre_id` ; les routes passent par `scopeOf` / `centreIdOf` (en-tête `x-cfs-centre`, ou `?centre=` pour les liens). Réglages communs au logiciel : `centre_id = 0` (`GLOBAL_KEYS`). Le front ajoute l'en-tête tout seul (`lib/centre.ts`) ; une nouvelle clé de cache commune à tous les centres va dans `SHARED_KEYS` (`CentreProvider`).
- Règles propres à la refonte (Antécédents AT1, AT2) : `REFONTE_CATALOGUE` dans `packages/engine/src/rules/antecedents.ts`, `origin: 'refonte'`. Les tests de catalogue et de parité filtrent `origin === 'legacy'` (163 règles).
- Les outils transforment aussi `\uXXXX` dans les commandes PowerShell : construire la barre oblique avec `[char]92`.
- `/` est l'Accueil, le Contrôle est sur `/controle`. En e2e, attendre le bouton « Importer l’export » avant Ctrl+O (le cadre attend la liste des centres).
- Ne jamais lancer de test de fumée sur le port 5178 (instance de l'utilisateur) : utiliser `CFS_PORT=5300` et un `CFS_DATA_DIR` jetable.

## Définition de « terminé » pour une règle
Elle est portée dans `packages/engine/src/rules/`, avec un test positif et un test négatif, et la parité legacy est OK.
