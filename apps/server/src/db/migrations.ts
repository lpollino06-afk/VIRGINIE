/**
 * Migrations SQLite versionnées. Chaque migration est appliquée une seule fois, dans l'ordre,
 * dans une transaction. Ne JAMAIS modifier une migration déjà livrée : en ajouter une nouvelle.
 *
 * Les tables suivent le §6 du cahier des charges.
 */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'schéma initial',
    sql: /* sql */ `
      -- Paramètres généraux : une ligne par clé, valeur JSON.
      CREATE TABLE settings (
        key        TEXT PRIMARY KEY,
        value      TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Praticiens tels qu'exportés, avec spécialité et secteur.
      CREATE TABLE practitioners (
        name       TEXT PRIMARY KEY,
        specialty  TEXT,
        sector     TEXT CHECK (sector IN ('1', '2', 'OPTAM')),
        active     INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Réglages utilisateur des règles (NULL = valeur par défaut du catalogue).
      CREATE TABLE rule_overrides (
        rule_id    TEXT PRIMARY KEY,
        enabled    INTEGER,
        severity   TEXT CHECK (severity IN ('bloq', 'alerte', 'info')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Profils de correspondance des colonnes (Veasy par défaut).
      CREATE TABLE column_mappings (
        profile    TEXT PRIMARY KEY,
        mapping    TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Fichiers importés : on garde l'empreinte, jamais le contenu complet.
      CREATE TABLE imports (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        file_name    TEXT NOT NULL,
        sha256       TEXT NOT NULL,
        imported_at  TEXT NOT NULL DEFAULT (datetime('now')),
        row_count    INTEGER NOT NULL DEFAULT 0,
        period_start TEXT,
        period_end   TEXT,
        in_history   INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX imports_sha256 ON imports (sha256);

      -- Actes non annulés utiles aux contrôles sur l'historique.
      CREATE TABLE history_acts (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        act_key      TEXT NOT NULL UNIQUE,  -- patient|date|code|dents|facture|coefficient|praticien
        patient      TEXT NOT NULL,
        act_date     TEXT NOT NULL,         -- AAAA-MM-JJ
        code         TEXT NOT NULL,
        teeth        TEXT NOT NULL DEFAULT '',
        invoice      TEXT NOT NULL DEFAULT '',
        coef         REAL,
        practitioner TEXT NOT NULL DEFAULT '',
        specialty    TEXT NOT NULL DEFAULT '',
        amount       REAL,
        nir          TEXT NOT NULL DEFAULT '',
        birth_date   TEXT,
        semester     TEXT NOT NULL DEFAULT '',
        source       TEXT NOT NULL DEFAULT '', -- nom du fichier d'origine
        import_id    INTEGER REFERENCES imports (id) ON DELETE SET NULL,
        added_at     TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX history_acts_patient ON history_acts (patient);
      CREATE INDEX history_acts_patient_code ON history_acts (patient, code);
      CREATE INDEX history_acts_import ON history_acts (import_id);

      -- Historique des contrôles effectués.
      CREATE TABLE runs (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at    TEXT NOT NULL DEFAULT (datetime('now')),
        import_id     INTEGER REFERENCES imports (id) ON DELETE SET NULL,
        file_name     TEXT NOT NULL DEFAULT '',
        row_count     INTEGER NOT NULL DEFAULT 0,
        patient_count INTEGER NOT NULL DEFAULT 0,
        invoice_count INTEGER NOT NULL DEFAULT 0,
        bloq_count    INTEGER NOT NULL DEFAULT 0,
        alerte_count  INTEGER NOT NULL DEFAULT 0,
        info_count    INTEGER NOT NULL DEFAULT 0,
        duration_ms   INTEGER NOT NULL DEFAULT 0
      );

      -- Suivi des points : vu / corrigé / justifié, avec commentaire (survit à une réimportation).
      CREATE TABLE issue_status (
        issue_key  TEXT PRIMARY KEY,
        status     TEXT NOT NULL CHECK (status IN ('vu', 'corrige', 'justifie')),
        comment    TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Versions des référentiels chargés.
      CREATE TABLE ref_versions (
        name           TEXT PRIMARY KEY,
        version        TEXT NOT NULL,
        effective_date TEXT,
        source         TEXT NOT NULL DEFAULT '',
        loaded_at      TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Référentiels (chargés depuis data-seed/ en phase 2).
      CREATE TABLE ccam_codes (
        code         TEXT PRIMARY KEY,
        label        TEXT NOT NULL,
        tariff       REAL,
        tariff2      REAL,
        subparagraph TEXT NOT NULL DEFAULT '',
        flags        TEXT NOT NULL DEFAULT '',
        exo          TEXT NOT NULL DEFAULT '',
        grp          TEXT NOT NULL DEFAULT '',
        modifiers    TEXT NOT NULL DEFAULT '',
        gestures     TEXT NOT NULL DEFAULT '',
        notes        TEXT NOT NULL DEFAULT '',
        act_type     TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE ngap_letters (
        letter TEXT PRIMARY KEY,
        label  TEXT NOT NULL
      );

      CREATE TABLE ngap_codes (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        letter          TEXT NOT NULL,
        alt_letter      TEXT NOT NULL DEFAULT '',
        coef            REAL,
        prior_agreement INTEGER NOT NULL DEFAULT 0,
        label           TEXT NOT NULL,
        section         TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX ngap_codes_letter ON ngap_codes (letter);

      -- Tarifs NGAP datés : origine 'seed' (livré) ou 'user' (saisi dans l'écran Nomenclatures).
      CREATE TABLE tariffs (
        code           TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        value          REAL NOT NULL,
        origin         TEXT NOT NULL DEFAULT 'seed' CHECK (origin IN ('seed', 'user')),
        source         TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (code, effective_date, origin)
      );

      CREATE TABLE hlf_ceilings (
        code           TEXT PRIMARY KEY,
        basket         TEXT NOT NULL,
        ceiling        REAL NOT NULL,
        effective_date TEXT NOT NULL
      );

      CREATE TABLE c2s_max (
        code                  TEXT PRIMARY KEY,
        codification          TEXT NOT NULL,
        responsibility_tariff REAL NOT NULL,
        max_tariff            REAL NOT NULL,
        effective_date        TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: 'référentiels : recherche, origine, C2S orthodontie',
    sql: /* sql */ `
      -- Origine d'un référentiel : livré avec le logiciel ('seed') ou importé par l'utilisateur ('user').
      ALTER TABLE ref_versions ADD COLUMN origin TEXT NOT NULL DEFAULT 'seed' CHECK (origin IN ('seed', 'user'));

      -- Texte normalisé (sans accents, minuscules) pour la recherche dans les nomenclatures.
      ALTER TABLE ccam_codes ADD COLUMN search TEXT NOT NULL DEFAULT '';
      ALTER TABLE ngap_codes ADD COLUMN search TEXT NOT NULL DEFAULT '';
      ALTER TABLE ngap_letters ADD COLUMN search TEXT NOT NULL DEFAULT '';

      -- Tarifs C2S de l'orthodontie, par coefficient TO.
      CREATE TABLE c2s_odf (
        coef                  REAL PRIMARY KEY,
        label                 TEXT NOT NULL,
        responsibility_tariff REAL NOT NULL,
        max_tariff            REAL NOT NULL,
        effective_date        TEXT NOT NULL
      );
    `,
  },
  {
    version: 3,
    name: 'plusieurs centres : données séparées par centre, créneaux des extracts',
    sql: /* sql */ `
      -- Centres suivis. Le centre n° 1 reprend le nom et toutes les données existantes.
      CREATE TABLE centres (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT NOT NULL,
        position   INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO centres (id, name, position) VALUES (
        1,
        COALESCE((SELECT json_extract(value, '$') FROM settings WHERE key = 'centreName' AND json_extract(value, '$') <> ''), 'Mon centre'),
        1
      );

      -- Paramètres : centre_id = 0 pour les réglages du logiciel (arrêt automatique, démarrage Windows).
      CREATE TABLE settings_v3 (
        centre_id  INTEGER NOT NULL,
        key        TEXT NOT NULL,
        value      TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (centre_id, key)
      );
      INSERT INTO settings_v3 (centre_id, key, value, updated_at)
        SELECT CASE WHEN key IN ('autoStopHours', 'startWithWindows') THEN 0 ELSE 1 END, key, value, updated_at
        FROM settings WHERE key <> 'centreName';
      DROP TABLE settings;
      ALTER TABLE settings_v3 RENAME TO settings;

      CREATE TABLE practitioners_v3 (
        centre_id  INTEGER NOT NULL REFERENCES centres (id) ON DELETE CASCADE,
        name       TEXT NOT NULL,
        specialty  TEXT,
        sector     TEXT CHECK (sector IN ('1', '2', 'OPTAM')),
        active     INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (centre_id, name)
      );
      INSERT INTO practitioners_v3 SELECT 1, name, specialty, sector, active, updated_at FROM practitioners;
      DROP TABLE practitioners;
      ALTER TABLE practitioners_v3 RENAME TO practitioners;

      CREATE TABLE rule_overrides_v3 (
        centre_id  INTEGER NOT NULL REFERENCES centres (id) ON DELETE CASCADE,
        rule_id    TEXT NOT NULL,
        enabled    INTEGER,
        severity   TEXT CHECK (severity IN ('bloq', 'alerte', 'info')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (centre_id, rule_id)
      );
      INSERT INTO rule_overrides_v3 SELECT 1, rule_id, enabled, severity, updated_at FROM rule_overrides;
      DROP TABLE rule_overrides;
      ALTER TABLE rule_overrides_v3 RENAME TO rule_overrides;

      CREATE TABLE issue_status_v3 (
        centre_id  INTEGER NOT NULL REFERENCES centres (id) ON DELETE CASCADE,
        issue_key  TEXT NOT NULL,
        status     TEXT NOT NULL CHECK (status IN ('vu', 'corrige', 'justifie')),
        comment    TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (centre_id, issue_key)
      );
      INSERT INTO issue_status_v3 SELECT 1, issue_key, status, comment, updated_at FROM issue_status;
      DROP TABLE issue_status;
      ALTER TABLE issue_status_v3 RENAME TO issue_status;

      -- Imports : centre et créneau de l'extract (« midi » = mi-journée, « soir » = fin de journée).
      ALTER TABLE imports ADD COLUMN centre_id INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE imports ADD COLUMN slot TEXT CHECK (slot IN ('midi', 'soir'));
      CREATE INDEX imports_centre ON imports (centre_id, imported_at);

      CREATE TABLE history_acts_v3 (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        centre_id    INTEGER NOT NULL REFERENCES centres (id) ON DELETE CASCADE,
        act_key      TEXT NOT NULL,
        patient      TEXT NOT NULL,
        act_date     TEXT NOT NULL,
        code         TEXT NOT NULL,
        teeth        TEXT NOT NULL DEFAULT '',
        invoice      TEXT NOT NULL DEFAULT '',
        coef         REAL,
        practitioner TEXT NOT NULL DEFAULT '',
        specialty    TEXT NOT NULL DEFAULT '',
        amount       REAL,
        nir          TEXT NOT NULL DEFAULT '',
        birth_date   TEXT,
        semester     TEXT NOT NULL DEFAULT '',
        source       TEXT NOT NULL DEFAULT '',
        import_id    INTEGER REFERENCES imports (id) ON DELETE SET NULL,
        added_at     TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (centre_id, act_key)
      );
      INSERT INTO history_acts_v3 (centre_id, act_key, patient, act_date, code, teeth, invoice, coef, practitioner,
        specialty, amount, nir, birth_date, semester, source, import_id, added_at)
        SELECT 1, act_key, patient, act_date, code, teeth, invoice, coef, practitioner,
          specialty, amount, nir, birth_date, semester, source, import_id, added_at FROM history_acts;
      DROP TABLE history_acts;
      ALTER TABLE history_acts_v3 RENAME TO history_acts;
      CREATE INDEX history_acts_patient ON history_acts (centre_id, patient);
      CREATE INDEX history_acts_patient_code ON history_acts (centre_id, patient, code);
      CREATE INDEX history_acts_import ON history_acts (import_id);

      -- Contrôles effectués : centre, créneau et lignes bloquantes (écran d'accueil).
      ALTER TABLE runs ADD COLUMN centre_id INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE runs ADD COLUMN slot TEXT;
      ALTER TABLE runs ADD COLUMN blocking_lines INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE runs ADD COLUMN alert_lines INTEGER NOT NULL DEFAULT 0;
      CREATE INDEX runs_centre ON runs (centre_id, created_at);
    `,
  },
  {
    version: 4,
    name: 'antécédents des patients (dossier patient), par centre',
    sql: /* sql */ `
      -- Fichiers d'antécédents importés : empreinte et compteurs seulement (pas le contenu).
      CREATE TABLE antecedent_imports (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        centre_id   INTEGER NOT NULL REFERENCES centres (id) ON DELETE CASCADE,
        file_name   TEXT NOT NULL,
        sha256      TEXT NOT NULL,
        row_count   INTEGER NOT NULL DEFAULT 0,
        added       INTEGER NOT NULL DEFAULT 0,
        imported_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX antecedent_imports_centre ON antecedent_imports (centre_id, imported_at);

      -- Antécédents : seuls les champs utiles au contrôle (dossier, date, type, libellé, dents, code).
      -- Chaque import s'ajoute ; une ligne identique n'est enregistrée qu'une fois.
      CREATE TABLE antecedents (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        centre_id   INTEGER NOT NULL REFERENCES centres (id) ON DELETE CASCADE,
        entry_key   TEXT NOT NULL,
        patient     TEXT NOT NULL,
        entry_date  TEXT,
        kind        TEXT NOT NULL DEFAULT '',
        label       TEXT NOT NULL DEFAULT '',
        teeth       TEXT NOT NULL DEFAULT '',
        code        TEXT NOT NULL DEFAULT '',
        import_id   INTEGER REFERENCES antecedent_imports (id) ON DELETE SET NULL,
        added_at    TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (centre_id, entry_key)
      );
      CREATE INDEX antecedents_patient ON antecedents (centre_id, patient);
      CREATE INDEX antecedents_import ON antecedents (import_id);
    `,
  },
];

/** Version du schéma attendue par cette version de l'application. */
export const LATEST_SCHEMA_VERSION = MIGRATIONS.at(-1)?.version ?? 0;
