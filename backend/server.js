const express = require('express');
const cors = require('cors');
const { db, initDatabase, migrateBatchData, migratePrescriptionCancelFields } = require('./db');
const { seedDatabase } = require('./seed');

const app = express();
const PORT = 8498;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

initDatabase();
seedDatabase();
migrateBatchData();
migratePrescriptionCancelFields();

function getHerbAggregatedStock(herbId) {
  return db.prepare(`
    SELECT 
      COALESCE(SUM(remaining_grams), 0) as total_stock,
      MIN(CASE WHEN status = 'active' AND remaining_grams > 0 THEN expiry_date END) as earliest_expiry
    FROM herb_batches 
    WHERE herb_id = ? AND status = 'active'
  `).get(herbId);
}

function isHerbLowStock(herbId, threshold) {
  const agg = getHerbAggregatedStock(herbId);
  return agg.total_stock <= threshold;
}

function isHerbExpiring(herbId, days = 30) {
  const result = db.prepare(`
    SELECT COUNT(*) as count FROM herb_batches 
    WHERE herb_id = ? AND status = 'active' AND remaining_grams > 0
      AND expiry_date IS NOT NULL 
      AND expiry_date <= date('now', '+' || ? || ' days')
  `).get(herbId, days);
  return result.count > 0;
}

function getHerbWithBatchInfo(herb) {
  const agg = getHerbAggregatedStock(herb.id);
  return {
    ...herb,
    stock: agg.total_stock,
    earliest_expiry: agg.earliest_expiry,
    is_low_stock: agg.total_stock <= (herb.threshold || 100),
    is_expiring: isHerbExpiring(herb.id)
  };
}

