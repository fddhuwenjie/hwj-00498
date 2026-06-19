let prescriptionHerbs = [];
let prescriptionPatients = [];
let prescriptionHerbList = [];

async function loadPrescriptions() {
  try {
    const status = document.getElementById('prescription-status-filter')?.value || '';
    
    const params = {};
    if (status) params.status = status;
    
    const prescriptions = await API.getPrescriptions(params);
    renderPrescriptionsTable(prescriptions);
  } catch (error) {
    showToast('加载处方失败', 'error');
    console.error(error);
  }
}

function renderPrescriptionsTable(prescriptions) {
  const tbody = document.getElementById('prescriptions-table-body');
  
  if (prescriptions.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty-state"><div class="empty-state-icon">📋</div><p>暂无处方数据</p></td></tr>';
    return;
  }
  
  tbody.innerHTML = prescriptions.map(p => `
    <tr>
      <td><strong>#${p.id}</strong></td>
      <td>${p.patient_name}</td>
      <td>${p.patient_age || '-'}岁</td>
      <td style="max-width:120px;">${p.diagnosis || '-'}</td>
      <td>${p.formula_name || '-'}</td>
      <td>${p.total_dose}g</td>
      <td>¥${p.total_cost}</td>
      <td><span class="status-badge ${getStatusClass(p.decoction_status)}">${getStatusText(p.decoction_status)}</span></td>
      <td>${formatDateTime(p.created_at)}</td>
      <td>
        <div class="action-buttons">
          <button class="btn btn-sm" onclick="viewPrescription(${p.id})">查看</button>
          <button class="btn btn-sm btn-primary" onclick="copyPrescription(${p.id})">复制</button>
        </div>
      </td>
    </tr>
  `).join('');
}

