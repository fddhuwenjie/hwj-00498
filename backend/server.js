const express = require('express');
const cors = require('cors');
const { db, initDatabase } = require('./db');
const { seedDatabase } = require('./seed');

const app = express();
const PORT = 8498;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

initDatabase();
seedDatabase();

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

  if (lowStock === 'true') {
    sql += ' AND stock <= threshold';
  }

  if (expiring === 'true') {
    sql += " AND expiry_date <= date('now', '+30 days')";
  }

  sql += ' ORDER BY name';
  const herbs = db.prepare(sql).all(...params);
  res.json(herbs);
});

app.get('/api/herbs/:id', (req, res) => {
  const herb = db.prepare('SELECT * FROM herbs WHERE id = ?').get(req.params.id);
  if (!herb) return res.status(404).json({ error: '药材不存在' });
  res.json(herb);
});

app.post('/api/herbs', (req, res) => {
  const { name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold } = req.body;
  const info = db.prepare(`
    INSERT INTO herbs (name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock || 0, price || 0, supplier, batch_no, expiry_date, threshold || 100);
  
  const herb = db.prepare('SELECT * FROM herbs WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(herb);
});

app.put('/api/herbs/:id', (req, res) => {
  const { name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold } = req.body;
  db.prepare(`
    UPDATE herbs SET name=?, alias=?, nature=?, meridians=?, effects=?, contraindications=?, min_dose=?, max_dose=?, stock=?, price=?, supplier=?, batch_no=?, expiry_date=?, threshold=?
    WHERE id=?
  `).run(name, alias, nature, meridians, effects, contraindications, min_dose, max_dose, stock, price, supplier, batch_no, expiry_date, threshold, req.params.id);
  
  const herb = db.prepare('SELECT * FROM herbs WHERE id = ?').get(req.params.id);
  res.json(herb);
});

app.delete('/api/herbs/:id', (req, res) => {
  db.prepare('DELETE FROM herbs WHERE id = ?').run(req.params.id);
  res.json({ message: '删除成功' });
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
    SELECT fh.*, h.name, h.effects, h.min_dose, h.max_dose, h.price, h.stock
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
    SELECT * FROM prescription_herbs WHERE prescription_id = ? ORDER BY id
  `).all(req.params.id);
  
  prescription.herbs = herbs;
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
    SELECT d.*, p.*, pat.name as patient_name, pat.age as patient_age, f.name as formula_name
    FROM decoctions d
    JOIN prescriptions p ON d.prescription_id = p.id
    JOIN patients pat ON p.patient_id = pat.id
    LEFT JOIN formulas f ON p.formula_id = f.id
    WHERE d.id = ?
  `).get(req.params.id);
  
  if (!decoction) return res.status(404).json({ error: '煎煮记录不存在' });
  
  const herbs = db.prepare(`
    SELECT * FROM prescription_herbs WHERE prescription_id = ?
  `).all(decoction.prescription_id);
  
  decoction.herbs = herbs;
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
  
  const lowStockCount = db.prepare('SELECT COUNT(*) as count FROM herbs WHERE stock <= threshold').get().count;
  
  const expiringCount = db.prepare(`
    SELECT COUNT(*) as count FROM herbs 
    WHERE expiry_date <= date('now', '+30 days')
  `).get().count;
  
  const totalCost = db.prepare(`
    SELECT COALESCE(SUM(total_cost), 0) as total FROM prescriptions
    WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
  `).get().total;
  
  const stockValue = db.prepare('SELECT COALESCE(SUM(stock * price), 0) as total FROM herbs').get().total;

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
    SELECT h.name, SUM(ph.dose) as total_dose, SUM(ph.dose * ph.price) as total_cost, COUNT(*) as prescription_count
    FROM prescription_herbs ph
    JOIN herbs h ON ph.herb_id = h.id
    JOIN prescriptions p ON ph.prescription_id = p.id
    WHERE strftime('%Y-%m', p.created_at) = strftime('%Y-%m', 'now')
    GROUP BY ph.herb_id
    ORDER BY total_dose DESC
    LIMIT 10
  `).all();
  res.json(herbs);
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
  const herbs = db.prepare(`
    SELECT * FROM herbs 
    WHERE expiry_date <= date('now', '+30 days')
    ORDER BY expiry_date ASC
  `).all();
  res.json(herbs);
});

app.get('/api/statistics/low-stock', (req, res) => {
  const herbs = db.prepare(`
    SELECT * FROM herbs 
    WHERE stock <= threshold
    ORDER BY stock ASC
  `).all();
  res.json(herbs);
});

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
      const headers = Object.keys(data[0]).join(',');
      res.write(headers + '\n');
      for (const row of data) {
        const values = Object.values(row).map(v => `"${v || ''}"`).join(',');
        res.write(values + '\n');
      }
    }
    res.end();
  } else if (type === 'herbs') {
    const data = db.prepare('SELECT * FROM herbs ORDER BY name').all();
    
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=herbs.csv');
    res.write('\uFEFF');
    
    if (data.length > 0) {
      const headers = Object.keys(data[0]).join(',');
      res.write(headers + '\n');
      for (const row of data) {
        const values = Object.values(row).map(v => `"${v || ''}"`).join(',');
        res.write(values + '\n');
      }
    }
    res.end();
  } else {
    res.status(400).json({ error: '未知导出类型' });
  }
});

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`后端服务运行在 http://localhost:${PORT}`);
});
