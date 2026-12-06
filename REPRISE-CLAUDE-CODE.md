# Reprise du projet sur un autre poste (Claude Code)

Ce document permet à une nouvelle session Claude Code, sur un autre PC, de reprendre le projet
sans l'historique des conversations précédentes. **Claude : lis-le en entier avant toute action.**

Ordre de lecture :

1. `CLAUDE.md` : règles permanentes, commandes, pièges connus (chargé automatiquement).
2. `PROMPT-REFONTE.md` : cahier des charges complet (section 13 : plan par phases).
3. Ce fichier : installation du poste et état du projet.
4. `docs/JOURNAL-PHASES.md` : ce qui a été fait, vérifié et décidé, phase par phase.
5. `docs/QUESTIONS-METIER.md` : questions ouvertes posées à l'utilisateur (ne jamais deviner une règle).

---

## 1. Installer le poste (une fois)

Prérequis : Windows 10/11 et **Git**. Node.js n'a pas besoin d'être installé : le projet utilise un
Node portable dans `runtime/` (non versionné, recréé par un script).

```powershell
git clone https://github.com/lpollino06-afk/VIRGINIE.git "Control Facturation"
cd "Control Facturation"

# Node portable (v24.23.0, vérifié par SHA-256) dans runtime/
powershell -ExecutionPolicy Bypass -File scripts/installer-node.ps1

# Dans CHAQUE session PowerShell :
$env:Path="$PWD\runtime;$env:Path"

npm install
npx playwright install chromium   # navigateur des tests e2e (une fois)
```

Vérifier que tout est vert avant de modifier quoi que ce soit :

```powershell
npm run typecheck; npm run lint; npm test    # 479 tests unitaires
npm run build; npm run e2e                   # 21 tests e2e sur app/ construit
```

Pour lancer le logiciel : `npm run dev` (développement) ou `npm run build` puis `start.bat`.

### Ce qui n'est PAS dans le dépôt (normal)

| Élément | Comment le retrouver |
| --- | --- |
| `runtime/` (Node portable) | `scripts/installer-node.ps1` |
| `node_modules/` | `npm install` |
| `app/` (application construite) | `npm run build` |
| `dist/` (zip distribuable) | `npm run release` |
| `.cache/` (zip Node de la release) | recréé par `npm run release` |
| Données de l'utilisateur (base SQLite, rapports, sauvegardes) | restent sur le poste d'origine, dans `%LOCALAPPDATA%\ControleFacturation` ; jamais dans Git |
| « Refonte controle facturation - kit Claude Code.zip » | kit d'origine, déjà décompressé dans le dépôt |

---

## 2. État du projet (au 06/12/2026)

Version : `2.0.0-alpha.1`. Toutes les phases du plan (section 13 du prompt) sont livrées :

| Étape | État |
| --- | --- |
| Phase 0 : analyse du legacy | livrée (`docs/ANALYSE-LEGACY.md`, `docs/PLAN.md`) |
| Phase 1 : socle (serveur, front, start/stop.bat) | livrée |
| Phase 2 : import et référentiels | validée |
| Phase 3 : moteur de règles, 163 règles, parité legacy | livrée |
| Phase 4 : écrans métier | livrée |
| Phase 5 : distribution (release zip, raccourci) | livrée |
| Multi-centres et écran Accueil (suivi des extracts mi-journée / fin de journée) | livré, validé par l'utilisateur |
| Antécédents des patients (import par centre, règles AT1 et AT2) | livré, **en attente de retour utilisateur** |

### En attente de l'utilisateur

- **Q18** (`docs/QUESTIONS-METIER.md`) : en-tête réel du fichier d'antécédents exporté par le logiciel
  du centre. Les colonnes sont aujourd'hui reconnues par alias (`ANTECEDENT_FIELDS` dans
  `packages/shared/src/antecedents.ts`) et réglables à l'écran ; à ajuster dès réception.
- **Q19** : règles exactes voulues pour les antécédents. AT1 (alerte : acte sur une dent notée absente)
  et AT2 (info : antécédent à rapprocher) sont des propositions, avec mots-clés réglables par centre.
- Q1 à Q17 : points d'arbitrage sur des comportements hérités du legacy (conservés tels quels).

Prochaine étape : attendre ces réponses, puis ajuster. Ne pas inventer de règle ni de tarif.

---

## 3. Carte du code

| Dossier | Rôle |
| --- | --- |
| `packages/shared` | types, schémas Zod, correspondance des colonnes (exports, antécédents) |
| `packages/engine` | moteur de règles pur (aucune E/S) : `src/rules/*.ts`, `src/registry.ts` |
| `apps/server` | Fastify + node:sqlite : routes, services, migrations (`src/db/migrations.ts`, v1 à v4) |
| `apps/web` | React 19 + Vite + Tailwind v4 : écrans dans `src/pages/` |
| `scripts/` | build, release, dev, import CCAM, extraction des référentiels du legacy, installation de Node |
| `data-seed/` | référentiels datés avec leur source (NGAP, CCAM, tarifs, plafonds HLF, C2S) |
| `fixtures/` | jeux d'essai FICTIFS du kit (ne pas modifier) ; `fixtures/nouveau/` : ceux de la refonte |
| `legacy/` | application d'origine v1.6 = logique métier de référence (ne pas modifier) |
| `docs/sources/` | documents officiels ameli (ne pas modifier) |
| `e2e/` | tests Playwright |

Repères utiles :

- Une règle legacy = `origin: 'legacy'` (163, verrouillées par les tests de catalogue et de parité).
  Une règle propre à la refonte = `REFONTE_CATALOGUE` (`origin: 'refonte'`, catégorie dédiée).
- Toute donnée propre à un centre porte `centre_id` ; voir les pièges « Multi-centres » de `CLAUDE.md`.
- Nouvelle évolution de la base = nouvelle migration (jamais modifier une migration existante) ;
  une sauvegarde automatique est faite avant migration.
- Chaque évolution livrée est consignée dans `docs/JOURNAL-PHASES.md` (Fait / Vérifié / Décisions).

---

## 4. Méthode de travail attendue

- Répondre et documenter en **français** ; libellés affichés en français.
- Avancer par étape et **s'arrêter pour validation** à la fin de chacune.
- En cas de doute sur une règle métier : l'ajouter dans `docs/QUESTIONS-METIER.md`, ne pas deviner.
- Avant de rendre la main : `npm run format`, `typecheck`, `lint`, `test`, `build`, `e2e` tous verts.
- Test manuel du serveur construit : **jamais sur le port 5178** (instance réelle de l'utilisateur) ;
  utiliser `$env:CFS_PORT='5300'` et un `CFS_DATA_DIR` jetable, arrêt par `node app/launch.mjs --stop`.

## 5. Git : le dépôt est PUBLIC

- **Aucune donnée réelle de patient** (noms, NIR, n° de dossier réels, exports Veasy, bases `.sqlite`,
  journaux) ne doit jamais être ajoutée : le `.gitignore` exclut déjà `.data/`, `*.sqlite`, `*.log`, `*.zip`.
  Vérifier `git status` avant chaque commit.
- Les exemples de fichiers fournis par l'utilisateur pour Q18 doivent être rendus fictifs avant d'aller
  dans `fixtures/nouveau/`.
- Commits petits et en français, puis `git push`.
