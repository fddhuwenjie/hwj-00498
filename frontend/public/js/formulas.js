let formulaSearchTimeout = null;
let currentFormulaHerbs = [];
let allHerbs = [];

async function loadFormulas() {
  try {
    const keyword = document.getElementById('formula-search')?.value || '';
    const herbKeyword = document.getElementById('formula-herb-search')?.value || '';
    
    const params = {};
    if (keyword) params.keyword = keyword;
    if (herbKeyword) params.herb = herbKeyword;
    
    const formulas = await API.getFormulas(params);
    renderFormulaGrid(formulas);
  } catch (error) {
    showToast('加载方剂失败', 'error');
    console.error(error);
  }
}

function renderFormulaGrid(formulas) {
  const grid = document.getElementById('formula-grid');
  
  if (formulas.length === 0) {
    grid.innerHTML = '<div class="empty-state" style="grid-column: 1/-1;"><div class="empty-state-icon">📜</div><p>暂无论方剂数据</p></div>';
    return;
  }
  
  grid.innerHTML = formulas.map(formula => `
    <div class="formula-card" onclick="viewFormula(${formula.id})">
      <h4>${formula.name}</h4>
      <div class="symptoms">${formula.symptoms || '暂无描述'}</div>
      <div class="herb-tags">
        <span class="herb-tag">加载中...</span>
      </div>
      <div class="formula-card-footer">
        <span class="frequency">${formula.frequency || '每日1剂'}</span>
        <button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); copyToPrescription(${formula.id})">复制为处方</button>
      </div>
    </div>
  `).join('');
}

