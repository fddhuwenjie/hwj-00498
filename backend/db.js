const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'data.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS herbs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      alias TEXT,
      nature TEXT,
      meridians TEXT,
      effects TEXT,
      contraindications TEXT,
      min_dose REAL,
      max_dose REAL,
      stock REAL DEFAULT 0,
      price REAL DEFAULT 0,
      supplier TEXT,
      batch_no TEXT,
      expiry_date TEXT,
      threshold REAL DEFAULT 100,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS formulas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      symptoms TEXT,
      decoction_method TEXT,
      frequency TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS formula_herbs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formula_id INTEGER NOT NULL,
      herb_id INTEGER NOT NULL,
      dose REAL NOT NULL,
      FOREIGN KEY (formula_id) REFERENCES formulas(id) ON DELETE CASCADE,
      FOREIGN KEY (herb_id) REFERENCES herbs(id)
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      age INTEGER,
      gender TEXT,
      phone TEXT,
      address TEXT,
      medical_history TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      formula_id INTEGER,
      chief_complaint TEXT,
      diagnosis TEXT,
      total_dose REAL DEFAULT 0,
      total_cost REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (patient_id) REFERENCES patients(id),
      FOREIGN KEY (formula_id) REFERENCES formulas(id)
    );

    CREATE TABLE IF NOT EXISTS prescription_herbs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_id INTEGER NOT NULL,
      herb_id INTEGER NOT NULL,
      herb_name TEXT,
      dose REAL NOT NULL,
      price REAL,
      is_modified INTEGER DEFAULT 0,
      dose_reason TEXT,
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE,
      FOREIGN KEY (herb_id) REFERENCES herbs(id)
    );

    CREATE TABLE IF NOT EXISTS decoctions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_id INTEGER NOT NULL,
      soak_time INTEGER DEFAULT 30,
      first_boil_time INTEGER DEFAULT 30,
      second_boil_time INTEGER DEFAULT 20,
      heat_level TEXT DEFAULT 'medium',
      output_volume REAL,
      operator TEXT,
      start_time TEXT,
      finish_time TEXT,
      status TEXT DEFAULT 'pending_material',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id)
    );

    CREATE TABLE IF NOT EXISTS follow_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_id INTEGER NOT NULL,
      patient_id INTEGER NOT NULL,
      symptom_change TEXT,
      score INTEGER,
      has_adverse_reaction INTEGER DEFAULT 0,
      adverse_reaction_detail TEXT,
      notes TEXT,
      follow_up_date TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );
  `);
}

module.exports = { db, initDatabase };
