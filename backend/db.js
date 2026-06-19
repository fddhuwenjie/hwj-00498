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

    CREATE TABLE IF NOT EXISTS herb_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      herb_id INTEGER NOT NULL,
      batch_no TEXT NOT NULL,
      supplier TEXT,
      inbound_date TEXT DEFAULT CURRENT_TIMESTAMP,
      expiry_date TEXT,
      inbound_grams REAL NOT NULL DEFAULT 0,
      remaining_grams REAL NOT NULL DEFAULT 0,
      unit_price REAL DEFAULT 0,
      location TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (herb_id) REFERENCES herbs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS prescription_dispensing (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_id INTEGER NOT NULL,
      decoction_id INTEGER NOT NULL,
      herb_id INTEGER NOT NULL,
      herb_name TEXT,
      herb_batch_id INTEGER NOT NULL,
      batch_no TEXT,
      deducted_grams REAL NOT NULL DEFAULT 0,
      unit_price REAL DEFAULT 0,
      operator TEXT,
      operated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      rollback_flag INTEGER DEFAULT 0,
      rollback_at TEXT,
      rollback_operator TEXT,
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE,
      FOREIGN KEY (decoction_id) REFERENCES decoctions(id) ON DELETE CASCADE,
      FOREIGN KEY (herb_id) REFERENCES herbs(id),
      FOREIGN KEY (herb_batch_id) REFERENCES herb_batches(id)
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      herb_id INTEGER NOT NULL,
      herb_batch_id INTEGER,
      transaction_type TEXT NOT NULL,
      change_grams REAL NOT NULL DEFAULT 0,
      remaining_grams REAL NOT NULL DEFAULT 0,
      prescription_id INTEGER,
      decoction_id INTEGER,
      dispensing_id INTEGER,
      operator TEXT,
      operated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      notes TEXT,
      FOREIGN KEY (herb_id) REFERENCES herbs(id),
      FOREIGN KEY (herb_batch_id) REFERENCES herb_batches(id),
      FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
      FOREIGN KEY (decoction_id) REFERENCES decoctions(id),
      FOREIGN KEY (dispensing_id) REFERENCES prescription_dispensing(id)
    );

    CREATE INDEX IF NOT EXISTS idx_herb_batches_herb_id ON herb_batches(herb_id);
    CREATE INDEX IF NOT EXISTS idx_herb_batches_expiry ON herb_batches(expiry_date);
    CREATE INDEX IF NOT EXISTS idx_herb_batches_status ON herb_batches(status);
    CREATE INDEX IF NOT EXISTS idx_dispensing_prescription ON prescription_dispensing(prescription_id);
    CREATE INDEX IF NOT EXISTS idx_dispensing_decoction ON prescription_dispensing(decoction_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_herb ON inventory_transactions(herb_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_batch ON inventory_transactions(herb_batch_id);
  `);
}

function migratePrescriptionCancelFields() {
  const columns = db.prepare("PRAGMA table_info(prescriptions)").all();
  const colNames = columns.map(c => c.name);
  
  if (!colNames.includes('cancelled_at')) {
    db.prepare("ALTER TABLE prescriptions ADD COLUMN cancelled_at TEXT");
  }
  if (!colNames.includes('cancelled_operator')) {
    db.prepare("ALTER TABLE prescriptions ADD COLUMN cancelled_operator TEXT");
  }
  if (!colNames.includes('cancel_reason')) {
    db.prepare("ALTER TABLE prescriptions ADD COLUMN cancel_reason TEXT");
  }
}

function migrateBatchData() {
  const tableCheck = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='herb_batches'").get();
  if (!tableCheck) return;

  const batchCount = db.prepare('SELECT COUNT(*) as count FROM herb_batches').get().count;
  if (batchCount > 0) return;

  const herbs = db.prepare('SELECT * FROM herbs').all();
  if (herbs.length === 0) return;

  const insertBatch = db.prepare(`
    INSERT INTO herb_batches (herb_id, batch_no, supplier, inbound_date, expiry_date, inbound_grams, remaining_grams, unit_price, location, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `);

  const insertTransaction = db.prepare(`
    INSERT INTO inventory_transactions (herb_id, herb_batch_id, transaction_type, change_grams, remaining_grams, operator, notes)
    VALUES (?, ?, 'initial_migration', ?, ?, '系统迁移', '初始库存迁移为默认批次')
  `);

  const transaction = db.transaction(() => {
    for (const herb of herbs) {
      const batchNo = herb.batch_no || `DEFAULT-${herb.id}-${Date.now()}`;
      const inboundDate = herb.created_at ? herb.created_at.split(' ')[0] : new Date().toISOString().split('T')[0];
      
      const info = insertBatch.run(
        herb.id,
        batchNo,
        herb.supplier || '默认供应商',
        inboundDate,
        herb.expiry_date,
        herb.stock || 0,
        herb.stock || 0,
        herb.price || 0,
        '默认库位'
      );

      insertTransaction.run(
        herb.id,
        info.lastInsertRowid,
        herb.stock || 0,
        herb.stock || 0
      );
    }
  });

  transaction();
  console.log(`批次数据迁移完成，共迁移 ${herbs.length} 味药材的默认批次`);
}

module.exports = { db, initDatabase, migrateBatchData, migratePrescriptionCancelFields };