async function viewFormula(id) {
  try {
    const formula = await API.getFormula(id);
    
    const content = `
      <div class="modal-header">
        <h3>方剂详情 - ${formula.name}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body">
        <div class="prescription-detail-section">
          <h4>基本信息</h4>
          <div class="prescription-detail-row"><span class="label">方名:</span><span class="value">${formula.name}</span></div>
          <div class="prescription-detail-row"><span class="label">适用症状:</span><span class="value">${formula.symptoms || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">服用频次:</span><span class="value">${formula.frequency || '-'}</span></div>
        </div>
        <div class="prescription-detail-section">
          <h4>组成药材</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead>
              <tr><th>药材</th><th>剂量</th><th>功效</th><th>常用剂量</th></tr>
            </thead>
            <tbody>
              ${formula.herbs.map(h => `
                <tr>
                  <td>${h.name}</td>
                  <td>${h.dose}g</td>
                  <td style="max-width:200px;">${h.effects || '-'}</td>
                  <td>${h.min_dose || 0}-${h.max_dose || 0}g</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="prescription-detail-section">
          <h4>煎煮方法</h4>
          <p style="line-height:1.6; color:#555;">${formula.decoction_method || '-'}</p>
        </div>
        <div class="prescription-detail-section">
          <h4>注意事项</h4>
          <p style="line-height:1.6; color:#555;">${formula.notes || '-'}</p>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">关闭</button>
        <button class="btn" onclick="closeModal(); editFormula(${formula.id})">编辑</button>
        <button class="btn btn-primary" onclick="copyToPrescription(${formula.id})">复制为处方</button>
      </div>
    `;
    
    openModal(content);
  } catch (error) {
    showToast('加载方剂详情失败', 'error');
  }
}

async function openFormulaModal(formula = null) {
  try {
    allHerbs = await API.getHerbs();
    currentFormulaHerbs = formula?.herbs ? formula.herbs.map(h => ({
      herb_id: h.herb_id || h.id,
      name: h.name,
      dose: h.dose,
      min_dose: h.min_dose,
      max_dose: h.max_dose,
      price: h.price
    })) : [];
    
    const isEdit = !!formula;
    const title = isEdit ? '编辑方剂' : '新增方剂';
    
    const content = `
      <div class="modal-header">
        <h3>${title}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body">
        <form id="formula-form">
          <div class="form-group">
            <label>方剂名称 *</label>
            <input type="text" name="name" value="${formula?.name || ''}" required>
          </div>
          <div class="form-group">
            <label>适用症状</label>
            <textarea name="symptoms" rows="2">${formula?.symptoms || ''}</textarea>
          </div>
          <div class="form-group">
            <label>组成药材</label>
            <div class="herb-selector" id="herb-selector">
              ${allHerbs.map(h => {
                const selected = currentFormulaHerbs.some(ch => ch.herb_id === h.id);
                return `
                  <div class="herb-select-item ${selected ? 'selected' : ''}" data-id="${h.id}" data-name="${h.name}" data-price="${h.price}" data-min="${h.min_dose}" data-max="${h.max_dose}">
                    <input type="checkbox" ${selected ? 'checked' : ''} onchange="toggleFormulaHerb(${h.id}, '${h.name}', ${h.price}, ${h.min_dose}, ${h.max_dose}, this)">
                    <div class="herb-select-info">
                      <div class="herb-select-name">${h.name}</div>
                      <div class="herb-select-meta">${h.min_dose || 0}-${h.max_dose || 0}g · ¥${h.price}/g</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          <div id="selected-herbs-doses"></div>
          <div class="form-group">
            <label>煎煮方法</label>
            <textarea name="decoction_method" rows="2">${formula?.decoction_method || ''}</textarea>
          </div>
          <div class="form-group">
            <label>服用频次</label>
            <input type="text" name="frequency" value="${formula?.frequency || ''}">
          </div>
          <div class="form-group">
            <label>注意事项</label>
            <textarea name="notes" rows="2">${formula?.notes || ''}</textarea>
          </div>
        </form>
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn btn-primary" onclick="saveFormula(${formula?.id || 'null'})">保存</button>
      </div>
    `;
    
    openModal(content);
    renderSelectedHerbDoses();
  } catch (error) {
    showToast('加载失败', 'error');
  }
}

function toggleFormulaHerb(id, name, price, minDose, maxDose, checkbox) {
  const item = checkbox.closest('.herb-select-item');
  
  if (checkbox.checked) {
    currentFormulaHerbs.push({
      herb_id: id,
      name,
      dose: minDose || 6,
      min_dose: minDose,
      max_dose: maxDose,
      price
    });
    item.classList.add('selected');
  } else {
    currentFormulaHerbs = currentFormulaHerbs.filter(h => h.herb_id !== id);
    item.classList.remove('selected');
  }
  
  renderSelectedHerbDoses();
}

function renderSelectedHerbDoses() {
  const container = document.getElementById('selected-herbs-doses');
  if (!container) return;
  
  if (currentFormulaHerbs.length === 0) {
    container.innerHTML = '';
    return;
  }
  
  container.innerHTML = `
    <div class="form-group">
      <label>药材剂量</label>
      <div class="prescription-herbs-list">
        ${currentFormulaHerbs.map((h, idx) => `
          <div class="prescription-herb-item" data-index="${idx}">
            <span class="herb-name">${h.name}</span>
            <input type="number" class="dose-input" value="${h.dose}" 
                   onchange="updateFormulaHerbDose(${idx}, this.value)"
                   min="0" step="0.5">
            <span>g</span>
            <span class="herb-price">¥${(h.dose * h.price).toFixed(2)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function updateFormulaHerbDose(index, dose) {
  currentFormulaHerbs[index].dose = parseFloat(dose) || 0;
  renderSelectedHerbDoses();
}

async function editFormula(id) {
  try {
    const formula = await API.getFormula(id);
    openFormulaModal(formula);
  } catch (error) {
    showToast('加载方剂失败', 'error');
  }
}

async function saveFormula(id) {
  if (currentFormulaHerbs.length === 0) {
    showToast('请至少选择一味药材', 'warning');
    return;
  }
  
  const form = document.getElementById('formula-form');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  data.herbs = currentFormulaHerbs.map(h => ({
    herb_id: h.herb_id,
    dose: h.dose
  }));
  
  try {
    if (id) {
      await API.updateFormula(id, data);
      showToast('方剂更新成功', 'success');
    } else {
      await API.createFormula(data);
      showToast('方剂添加成功', 'success');
    }
    closeModal();
    loadFormulas();
  } catch (error) {
    showToast(error.message || '保存失败', 'error');
  }
}

function copyToPrescription(formulaId) {
  closeModal();
  if (typeof openPrescriptionModal === 'function') {
    openPrescriptionModal(null, formulaId);
  } else {
    navigateTo('prescriptions');
    setTimeout(() => openPrescriptionModal(null, formulaId), 300);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const searchInput = document.getElementById('formula-search');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(formulaSearchTimeout);
      formulaSearchTimeout = setTimeout(loadFormulas, 300);
    });
  }
  
  const herbSearch = document.getElementById('formula-herb-search');
  if (herbSearch) {
    herbSearch.addEventListener('input', () => {
      clearTimeout(formulaSearchTimeout);
      formulaSearchTimeout = setTimeout(loadFormulas, 300);
    });
  }
});