// ============ 药材库 ============
app.get('/api/herbs', (req, res) => {
  const { keyword, lowStock, expiring } = req.query;
  let sql = 'SELECT * FROM herbs WHERE 1=1';
  const params = [];

  if (keyword) {
    sql += ' AND (name LIKE ? OR alias LIKE ? OR effects LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  sql += ' ORDER BY name';
  let herbs = db.prepare(sql).all(...params);

  herbs = herbs.map(h => getHerbWithBatchInfo(h));

  if (lowStock === 'true') {
    herbs = herbs.filter(h => h.is_low_stock);
  }

  if (expiring === 'true') {
    herbs = herbs.filter(h => h.is_expiring);
  }

  res.json(herbs);
});

app.get('/api/herbs/:id', (req, res) => {
  const herb = db.prepare('SELECT * FROM herbs WHERE id = ?').get(req.params.id);
  if (!herb) return res.status(404).json({ error: '药材不存在' });
  
  const result = getHerbWithBatchInfo(herb);
  
  const batches = db.prepare(`
    SELECT * FROM herb_batches 
    WHERE herb_id = ? 
    ORDER BY 
      CASE WHEN status = 'active' THEN 0 ELSE 1 END,
      expiry_date ASC NULLS LAST,
      created_at ASC
  `).all(req.params.id);
  
  result.batches = batches;
  res.json(result);
});

app.post('/api/herbs', (req, res) => {
  const { name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold } = req.body;
  
  const insertHerb = db.prepare(`
    INSERT INTO herbs (name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  const insertBatch = db.prepare(`
    INSERT INTO herb_batches (herb_id, batch_no, supplier, inbound_date, expiry_date, inbound_grams, remaining_grams, unit_price, location, status)
    VALUES (?, ?, ?, date('now'), ?, ?, ?, ?, '默认库位', 'active')
  `);
  
  const insertTransaction = db.prepare(`
    INSERT INTO inventory_transactions (herb_id, herb_batch_id, transaction_type, change_grams, remaining_grams, operator, notes)
    VALUES (?, ?, 'inbound', ?, ?, '系统', '药材入库-初始批次')
  `);

  const transaction = db.transaction(() => {
    const info = insertHerb.run(name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock || 0, price || 0, supplier, batch_no, expiry_date, threshold || 100);
    const herbId = info.lastInsertRowid;
    
    if (stock > 0) {
      const batchInfo = insertBatch.run(
        herbId,
        batch_no || `BATCH-${herbId}-${Date.now()}`,
        supplier || '默认供应商',
        expiry_date,
        stock,
        stock,
        price || 0
      );
      insertTransaction.run(herbId, batchInfo.lastInsertRowid, stock, stock);
    }
    
    return herbId;
  });

  const herbId = transaction();
  const herb = db.prepare('SELECT * FROM herbs WHERE id = ?').get(herbId);
  res.status(201).json(getHerbWithBatchInfo(herb));
});

app.put('/api/herbs/:id', (req, res) => {
  const { name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold } = req.body;
  db.prepare(`
    UPDATE herbs SET name=?, alias=?, nature=?, meridians=?, effects=?, contraindications=?, min_dose=?, max_dose=?, stock=?, price=?, supplier=?, batch_no=?, expiry_date=?, threshold=?
    WHERE id=?
  `).run(name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold, req.params.id);
  
  const herb = db.prepare('SELECT * FROM herbs WHERE id = ?').get(req.params.id);
  res.json(getHerbWithBatchInfo(herb));
});

app.delete('/api/herbs/:id', (req, res) => {
  db.prepare('DELETE FROM herbs WHERE id = ?').run(req.params.id);
  res.json({ message: '删除成功' });
});

// ============ 药材批次管理 ============
app.get('/api/herbs/:id/batches', (req, res) => {
  const batches = db.prepare(`
    SELECT * FROM herb_batches 
    WHERE herb_id = ? 
    ORDER BY 
      CASE WHEN status = 'active' THEN 0 ELSE 1 END,
      expiry_date ASC NULLS LAST,
      created_at ASC
  `).all(req.params.id);
  res.json(batches);
});

app.post('/api/herbs/:id/batches', (req, res) => {
  const herb = db.prepare('SELECT * FROM herbs WHERE id = ?').get(req.params.id);
  if (!herb) return res.status(404).json({ error: '药材不存在' });

  const { batch_no, supplier, inbound_date, expiry_date, inbound_grams, unit_price, location } = req.body;

  if (!batch_no || !inbound_grams || inbound_grams <= 0) {
    return res.status(400).json({ error: '批号和入库克数为必填，且入库克数必须大于0' });
  }

  const insertBatch = db.prepare(`
    INSERT INTO herb_batches (herb_id, batch_no, supplier, inbound_date, expiry_date, inbound_grams, remaining_grams, unit_price, location, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `);

  const insertTransaction = db.prepare(`
    INSERT INTO inventory_transactions (herb_id, herb_batch_id, transaction_type, change_grams, remaining_grams, operator, notes)
    VALUES (?, ?, 'inbound', ?, ?, ?, '药材入库')
  `);

  const transaction = db.transaction(() => {
    const info = insertBatch.run(
      req.params.id,
      batch_no,
      supplier || herb.supplier || '默认供应商',
      inbound_date || new Date().toISOString().split('T')[0],
      expiry_date || null,
      inbound_grams,
      inbound_grams,
      unit_price || herb.price || 0,
      location || '默认库位'
    );

    insertTransaction.run(
      req.params.id,
      info.lastInsertRowid,
      inbound_grams,
      inbound_grams,
      req.body.operator || '系统'
    );

    return info.lastInsertRowid;
  });

  const batchId = transaction();
  const batch = db.prepare('SELECT * FROM herb_batches WHERE id = ?').get(batchId);
  res.status(201).json(batch);
});

app.put('/api/herbs/batches/:batchId', (req, res) => {
  const { supplier, expiry_date, unit_price, location, status } = req.body;
  
  db.prepare(`
    UPDATE herb_batches SET supplier=?, expiry_date=?, unit_price=?, location=?, status=?
    WHERE id=?
  `).run(supplier, expiry_date, unit_price, location, status || 'active', req.params.batchId);

  const batch = db.prepare('SELECT * FROM herb_batches WHERE id = ?').get(req.params.batchId);
  res.json(batch);
});

// ============ 库存流水 ============
app.get('/api/herbs/:id/transactions', (req, res) => {
  const transactions = db.prepare(`
    SELECT it.*, hb.batch_no
    FROM inventory_transactions it
    LEFT JOIN herb_batches hb ON it.herb_batch_id = hb.id
    WHERE it.herb_id = ?
    ORDER BY it.operated_at DESC, it.id DESC
    LIMIT 200
  `).all(req.params.id);
  res.json(transactions);
});

app.get('/api/inventory/transactions', (req, res) => {
  const { herb_id, type, start_date, end_date } = req.query;
  let sql = `
    SELECT it.*, h.name as herb_name, hb.batch_no
    FROM inventory_transactions it
    JOIN herbs h ON it.herb_id = h.id
    LEFT JOIN herb_batches hb ON it.herb_batch_id = hb.id
    WHERE 1=1
  `;
  const params = [];

  if (herb_id) {
    sql += ' AND it.herb_id = ?';
    params.push(herb_id);
  }
  if (type) {
    sql += ' AND it.transaction_type = ?';
    params.push(type);
  }
  if (start_date) {
    sql += ' AND date(it.operated_at) >= ?';
    params.push(start_date);
  }
  if (end_date) {
    sql += ' AND date(it.operated_at) <= ?';
    params.push(end_date);
  }

  sql += ' ORDER BY it.operated_at DESC, it.id DESC LIMIT 500';
  const transactions = db.prepare(sql).all(...params);
  res.json(transactions);
});

// ============ 方剂管理 ============
app.get('/api/formulas', (req, res) => {
  const { keyword, symptom, herb } = req.query;
  let sql = `SELECT DISTINCT f.* FROM formulas f 
             LEFT JOIN formula_herbs fh ON f.id = fh.formula_id
             LEFT JOIN herbs h ON fh.herb_id = h.id
             WHERE 1=1`;
  const params = [];

  if (keyword) {
    sql += ' AND (f.name LIKE ? OR f.symptoms LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw);
  }

  if (symptom) {
    sql += ' AND f.symptoms LIKE ?';
    params.push(`%${symptom}%`);
  }

  if (herb) {
    sql += ' AND h.name LIKE ?';
    params.push(`%${herb}%`);
  }

  sql += ' ORDER BY f.name';
  const formulas = db.prepare(sql).all(...params);
  res.json(formulas);
});

app.get('/api/formulas/:id', (req, res) => {
  const formula = db.prepare('SELECT * FROM formulas WHERE id = ?').get(req.params.id);
  if (!formula) return res.status(404).json({ error: '方剂不存在' });
  
  const herbs = db.prepare(`
    SELECT fh.*, h.name, h.effects, h.min_dose, h.max_dose, h.price,
      (SELECT COALESCE(SUM(remaining_grams), 0) FROM herb_batches WHERE herb_id = h.id AND status = 'active') as stock
    FROM formula_herbs fh
    JOIN herbs h ON fh.herb_id = h.id
    WHERE fh.formula_id = ?
    ORDER BY fh.id
  `).all(req.params.id);
  
  formula.herbs = herbs;
  res.json(formula);
});

app.post('/api/formulas', (req, res) => {
  const { name, symptoms, decoction_method, frequency, notes, herbs } = req.body;
  
  const insert = db.prepare(`
    INSERT INTO formulas (name, symptoms, decoction_method, frequency, notes)
    VALUES (?, ?, ?, ?, ?)
  `);
  
  const insertHerb = db.prepare(`
    INSERT INTO formula_herbs (formula_id, herb_id, dose)
    VALUES (?, ?, ?)
  `);

  const transaction = db.transaction(() => {
    const info = insert.run(name, symptoms, decoction_method, frequency, notes);
    const formulaId = info.lastInsertRowid;
    
    if (herbs && herbs.length > 0) {
      for (const h of herbs) {
        insertHerb.run(formulaId, h.herb_id, h.dose);
      }
    }
    return formulaId;
  });

  const formulaId = transaction();
  const formula = db.prepare('SELECT * FROM formulas WHERE id = ?').get(formulaId);
  res.status(201).json(formula);
});

app.put('/api/formulas/:id', (req, res) => {
  const { name, symptoms, decoction_method, frequency, notes, herbs } = req.body;
  
  const update = db.prepare(`
    UPDATE formulas SET name=?, symptoms=?, decoction_method=?, frequency=?, notes=?
    WHERE id=?
  `);
  
  const deleteHerbs = db.prepare('DELETE FROM formula_herbs WHERE formula_id = ?');
  const insertHerb = db.prepare(`
    INSERT INTO formula_herbs (formula_id, herb_id, dose)
    VALUES (?, ?, ?)
  `);

  const transaction = db.transaction(() => {
    update.run(name, symptoms, decoction_method, frequency, notes, req.params.id);
    deleteHerbs.run(req.params.id);
    
    if (herbs && herbs.length > 0) {
      for (const h of herbs) {
        insertHerb.run(req.params.id, h.herb_id, h.dose);
      }
    }
  });

  transaction();
  const formula = db.prepare('SELECT * FROM formulas WHERE id = ?').get(req.params.id);
  res.json(formula);
});

app.delete('/api/formulas/:id', (req, res) => {
  db.prepare('DELETE FROM formulas WHERE id = ?').run(req.params.id);
  res.json({ message: '删除成功' });
});

// ============ 患者管理 ============
app.get('/api/patients', (req, res) => {
  const { keyword } = req.query;
  let sql = `SELECT p.*, 
             (SELECT COUNT(*) FROM prescriptions pr WHERE pr.patient_id = p.id) as prescription_count
             FROM patients p 
             WHERE 1=1`;
  const params = [];

  if (keyword) {
    sql += ' AND (p.name LIKE ? OR p.phone LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw);
  }

  sql += ' ORDER BY p.created_at DESC';
  const patients = db.prepare(sql).all(...params);
  res.json(patients);
});

app.get('/api/patients/:id', (req, res) => {
  const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(req.params.id);
  if (!patient) return res.status(404).json({ error: '患者不存在' });
  
  const prescriptions = db.prepare(`
    SELECT p.*, f.name as formula_name, d.status as decoction_status
    FROM prescriptions p
    LEFT JOIN formulas f ON p.formula_id = f.id
    LEFT JOIN decoctions d ON p.id = d.prescription_id
    WHERE p.patient_id = ?
    ORDER BY p.created_at DESC
  `).all(req.params.id);
  
  patient.prescriptions = prescriptions;
  res.json(patient);
});

app.post('/api/patients', (req, res) => {
  const { name, age, gender, phone, address, medical_history } = req.body;
  const info = db.prepare(`
    INSERT INTO patients (name, age, gender, phone, address, medical_history)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name, age, gender, phone, address, medical_history);
  
  const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(patient);
});

// ============ 处方管理 ============
app.get('/api/prescriptions', (req, res) => {
  const { patient_id, status } = req.query;
  let sql = `SELECT p.*, pat.name as patient_name, pat.age as patient_age, 
             f.name as formula_name, d.status as decoction_status
             FROM prescriptions p
             JOIN patients pat ON p.patient_id = pat.id
             LEFT JOIN formulas f ON p.formula_id = f.id
             LEFT JOIN decoctions d ON p.id = d.prescription_id
             WHERE 1=1`;
  const params = [];

  if (patient_id) {
    sql += ' AND p.patient_id = ?';
    params.push(patient_id);
  }

  if (status) {
    sql += ' AND p.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY p.created_at DESC';
  const prescriptions = db.prepare(sql).all(...params);
  res.json(prescriptions);
});

app.get('/api/prescriptions/:id', (req, res) => {
  const prescription = db.prepare(`
    SELECT p.*, pat.name as patient_name, pat.age as patient_age, pat.gender as patient_gender,
           pat.phone as patient_phone, f.name as formula_name, f.decoction_method, f.frequency, f.notes as formula_notes
    FROM prescriptions p
    JOIN patients pat ON p.patient_id = pat.id
    LEFT JOIN formulas f ON p.formula_id = f.id
    WHERE p.id = ?
  `).get(req.params.id);
  
  if (!prescription) return res.status(404).json({ error: '处方不存在' });
  
  const herbs = db.prepare(`
    SELECT ph.*,
      (SELECT COALESCE(SUM(remaining_grams), 0) FROM herb_batches WHERE herb_id = ph.herb_id AND status = 'active') as current_stock
    FROM prescription_herbs ph 
    WHERE ph.prescription_id = ? 
    ORDER BY ph.id
  `).all(req.params.id);
  
  prescription.herbs = herbs;

  const stockEstimate = herbs.map(h => ({
    herb_id: h.herb_id,
    herb_name: h.herb_name,
    required: h.dose,
    available: h.current_stock || 0,
    shortage: Math.max(0, h.dose - (h.current_stock || 0))
  }));
  prescription.stock_estimate = stockEstimate;
  prescription.can_dispense = stockEstimate.every(s => s.shortage === 0);

  const dispensing = db.prepare(`
    SELECT pd.*, h.name as herb_name
    FROM prescription_dispensing pd
    JOIN herbs h ON pd.herb_id = h.id
    WHERE pd.prescription_id = ?
    ORDER BY pd.id
  `).all(req.params.id);
  
  prescription.dispensing = dispensing;
  
  res.json(prescription);
});

app.post('/api/prescriptions', (req, res) => {
  const { patient_id, formula_id, chief_complaint, diagnosis, herbs } = req.body;
  
  let total_dose = 0;
  let total_cost = 0;
  
  if (herbs && herbs.length > 0) {
    for (const h of herbs) {
      total_dose += h.dose;
      total_cost += h.dose * (h.price || 0);
    }
  }

  const insertPrescription = db.prepare(`
    INSERT INTO prescriptions (patient_id, formula_id, chief_complaint, diagnosis, total_dose, total_cost)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  
  const insertHerb = db.prepare(`
    INSERT INTO prescription_herbs (prescription_id, herb_id, herb_name, dose, price, is_modified, dose_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  
  const insertDecoction = db.prepare(`
    INSERT INTO decoctions (prescription_id, status) VALUES (?, 'pending_material')
  `);

  const transaction = db.transaction(() => {
    const info = insertPrescription.run(patient_id, formula_id, chief_complaint, diagnosis, total_dose, total_cost.toFixed(2));
    const prescriptionId = info.lastInsertRowid;
    
    if (herbs && herbs.length > 0) {
      for (const h of herbs) {
        insertHerb.run(prescriptionId, h.herb_id, h.herb_name, h.dose, h.price, h.is_modified || 0, h.dose_reason || null);
      }
    }
    
    insertDecoction.run(prescriptionId);
    return prescriptionId;
  });

  const prescriptionId = transaction();
  const prescription = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(prescriptionId);
  res.status(201).json(prescription);
});

app.put('/api/prescriptions/:id', (req, res) => {
  const { chief_complaint, diagnosis, herbs, status } = req.body;
  
  let total_dose = 0;
  let total_cost = 0;
  
  if (herbs && herbs.length > 0) {
    for (const h of herbs) {
      total_dose += h.dose;
      total_cost += h.dose * (h.price || 0);
    }
  }

  const updatePrescription = db.prepare(`
    UPDATE prescriptions SET chief_complaint=?, diagnosis=?, total_dose=?, total_cost=?, status=?
    WHERE id=?
  `);
  
  const deleteHerbs = db.prepare('DELETE FROM prescription_herbs WHERE prescription_id = ?');
  const insertHerb = db.prepare(`
    INSERT INTO prescription_herbs (prescription_id, herb_id, herb_name, dose, price, is_modified, dose_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const transaction = db.transaction(() => {
    updatePrescription.run(chief_complaint, diagnosis, total_dose, total_cost.toFixed(2), status || 'pending', req.params.id);
    deleteHerbs.run(req.params.id);
    
    if (herbs && herbs.length > 0) {
      for (const h of herbs) {
        insertHerb.run(req.params.id, h.herb_id, h.herb_name, h.dose, h.price, h.is_modified || 0, h.dose_reason || null);
      }
    }
  });

  transaction();
  const prescription = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(req.params.id);
  res.json(prescription);
});

app.post('/api/prescriptions/:id/cancel', (req, res) => {
  const { operator, reason } = req.body;
  const prescriptionId = req.params.id;

  const prescription = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(prescriptionId);
  if (!prescription) {
    return res.status(404).json({ error: '处方不存在' });
  }

  if (prescription.status === 'cancelled') {
    return res.status(400).json({ error: '处方已取消，不得重复取消' });
  }

  const decoction = db.prepare('SELECT * FROM decoctions WHERE prescription_id = ?').get(prescriptionId);
  if (!decoction) {
    return res.status(404).json({ error: '关联煎煮记录不存在' });
  }

  if (decoction.status === 'picked' || decoction.status === 'completed') {
    return res.status(400).json({ error: '煎煮已完成或已领取的处方不能取消' });
  }

  const activeDispensing = db.prepare(`
    SELECT * FROM prescription_dispensing 
    WHERE prescription_id = ? AND decoction_id = ? AND rollback_flag = 0
  `).all(prescriptionId, decoction.id);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const op = operator || '系统';

  const tx = db.transaction(() => {
    let rolledBackCount = 0;

    if (activeDispensing.length > 0) {
      const rollbackDispensing = db.prepare(`
        UPDATE prescription_dispensing 
        SET rollback_flag = 1, rollback_at = ?, rollback_operator = ?
        WHERE id = ?
      `);

      const restoreBatch = db.prepare(`
        UPDATE herb_batches SET remaining_grams = remaining_grams + ? WHERE id = ?
      `);

      const insertRollbackTransaction = db.prepare(`
        INSERT INTO inventory_transactions (herb_id, herb_batch_id, transaction_type, change_grams, remaining_grams, prescription_id, decoction_id, dispensing_id, operator, notes)
        VALUES (?, ?, 'rollback', ?, ?, ?, ?, ?, ?, '处方取消-库存回滚')
      `);

      for (const pd of activeDispensing) {
        rollbackDispensing.run(now, op, pd.id);
        restoreBatch.run(pd.deducted_grams, pd.herb_batch_id);

        const batchAfter = db.prepare('SELECT remaining_grams FROM herb_batches WHERE id = ?').get(pd.herb_batch_id);

        insertRollbackTransaction.run(
          pd.herb_id,
          pd.herb_batch_id,
          pd.deducted_grams,
          batchAfter.remaining_grams,
          prescriptionId,
          decoction.id,
          pd.id,
          op
        );

        rolledBackCount++;
      }
    }

    db.prepare(`
      UPDATE prescriptions 
      SET status = 'cancelled', cancelled_at = ?, cancelled_operator = ?, cancel_reason = ?
      WHERE id = ?
    `).run(now, op, reason || null, prescriptionId);

    db.prepare(`
      UPDATE decoctions SET status = 'cancelled' WHERE id = ?
    `).run(decoction.id);

    return rolledBackCount;
  });

  const rolledBackCount = tx();

  const updatedPrescription = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(prescriptionId);
  const updatedDecoction = db.prepare('SELECT * FROM decoctions WHERE id = ?').get(decoction.id);

  res.json({
    message: rolledBackCount > 0 ? '处方已取消，库存已回滚' : '处方已取消',
    prescription: updatedPrescription,
    decoction: updatedDecoction,
    rolled_back_count: rolledBackCount
  });
});

// ============ 配药明细 ============
app.get('/api/prescriptions/:id/dispensing', (req, res) => {
  const dispensing = db.prepare(`
    SELECT pd.*, h.name as herb_name
    FROM prescription_dispensing pd
    JOIN herbs h ON pd.herb_id = h.id
    WHERE pd.prescription_id = ?
    ORDER BY pd.id
  `).all(req.params.id);
  res.json(dispensing);
});

app.get('/api/decoctions/:id/dispensing', (req, res) => {
  const dispensing = db.prepare(`
    SELECT pd.*, h.name as herb_name
    FROM prescription_dispensing pd
    JOIN herbs h ON pd.herb_id = h.id
    WHERE pd.decoction_id = ? AND pd.rollback_flag = 0
    ORDER BY pd.id
  `).all(req.params.id);
  res.json(dispensing);
});

// ============ FEFO 配药扣减核心逻辑 ============
function allocateBatchesFEFO(herbId, requiredGrams) {
  const batches = db.prepare(`
    SELECT * FROM herb_batches
    WHERE herb_id = ? AND status = 'active' AND remaining_grams > 0
    ORDER BY 
      CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END,
      expiry_date ASC,
      id ASC
  `).all(herbId);

  const allocations = [];
  let remainingNeeded = requiredGrams;

  for (const batch of batches) {
    if (remainingNeeded <= 0) break;
    const deduct = Math.min(batch.remaining_grams, remainingNeeded);
    if (deduct > 0) {
      allocations.push({
        batch_id: batch.id,
        batch_no: batch.batch_no,
        unit_price: batch.unit_price,
        deduct_grams: deduct
      });
      remainingNeeded -= deduct;
    }
  }

  return {
    allocations,
    total_allocated: requiredGrams - remainingNeeded,
    shortage: remainingNeeded
  };
}

// ============ 煎煮记录 ============
app.get('/api/decoctions', (req, res) => {
  const { status, prescription_id } = req.query;
  let sql = `SELECT d.*, p.patient_id, pat.name as patient_name, f.name as formula_name,
             p.total_dose, p.total_cost
             FROM decoctions d
             JOIN prescriptions p ON d.prescription_id = p.id
             JOIN patients pat ON p.patient_id = pat.id
             LEFT JOIN formulas f ON p.formula_id = f.id
             WHERE 1=1`;
  const params = [];

  if (status) {
    sql += ' AND d.status = ?';
    params.push(status);
  }

  if (prescription_id) {
    sql += ' AND d.prescription_id = ?';
    params.push(prescription_id);
  }

  sql += ' ORDER BY d.created_at DESC';
  const decoctions = db.prepare(sql).all(...params);
  res.json(decoctions);
});

app.get('/api/decoctions/:id', (req, res) => {
  const decoction = db.prepare(`
    SELECT d.id, d.prescription_id, d.soak_time, d.first_boil_time, d.second_boil_time,
      d.heat_level, d.output_volume, d.operator, d.start_time, d.finish_time,
      d.status, d.notes, d.created_at,
      p.patient_id, p.formula_id, p.chief_complaint, p.diagnosis,
      p.total_dose, p.total_cost, p.status as prescription_status,
      pat.name as patient_name, pat.age as patient_age, f.name as formula_name
    FROM decoctions d
    JOIN prescriptions p ON d.prescription_id = p.id
    JOIN patients pat ON p.patient_id = pat.id
    LEFT JOIN formulas f ON p.formula_id = f.id
    WHERE d.id = ?
  `).get(req.params.id);
  
  if (!decoction) return res.status(404).json({ error: '煎煮记录不存在' });
  
  const herbs = db.prepare(`
    SELECT ph.*,
      (SELECT COALESCE(SUM(remaining_grams), 0) FROM herb_batches WHERE herb_id = ph.herb_id AND status = 'active') as current_stock
    FROM prescription_herbs ph 
    WHERE ph.prescription_id = ?
  `).all(decoction.prescription_id);
  
  decoction.herbs = herbs;

  const dispensing = db.prepare(`
    SELECT pd.*, h.name as herb_name
    FROM prescription_dispensing pd
    JOIN herbs h ON pd.herb_id = h.id
    WHERE pd.decoction_id = ?
    ORDER BY pd.id
  `).all(req.params.id);
  
  decoction.dispensing = dispensing;
  
  res.json(decoction);
});

app.put('/api/decoctions/:id', (req, res) => {
  const { soak_time, first_boil_time, second_boil_time, heat_level, output_volume, operator, status, notes } = req.body;
  
  let start_time = null;
  let finish_time = null;
  
  const current = db.prepare('SELECT * FROM decoctions WHERE id = ?').get(req.params.id);
  
  if (status === 'boiling' && current.status !== 'boiling') {
    start_time = new Date().toISOString().slice(0, 19).replace('T', ' ');
  } else if (current.start_time) {
    start_time = current.start_time;
  }
  
  if (status === 'completed' && current.status !== 'completed') {
    finish_time = new Date().toISOString().slice(0, 19).replace('T', ' ');
  } else if (current.finish_time) {
    finish_time = current.finish_time;
  }

  db.prepare(`
    UPDATE decoctions SET soak_time=?, first_boil_time=?, second_boil_time=?, heat_level=?, 
                          output_volume=?, operator=?, status=?, notes=?, start_time=?, finish_time=?
    WHERE id=?
  `).run(soak_time || 30, first_boil_time || 30, second_boil_time || 20, heat_level || 'medium', 
         output_volume, operator, status || 'pending_material', notes, start_time, finish_time, req.params.id);
  
  const decoction = db.prepare('SELECT * FROM decoctions WHERE id = ?').get(req.params.id);
  res.json(decoction);
});

app.put('/api/decoctions/:id/status', (req, res) => {
  const { status, operator } = req.body;
  const current = db.prepare('SELECT * FROM decoctions WHERE id = ?').get(req.params.id);
  
  if (!current) return res.status(404).json({ error: '煎煮记录不存在' });

  if (current.status === 'cancelled') {
    return res.status(400).json({ error: '该处方已取消，无法进行操作' });
  }

  if (current.status === status) {
    return res.json({ message: '状态未改变', decoction: current });
  }

  if (status === 'pending_decoction' && current.status === 'pending_material') {
    const prescriptionHerbs = db.prepare(`
      SELECT * FROM prescription_herbs WHERE prescription_id = ?
    `).all(current.prescription_id);

    const shortageDetails = [];
    const allAllocations = [];

    for (const ph of prescriptionHerbs) {
      const result = allocateBatchesFEFO(ph.herb_id, ph.dose);
      if (result.shortage > 0) {
        const herb = db.prepare('SELECT name FROM herbs WHERE id = ?').get(ph.herb_id);
        shortageDetails.push({
          herb_id: ph.herb_id,
          herb_name: herb ? herb.name : ph.herb_name,
          required: ph.dose,
          available: result.total_allocated,
          shortage: result.shortage
        });
      }
      allAllocations.push({
        herb_id: ph.herb_id,
        herb_name: ph.herb_name,
        required: ph.dose,
        allocations: result.allocations
      });
    }

    if (shortageDetails.length > 0) {
      return res.status(400).json({
        error: '库存不足，无法完成配药',
        shortage_details: shortageDetails
      });
    }

    const insertDispensing = db.prepare(`
      INSERT INTO prescription_dispensing (prescription_id, decoction_id, herb_id, herb_name, herb_batch_id, batch_no, deducted_grams, unit_price, operator, operated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const updateBatch = db.prepare(`
      UPDATE herb_batches SET remaining_grams = remaining_grams - ? WHERE id = ?
    `);

    const insertTransaction = db.prepare(`
      INSERT INTO inventory_transactions (herb_id, herb_batch_id, transaction_type, change_grams, remaining_grams, prescription_id, decoction_id, dispensing_id, operator, notes)
      VALUES (?, ?, 'dispense', ?, ?, ?, ?, ?, ?, 'FEFO配药扣减')
    `);

    const updateDecoction = db.prepare(`
      UPDATE decoctions SET status=?, operator=COALESCE(?, operator) WHERE id=?
    `);

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    const tx = db.transaction(() => {
      for (const item of allAllocations) {
        for (const alloc of item.allocations) {
          const dispInfo = insertDispensing.run(
            current.prescription_id,
            current.id,
            item.herb_id,
            item.herb_name,
            alloc.batch_id,
            alloc.batch_no,
            alloc.deduct_grams,
            alloc.unit_price,
            operator || '系统',
            now
          );

          updateBatch.run(alloc.deduct_grams, alloc.batch_id);

          const batchAfter = db.prepare('SELECT remaining_grams FROM herb_batches WHERE id = ?').get(alloc.batch_id);
          
          insertTransaction.run(
            item.herb_id,
            alloc.batch_id,
            -alloc.deduct_grams,
            batchAfter.remaining_grams,
            current.prescription_id,
            current.id,
            dispInfo.lastInsertRowid,
            operator || '系统'
          );
        }
      }

      updateDecoction.run(status, operator, current.id);
    });

    tx();

    const decoction = db.prepare('SELECT * FROM decoctions WHERE id = ?').get(current.id);
    return res.json({
      message: '配药完成，已按FEFO扣减库存',
      decoction,
      dispensing_summary: allAllocations.map(a => ({
        herb_name: a.herb_name,
        required: a.required,
        batches: a.allocations.map(al => ({
          batch_no: al.batch_no,
          deducted: al.deduct_grams
        }))
      }))
    });
  }

  if (status === 'pending_material' && 
      (current.status === 'pending_decoction' || current.status === 'boiling')) {
    
    const existingDispensing = db.prepare(`
      SELECT * FROM prescription_dispensing 
      WHERE decoction_id = ? AND rollback_flag = 0
    `).all(current.id);

    if (existingDispensing.length > 0) {
      const rollbackDispensing = db.prepare(`
        UPDATE prescription_dispensing 
        SET rollback_flag = 1, rollback_at = ?, rollback_operator = ?
        WHERE id = ?
      `);

      const restoreBatch = db.prepare(`
        UPDATE herb_batches SET remaining_grams = remaining_grams + ? WHERE id = ?
      `);

      const insertRollbackTransaction = db.prepare(`
        INSERT INTO inventory_transactions (herb_id, herb_batch_id, transaction_type, change_grams, remaining_grams, prescription_id, decoction_id, dispensing_id, operator, notes)
        VALUES (?, ?, 'rollback', ?, ?, ?, ?, ?, ?, '退回待配药-库存回滚')
      `);

      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

      const tx = db.transaction(() => {
        for (const pd of existingDispensing) {
          rollbackDispensing.run(now, operator || '系统', pd.id);
          restoreBatch.run(pd.deducted_grams, pd.herb_batch_id);

          const batchAfter = db.prepare('SELECT remaining_grams FROM herb_batches WHERE id = ?').get(pd.herb_batch_id);

          insertRollbackTransaction.run(
            pd.herb_id,
            pd.herb_batch_id,
            pd.deducted_grams,
            batchAfter.remaining_grams,
            current.prescription_id,
            current.id,
            pd.id,
            operator || '系统'
          );
        }

        db.prepare(`
          UPDATE decoctions SET status=?, operator=COALESCE(?, operator), start_time=NULL
          WHERE id=?
        `).run(status, operator, current.id);
      });

      tx();

      const decoction = db.prepare('SELECT * FROM decoctions WHERE id = ?').get(current.id);
      return res.json({
        message: '已退回待配药状态，库存已回滚',
        decoction,
        rolled_back_count: existingDispensing.length
      });
    }
  }

  let start_time = current.start_time;
  let finish_time = current.finish_time;
  
  if (status === 'boiling' && !start_time) {
    start_time = new Date().toISOString().slice(0, 19).replace('T', ' ');
  }
  
  if ((status === 'completed' || status === 'picked') && !finish_time) {
    finish_time = new Date().toISOString().slice(0, 19).replace('T', ' ');
  }

  db.prepare(`
    UPDATE decoctions SET status=?, operator=COALESCE(?, operator), start_time=?, finish_time=?
    WHERE id=?
  `).run(status, operator, start_time, finish_time, req.params.id);
  
  const decoction = db.prepare('SELECT * FROM decoctions WHERE id = ?').get(req.params.id);
  res.json(decoction);
});

// ============ 复诊跟踪 ============
app.get('/api/follow-ups', (req, res) => {
  const { patient_id, prescription_id } = req.query;
  let sql = `SELECT fu.*, p.chief_complaint, p.diagnosis, pat.name as patient_name
             FROM follow_ups fu
             JOIN prescriptions p ON fu.prescription_id = p.id
             JOIN patients pat ON fu.patient_id = pat.id
             WHERE 1=1`;
  const params = [];

  if (patient_id) {
    sql += ' AND fu.patient_id = ?';
    params.push(patient_id);
  }

  if (prescription_id) {
    sql += ' AND fu.prescription_id = ?';
    params.push(prescription_id);
  }

  sql += ' ORDER BY fu.follow_up_date DESC';
  const followUps = db.prepare(sql).all(...params);
  res.json(followUps);
});

app.post('/api/follow-ups', (req, res) => {
  const { prescription_id, patient_id, symptom_change, score, has_adverse_reaction, adverse_reaction_detail, notes } = req.body;
  
  const info = db.prepare(`
    INSERT INTO follow_ups (prescription_id, patient_id, symptom_change, score, has_adverse_reaction, adverse_reaction_detail, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(prescription_id, patient_id, symptom_change, score, has_adverse_reaction || 0, adverse_reaction_detail, notes);
  
  const followUp = db.prepare('SELECT * FROM follow_ups WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(followUp);
});

// ============ 统计报表 ============
app.get('/api/statistics/summary', (req, res) => {
  const monthPrescriptions = db.prepare(`
    SELECT COUNT(*) as count FROM prescriptions 
    WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
  `).get().count;
  
  const totalPrescriptions = db.prepare('SELECT COUNT(*) as count FROM prescriptions').get().count;
  
  const completedDecoctions = db.prepare(`
    SELECT COUNT(*) as count FROM decoctions 
    WHERE status IN ('completed', 'picked')
    AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
  `).get().count;
  
  const totalDecoctions = db.prepare(`
    SELECT COUNT(*) as count FROM decoctions
    WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
  `).get().count;
  
  const completionRate = totalDecoctions > 0 ? ((completedDecoctions / totalDecoctions) * 100).toFixed(1) : 0;
  
  const totalPatients = db.prepare('SELECT COUNT(*) as count FROM patients').get().count;
  
  const lowStockResult = db.prepare(`
    SELECT COUNT(DISTINCT h.id) as count
    FROM herbs h
    WHERE (
      SELECT COALESCE(SUM(remaining_grams), 0) 
      FROM herb_batches hb 
      WHERE hb.herb_id = h.id AND hb.status = 'active'
    ) <= h.threshold
  `).get();
  const lowStockCount = lowStockResult.count;
  
  const expiringResult = db.prepare(`
    SELECT COUNT(DISTINCT h.id) as count
    FROM herbs h
    WHERE EXISTS (
      SELECT 1 FROM herb_batches hb
      WHERE hb.herb_id = h.id AND hb.status = 'active' AND hb.remaining_grams > 0
        AND hb.expiry_date IS NOT NULL
        AND hb.expiry_date <= date('now', '+30 days')
    )
  `).get();
  const expiringCount = expiringResult.count;
  
  const totalCost = db.prepare(`
    SELECT COALESCE(SUM(total_cost), 0) as total FROM prescriptions
    WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
  `).get().total;
  
  const stockValue = db.prepare(`
    SELECT COALESCE(SUM(remaining_grams * unit_price), 0) as total 
    FROM herb_batches 
    WHERE status = 'active' AND remaining_grams > 0
  `).get().total;

  res.json({
    monthPrescriptions,
    totalPrescriptions,
    completionRate,
    totalPatients,
    lowStockCount,
    expiringCount,
    monthRevenue: totalCost,
    stockValue
  });
});

app.get('/api/statistics/herb-consumption', (req, res) => {
  const herbs = db.prepare(`
    SELECT h.name, 
      COALESCE(SUM(CASE WHEN pd.rollback_flag = 0 THEN pd.deducted_grams END), 0) as total_dose,
      COALESCE(SUM(CASE WHEN pd.rollback_flag = 0 THEN pd.deducted_grams * pd.unit_price END), 0) as total_cost,
      COUNT(DISTINCT pd.prescription_id) as prescription_count
    FROM prescription_dispensing pd
    JOIN herbs h ON pd.herb_id = h.id
    JOIN decoctions d ON pd.decoction_id = d.id
    WHERE pd.rollback_flag = 0
      AND strftime('%Y-%m', pd.operated_at) = strftime('%Y-%m', 'now')
    GROUP BY pd.herb_id
    ORDER BY total_dose DESC
    LIMIT 10
  `).all();
  res.json(herbs);
});

app.get('/api/statistics/batch-stock-value', (req, res) => {
  const data = db.prepare(`
    SELECT h.id, h.name, hb.batch_no, hb.supplier, hb.expiry_date,
      hb.remaining_grams, hb.unit_price, 
      (hb.remaining_grams * hb.unit_price) as batch_value,
      hb.status, hb.location
    FROM herb_batches hb
    JOIN herbs h ON hb.herb_id = h.id
    WHERE hb.remaining_grams > 0
    ORDER BY batch_value DESC
  `).all();

  const totalValue = data.reduce((sum, d) => sum + d.batch_value, 0);

  res.json({
    total_value: totalValue,
    batches: data
  });
});

app.get('/api/statistics/expiring-batches', (req, res) => {
  const days = parseInt(req.query.days) || 30;
  const batches = db.prepare(`
    SELECT h.id as herb_id, h.name, hb.id as batch_id, hb.batch_no, hb.supplier,
      hb.expiry_date, hb.remaining_grams, hb.unit_price, hb.location,
      (julianday(hb.expiry_date) - julianday('now')) as days_remaining
    FROM herb_batches hb
    JOIN herbs h ON hb.herb_id = h.id
    WHERE hb.status = 'active' AND hb.remaining_grams > 0
      AND hb.expiry_date IS NOT NULL
      AND hb.expiry_date <= date('now', '+' || ? || ' days')
    ORDER BY hb.expiry_date ASC
  `).all(days);
  res.json(batches);
});

app.get('/api/statistics/low-stock-herbs', (req, res) => {
  const herbs = db.prepare(`
    SELECT * FROM (
      SELECT h.*,
        (SELECT COALESCE(SUM(remaining_grams), 0) FROM herb_batches WHERE herb_id = h.id AND status = 'active') as total_stock
      FROM herbs h
    )
    WHERE total_stock <= threshold
    ORDER BY total_stock ASC
  `).all();
  res.json(herbs);
});

app.get('/api/statistics/dispensing-abnormal', (req, res) => {
  const rollbacks = db.prepare(`
    SELECT pd.*, h.name as herb_name, pat.name as patient_name, d.status as decoction_status
    FROM prescription_dispensing pd
    JOIN herbs h ON pd.herb_id = h.id
    JOIN decoctions d ON pd.decoction_id = d.id
    JOIN prescriptions p ON pd.prescription_id = p.id
    JOIN patients pat ON p.patient_id = pat.id
    WHERE pd.rollback_flag = 1
    ORDER BY pd.rollback_at DESC
    LIMIT 100
  `).all();
  res.json(rollbacks);
});

app.get('/api/statistics/symptoms', (req, res) => {
  const symptoms = db.prepare(`
    SELECT diagnosis, COUNT(*) as count
    FROM prescriptions
    WHERE diagnosis IS NOT NULL AND diagnosis != ''
    GROUP BY diagnosis
    ORDER BY count DESC
    LIMIT 10
  `).all();
  res.json(symptoms);
});

app.get('/api/statistics/expiring-stock', (req, res) => {
  const batches = db.prepare(`
    SELECT h.name, hb.batch_no, hb.supplier, hb.remaining_grams as stock,
      hb.unit_price as price, hb.expiry_date, h.threshold
    FROM herb_batches hb
    JOIN herbs h ON hb.herb_id = h.id
    WHERE hb.status = 'active' AND hb.remaining_grams > 0
      AND hb.expiry_date IS NOT NULL
      AND hb.expiry_date <= date('now', '+30 days')
    ORDER BY hb.expiry_date ASC
  `).all();
  
  const seen = new Map();
  const herbs = [];
  for (const b of batches) {
    if (!seen.has(b.name)) {
      seen.set(b.name, true);
      herbs.push(b);
    }
  }
  res.json(herbs);
});

app.get('/api/statistics/low-stock', (req, res) => {
  const herbs = db.prepare(`
    SELECT * FROM (
      SELECT h.*,
        (SELECT COALESCE(SUM(remaining_grams), 0) FROM herb_batches WHERE herb_id = h.id AND status = 'active') as stock
      FROM herbs h
    )
    WHERE stock <= threshold
    ORDER BY stock ASC
  `).all();
  res.json(herbs);
});

// ============ CSV 导出 ============
function toCSVRow(values) {
  return values.map(v => {
    const s = (v === null || v === undefined) ? '' : String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }).join(',');
}

app.get('/api/statistics/export', (req, res) => {
  const { type } = req.query;
  
  if (type === 'prescriptions') {
    const data = db.prepare(`
      SELECT p.id, pat.name as patient_name, pat.age, f.name as formula_name, 
             p.chief_complaint, p.diagnosis, p.total_dose, p.total_cost,
             p.status, p.created_at
      FROM prescriptions p
      JOIN patients pat ON p.patient_id = pat.id
      LEFT JOIN formulas f ON p.formula_id = f.id
      ORDER BY p.created_at DESC
    `).all();
    
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=prescriptions.csv');
    res.write('\uFEFF');
    
    if (data.length > 0) {
      res.write(toCSVRow(Object.keys(data[0])) + '\n');
      for (const row of data) {
        res.write(toCSVRow(Object.values(row)) + '\n');
      }
    }
    res.end();
  } else if (type === 'herbs') {
    const data = db.prepare(`
      SELECT h.id, h.name, h.alias, h.nature, h.meridians, h.effects, h.contraindications,
        h.min_dose, h.max_dose, h.threshold,
        (SELECT COALESCE(SUM(remaining_grams),0) FROM herb_batches WHERE herb_id=h.id AND status='active') as total_stock,
        h.price, h.supplier, h.batch_no, h.expiry_date, h.created_at
      FROM herbs h ORDER BY h.name
    `).all();
    
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=herbs.csv');
    res.write('\uFEFF');
    
    if (data.length > 0) {
      res.write(toCSVRow(Object.keys(data[0])) + '\n');
      for (const row of data) {
        res.write(toCSVRow(Object.values(row)) + '\n');
      }
    }
    res.end();
  } else if (type === 'batch_stock') {
    const data = db.prepare(`
      SELECT hb.id, h.name as herb_name, hb.batch_no, hb.supplier,
        hb.inbound_date, hb.expiry_date, hb.inbound_grams, hb.remaining_grams,
        hb.unit_price, (hb.remaining_grams * hb.unit_price) as stock_value,
        hb.location, hb.status, hb.created_at
      FROM herb_batches hb
      JOIN herbs h ON hb.herb_id = h.id
      ORDER BY h.name, hb.expiry_date ASC
    `).all();
    
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=batch_stock.csv');
    res.write('\uFEFF');
    
    if (data.length > 0) {
      const headers = ['批次ID', '药材名称', '批号', '供应商', '入库日期', '有效期',
        '入库克数', '剩余克数', '单价(元/g)', '库存价值(元)', '库位', '状态', '创建时间'];
      res.write(toCSVRow(headers) + '\n');
      for (const row of data) {
        res.write(toCSVRow([
          row.id, row.herb_name, row.batch_no, row.supplier,
          row.inbound_date, row.expiry_date, row.inbound_grams,
          row.remaining_grams, row.unit_price, row.stock_value,
          row.location, row.status === 'active' ? '有效' : '停用',
          row.created_at
        ]) + '\n');
      }
    }
    res.end();
  } else if (type === 'inventory_transactions') {
    const data = db.prepare(`
      SELECT it.id, h.name as herb_name, hb.batch_no,
        CASE it.transaction_type
          WHEN 'initial_migration' THEN '初始迁移'
          WHEN 'inbound' THEN '入库'
          WHEN 'dispense' THEN '配药扣减'
          WHEN 'rollback' THEN '退回回滚'
          ELSE it.transaction_type
        END as transaction_type_desc,
        it.change_grams, it.remaining_grams,
        it.prescription_id, it.decoction_id,
        it.operator, it.operated_at, it.notes
      FROM inventory_transactions it
      JOIN herbs h ON it.herb_id = h.id
      LEFT JOIN herb_batches hb ON it.herb_batch_id = hb.id
      ORDER BY it.operated_at DESC, it.id DESC
    `).all();
    
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=inventory_transactions.csv');
    res.write('\uFEFF');
    
    if (data.length > 0) {
      const headers = ['流水ID', '药材名称', '批号', '操作类型', '变动克数', '剩余克数',
        '关联处方', '关联煎煮', '操作人', '操作时间', '备注'];
      res.write(toCSVRow(headers) + '\n');
      for (const row of data) {
        res.write(toCSVRow([
          row.id, row.herb_name, row.batch_no || '-',
          row.transaction_type_desc, row.change_grams, row.remaining_grams,
          row.prescription_id || '-', row.decoction_id || '-',
          row.operator || '-', row.operated_at, row.notes || '-'
        ]) + '\n');
      }
    }
    res.end();
  } else {
    res.status(400).json({ error: '未知导出类型' });
  }
});

// 健康检查
app.get('/api/health', (req, res) => {
  const dbOk = db.prepare('SELECT 1').get();
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    db: dbOk ? 'ok' : 'error'
  });
});

// FEFO 扣减测试接口
app.post('/api/test/fefo-allocate', (req, res) => {
  const { herb_id, grams } = req.body;
  if (!herb_id || !grams) {
    return res.status(400).json({ error: '缺少 herb_id 或 grams 参数' });
  }
  const result = allocateBatchesFEFO(herb_id, grams);
  res.json(result);
});

app.listen(PORT, () => {
  console.log(`后端服务运行在 http://localhost:${PORT}`);
});