async function viewPrescription(id) {
  try {
    const prescription = await API.getPrescription(id);
    
    const dispensing = prescription.dispensing || [];
    const activeDispensing = dispensing.filter(d => d.rollback_flag === 0);
    const rolledBackDispensing = dispensing.filter(d => d.rollback_flag === 1);
    
    const content = `
      <div class="modal-header">
        <h3>处方详情 #${prescription.id}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body">
        ${prescription.status === 'cancelled' ? `
        <div class="prescription-detail-section" style="background:#ffebee;border-radius:8px;padding:16px;border-left:4px solid #f44336;">
          <h4 style="color:#c62828;">❌ 处方已取消</h4>
          <div class="prescription-detail-row"><span class="label">取消时间:</span><span class="value">${formatDateTime(prescription.cancelled_at)}</span></div>
          <div class="prescription-detail-row"><span class="label">操作人:</span><span class="value">${prescription.cancelled_operator || '-'}</span></div>
          ${prescription.cancel_reason ? `<div class="prescription-detail-row"><span class="label">取消原因:</span><span class="value">${prescription.cancel_reason}</span></div>` : ''}
        </div>` : ''}
        
        <div class="prescription-detail-section">
          <h4>患者信息</h4>
          <div class="form-row">
            <div class="prescription-detail-row"><span class="label">姓名:</span><span class="value">${prescription.patient_name}</span></div>
            <div class="prescription-detail-row"><span class="label">年龄:</span><span class="value">${prescription.patient_age || '-'}岁</span></div>
            <div class="prescription-detail-row"><span class="label">性别:</span><span class="value">${prescription.patient_gender || '-'}</span></div>
            <div class="prescription-detail-row"><span class="label">电话:</span><span class="value">${prescription.patient_phone || '-'}</span></div>
          </div>
        </div>
        <div class="prescription-detail-section">
          <h4>诊断信息</h4>
          <div class="prescription-detail-row"><span class="label">主诉:</span><span class="value">${prescription.chief_complaint || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">诊断:</span><span class="value">${prescription.diagnosis || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">状态:</span><span class="value"><span class="status-badge ${getStatusClass(prescription.status)}">${getStatusText(prescription.status)}</span></span></div>
          ${prescription.formula_name ? `<div class="prescription-detail-row"><span class="label">方剂:</span><span class="value">${prescription.formula_name}</span></div>` : ''}
        </div>
        <div class="prescription-detail-section">
          <h4>处方组成</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead>
              <tr><th>药材</th><th>剂量</th><th>单价</th><th>小计</th><th>备注</th></tr>
            </thead>
            <tbody>
              ${prescription.herbs.map(h => `
                <tr>
                  <td>${h.herb_name}</td>
                  <td class="${h.is_modified ? 'status-badge danger' : ''}" style="${h.is_modified ? 'padding:2px 8px;border-radius:4px;' : ''}">
                    ${h.dose}g
                    ${h.is_modified ? '<br><small>' + h.dose_reason + '</small>' : ''}
                  </td>
                  <td>¥${h.price}/g</td>
                  <td>¥${(h.dose * h.price).toFixed(2)}</td>
                  <td>${h.is_modified ? '剂量调整' : ''}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr style="font-weight:600;">
                <td>合计</td>
                <td>${prescription.total_dose}g</td>
                <td></td>
                <td>¥${prescription.total_cost}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
        
        ${activeDispensing.length > 0 ? `
        <div class="prescription-detail-section" style="background:#e8f5e9;border-radius:8px;padding:16px;border-left:4px solid #4caf50;">
          <h4 style="color:#2e7d32;">✅ 有效配药批次明细</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead>
              <tr><th>药材</th><th>批号</th><th>扣减克数</th><th>单价</th><th>操作人</th><th>操作时间</th></tr>
            </thead>
            <tbody>
              ${activeDispensing.map(pd => `<tr>
                <td>${pd.herb_name}</td>
                <td><code>${pd.batch_no}</code></td>
                <td>${pd.deducted_grams}g</td>
                <td>¥${pd.unit_price}/g</td>
                <td>${pd.operator || '-'}</td>
                <td>${formatDateTime(pd.operated_at)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
        ` : ''}

        ${rolledBackDispensing.length > 0 ? `
        <div class="prescription-detail-section" style="background:#fff3e0;border-radius:8px;padding:16px;border-left:4px solid #ff9800;">
          <h4 style="color:#e65100;">🔄 已回滚配药记录</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead>
              <tr><th>药材</th><th>批号</th><th>原扣减克数</th><th>回滚操作人</th><th>回滚时间</th></tr>
            </thead>
            <tbody>
              ${rolledBackDispensing.map(pd => `<tr>
                <td>${pd.herb_name}</td>
                <td><code>${pd.batch_no}</code></td>
                <td>${pd.deducted_grams}g</td>
                <td>${pd.rollback_operator || '-'}</td>
                <td>${formatDateTime(pd.rollback_at)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
        ` : ''}
        
        ${prescription.decoction_method ? `
        <div class="prescription-detail-section">
          <h4>煎煮方法</h4>
          <p style="line-height:1.6; color:#555;">${prescription.decoction_method}</p>
        </div>` : ''}
        <div class="prescription-detail-section">
          <h4>服用方法</h4>
          <p style="line-height:1.6; color:#555;">${prescription.frequency || '每日1剂，分早晚温服'}</p>
        </div>
        ${prescription.formula_notes ? `
        <div class="prescription-detail-section">
          <h4>注意事项</h4>
          <p style="line-height:1.6; color:#555;">${prescription.formula_notes}</p>
        </div>` : ''}
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">关闭</button>
        <button class="btn" onclick="copyPrescription(${prescription.id})">复制处方</button>
        ${prescription.status !== 'cancelled' && prescription.status !== 'completed' ? `
          <button class="btn btn-danger" onclick="cancelPrescription(${prescription.id})">取消处方</button>
        ` : ''}
        <button class="btn btn-primary" onclick="viewDecoctionByPrescription(${prescription.id})">查看煎煮</button>
      </div>
    `;
    
    openModal(content);
  } catch (error) {
    showToast('加载处方详情失败', 'error');
  }
}

async function cancelPrescription(id) {
  if (!confirm('确定要取消该处方吗？取消后将不可恢复。\n如果处方已配药，库存将自动回滚。')) return;
  
  const operator = prompt('请输入操作人姓名:', '');
  if (operator === null) return;
  if (!operator.trim()) {
    showToast('请输入操作人姓名', 'warning');
    return;
  }
  
  const reason = prompt('请输入取消原因(可选):', '');
  if (reason === null) return;
  
  try {
    const result = await API.cancelPrescription(id, { 
      operator: operator.trim(), 
      reason: reason.trim() || null 
    });
    
    let msg = result.message || '处方取消成功';
    if (result.rolled_back_count > 0) {
      msg += `，共回滚 ${result.rolled_back_count} 条配药记录`;
    }
    showToast(msg, 'success');
    
    closeModal();
    loadPrescriptions();
    if (currentPage === 'dashboard') loadDashboard();
  } catch (error) {
    showToast(error.message || '取消失败', 'error');
  }
}

async function openPrescriptionModal(prescription = null, formulaId = null) {
  try {
    const [patients, herbs] = await Promise.all([
      API.getPatients(),
      API.getHerbs()
    ]);
    
    prescriptionPatients = patients;
    prescriptionHerbList = herbs;
    
    prescriptionHerbs = [];
    
    if (formulaId) {
      const formula = await API.getFormula(formulaId);
      prescriptionHerbs = formula.herbs.map(h => ({
        herb_id: h.herb_id,
        herb_name: h.name,
        dose: h.dose,
        price: h.price,
        min_dose: h.min_dose,
        max_dose: h.max_dose,
        is_modified: 0,
        dose_reason: null
      }));
    }
    
    if (prescription) {
      prescriptionHerbs = prescription.herbs.map(h => ({
        herb_id: h.herb_id,
        herb_name: h.herb_name,
        dose: h.dose,
        price: h.price,
        min_dose: 0,
        max_dose: 0,
        is_modified: h.is_modified,
        dose_reason: h.dose_reason
      }));
    }
    
    const title = prescription ? '编辑处方' : '开具处方';
    
    const content = `
      <div class="modal-header">
        <h3>${title}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body">
        <form id="prescription-form">
          <div class="form-group">
            <label>选择患者 *</label>
            <select name="patient_id" required>
              <option value="">请选择患者</option>
              ${patients.map(p => `
                <option value="${p.id}" ${prescription?.patient_id == p.id ? 'selected' : ''}>
                  ${p.name} - ${p.age || ''}岁 ${p.gender || ''}
                </option>
              `).join('')}
            </select>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>主诉</label>
              <input type="text" name="chief_complaint" value="${prescription?.chief_complaint || ''}">
            </div>
            <div class="form-group">
              <label>诊断</label>
              <input type="text" name="diagnosis" value="${prescription?.diagnosis || ''}">
            </div>
          </div>
          <div class="form-group">
            <label>快速选择方剂</label>
            <select id="formula-select" onchange="applyFormula(this.value)">
              <option value="">-- 选择方剂模板 --</option>
            </select>
          </div>
          <div class="form-group">
            <label>选择药材</label>
            <div class="herb-selector" id="prescription-herb-selector" style="max-height:150px;">
              ${herbs.map(h => {
                const selected = prescriptionHerbs.some(ph => ph.herb_id === h.id);
                return `
                  <div class="herb-select-item ${selected ? 'selected' : ''}" data-id="${h.id}">
                    <input type="checkbox" ${selected ? 'checked' : ''} 
                           onchange="togglePrescriptionHerb(${h.id}, this)">
                    <div class="herb-select-info">
                      <div class="herb-select-name">${h.name}</div>
                      <div class="herb-select-meta">${h.min_dose || 0}-${h.max_dose || 0}g · ¥${h.price}/g</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          <div class="form-group">
            <label>处方明细</label>
            <div id="prescription-herbs-detail"></div>
          </div>
          <div style="text-align:right; padding: 10px; background:#f9f9f9; border-radius:6px;">
            总剂量: <strong id="total-dose">0</strong>g &nbsp;&nbsp;
            总费用: <strong style="color:#2c5244;" id="total-cost">¥0</strong>
          </div>
        </form>
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn btn-primary" onclick="savePrescription(${prescription?.id || 'null'})">保存处方</button>
      </div>
    `;
    
    openModal(content);
    
    loadFormulasForSelect();
    renderPrescriptionHerbsDetail();
    updatePrescriptionTotals();
  } catch (error) {
    showToast('加载失败', 'error');
    console.error(error);
  }
}

async function loadFormulasForSelect() {
  try {
    const formulas = await API.getFormulas();
    const select = document.getElementById('formula-select');
    if (select) {
      formulas.forEach(f => {
        const option = document.createElement('option');
        option.value = f.id;
        option.textContent = f.name;
        select.appendChild(option);
      });
    }
  } catch (e) {}
}

async function applyFormula(formulaId) {
  if (!formulaId) return;
  
  try {
    const formula = await API.getFormula(formulaId);
    prescriptionHerbs = formula.herbs.map(h => ({
      herb_id: h.herb_id,
      herb_name: h.name,
      dose: h.dose,
      price: h.price,
      min_dose: h.min_dose,
      max_dose: h.max_dose,
      is_modified: 0,
      dose_reason: null
    }));
    
    document.querySelectorAll('#prescription-herb-selector .herb-select-item').forEach(item => {
      const id = parseInt(item.dataset.id);
      const checkbox = item.querySelector('input[type="checkbox"]');
      const selected = prescriptionHerbs.some(h => h.herb_id === id);
      checkbox.checked = selected;
      item.classList.toggle('selected', selected);
    });
    
    renderPrescriptionHerbsDetail();
    updatePrescriptionTotals();
  } catch (e) {
    showToast('加载方剂失败', 'error');
  }
}

function togglePrescriptionHerb(herbId, checkbox) {
  const item = checkbox.closest('.herb-select-item');
  const herb = prescriptionHerbList.find(h => h.id === herbId);
  
  if (checkbox.checked) {
    prescriptionHerbs.push({
      herb_id: herb.id,
      herb_name: herb.name,
      dose: herb.min_dose || 6,
      price: herb.price,
      min_dose: herb.min_dose,
      max_dose: herb.max_dose,
      is_modified: 0,
      dose_reason: null
    });
    item.classList.add('selected');
  } else {
    prescriptionHerbs = prescriptionHerbs.filter(h => h.herb_id !== herbId);
    item.classList.remove('selected');
  }
  
  renderPrescriptionHerbsDetail();
  updatePrescriptionTotals();
}

function renderPrescriptionHerbsDetail() {
  const container = document.getElementById('prescription-herbs-detail');
  if (!container) return;
  
  if (prescriptionHerbs.length === 0) {
    container.innerHTML = '<div style="color:#999; padding:20px; text-align:center;">请选择药材</div>';
    return;
  }
  
  container.innerHTML = `
    <div class="prescription-herbs-list">
      ${prescriptionHerbs.map((h, idx) => {
        const isOverDose = h.max_dose && h.dose > h.max_dose;
        return `
          <div class="prescription-herb-item ${isOverDose ? 'warning' : ''}" data-index="${idx}">
            <span class="herb-name">${h.herb_name}</span>
            <input type="number" class="dose-input" value="${h.dose}" 
                   onchange="updatePrescriptionHerbDose(${idx}, this.value)"
                   min="0" step="0.5">
            <span>g</span>
            <span class="herb-price">¥${(h.dose * h.price).toFixed(2)}</span>
            <button class="btn btn-sm btn-danger" onclick="removePrescriptionHerb(${idx})">移除</button>
          </div>
          ${isOverDose ? `
            <div style="margin-left:10px; margin-bottom:8px;">
              <div class="dose-warning">⚠️ 剂量超出常用范围(${h.min_dose || 0}-${h.max_dose}g)</div>
              <input type="text" class="dose-reason-input" placeholder="请填写剂量调整原因..." 
                     value="${h.dose_reason || ''}" onchange="updateDoseReason(${idx}, this.value)"
                     style="width:100%; padding:6px 10px; border:1px solid #ff9800; border-radius:4px; margin-top:4px;">
            </div>
          ` : ''}
        `;
      }).join('')}
    </div>
  `;
}

function updatePrescriptionHerbDose(index, dose) {
  const h = prescriptionHerbs[index];
  h.dose = parseFloat(dose) || 0;
  
  if (h.max_dose && h.dose > h.max_dose) {
    h.is_modified = 1;
  } else if (h.min_dose && h.dose < h.min_dose) {
    h.is_modified = 1;
  } else {
    h.is_modified = 0;
  }
  
  renderPrescriptionHerbsDetail();
  updatePrescriptionTotals();
}

function updateDoseReason(index, reason) {
  prescriptionHerbs[index].dose_reason = reason;
}

function removePrescriptionHerb(index) {
  const removed = prescriptionHerbs.splice(index, 1)[0];
  
  const item = document.querySelector(`#prescription-herb-selector .herb-select-item[data-id="${removed.herb_id}"]`);
  if (item) {
    item.classList.remove('selected');
    const checkbox = item.querySelector('input[type="checkbox"]');
    if (checkbox) checkbox.checked = false;
  }
  
  renderPrescriptionHerbsDetail();
  updatePrescriptionTotals();
}

function updatePrescriptionTotals() {
  let totalDose = 0;
  let totalCost = 0;
  
  for (const h of prescriptionHerbs) {
    totalDose += h.dose;
    totalCost += h.dose * h.price;
  }
  
  const doseEl = document.getElementById('total-dose');
  const costEl = document.getElementById('total-cost');
  if (doseEl) doseEl.textContent = totalDose.toFixed(1);
  if (costEl) costEl.textContent = '¥' + totalCost.toFixed(2);
}

async function savePrescription(id) {
  const form = document.getElementById('prescription-form');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  if (!data.patient_id) {
    showToast('请选择患者', 'warning');
    return;
  }
  
  if (prescriptionHerbs.length === 0) {
    showToast('请至少添加一味药材', 'warning');
    return;
  }
  
  const hasOverDose = prescriptionHerbs.some(h => h.is_modified);
  if (hasOverDose) {
    const allHasReason = prescriptionHerbs.every(h => !h.is_modified || (h.dose_reason && h.dose_reason.trim()));
    if (!allHasReason) {
      showToast('剂量超出范围的药材请填写调整原因', 'warning');
      return;
    }
  }
  
  data.herbs = prescriptionHerbs;
  
  try {
    if (id) {
      await API.updatePrescription(id, data);
      showToast('处方更新成功', 'success');
    } else {
      await API.createPrescription(data);
      showToast('处方开具成功', 'success');
    }
    closeModal();
    loadPrescriptions();
    if (currentPage === 'dashboard') loadDashboard();
  } catch (error) {
    showToast(error.message || '保存失败', 'error');
  }
}

async function copyPrescription(id) {
  closeModal();
  try {
    const prescription = await API.getPrescription(id);
    openPrescriptionModal(null);
    setTimeout(() => {
      const form = document.getElementById('prescription-form');
      if (form) {
        form.chief_complaint.value = prescription.chief_complaint || '';
        form.diagnosis.value = prescription.diagnosis || '';
      }
      prescriptionHerbs = prescription.herbs.map(h => ({
        herb_id: h.herb_id,
        herb_name: h.herb_name,
        dose: h.dose,
        price: h.price,
        min_dose: 0,
        max_dose: 0,
        is_modified: h.is_modified,
        dose_reason: h.dose_reason
      }));
      renderPrescriptionHerbsDetail();
      updatePrescriptionTotals();
    }, 200);
  } catch (error) {
    showToast('复制失败', 'error');
  }
}

function viewDecoctionByPrescription(prescriptionId) {
  closeModal();
  navigateTo('decoctions');
  setTimeout(() => {
    document.getElementById('decoction-status-filter').value = '';
    loadDecoctions();
  }, 300);
}

document.addEventListener('DOMContentLoaded', () => {
  const statusFilter = document.getElementById('prescription-status-filter');
  if (statusFilter) {
    statusFilter.addEventListener('change', loadPrescriptions);
  }
});
