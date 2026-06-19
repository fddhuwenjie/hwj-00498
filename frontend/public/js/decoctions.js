let currentDecoctionStatus = '';

async function loadDecoctions() {
  try {
    const status = document.getElementById('decoction-status-filter')?.value || currentDecoctionStatus;
    
    const params = {};
    if (status) params.status = status;
    
    const decoctions = await API.getDecoctions(params);
    renderDecoctionCards(decoctions);
  } catch (error) {
    showToast('加载煎煮记录失败', 'error');
    console.error(error);
  }
}

function renderDecoctionCards(decoctions) {
  const container = document.getElementById('decoction-cards');
  
  if (decoctions.length === 0) {
    container.innerHTML = '<div class="empty-state" style="grid-column: 1/-1;"><div class="empty-state-icon">🔥</div><p>暂无煎煮记录</p></div>';
    return;
  }
  
  container.innerHTML = decoctions.map(d => `
    <div class="decoction-card">
      <div class="decoction-card-header">
        <div>
          <h4>处方 #${d.prescription_id}</h4>
          <div class="patient-info">${d.patient_name} · ${d.formula_name || '自拟方'}</div>
        </div>
        <span class="status-badge ${getStatusClass(d.status)}">${getStatusText(d.status)}</span>
      </div>
      <div class="decoction-details">
        <div class="decoction-detail-item">
          <span class="label">浸泡:</span>
          <span class="value">${d.soak_time || 30}分钟</span>
        </div>
        <div class="decoction-detail-item">
          <span class="label">一煎:</span>
          <span class="value">${d.first_boil_time || 30}分钟</span>
        </div>
        <div class="decoction-detail-item">
          <span class="label">二煎:</span>
          <span class="value">${d.second_boil_time || 20}分钟</span>
        </div>
        <div class="decoction-detail-item">
          <span class="label">火候:</span>
          <span class="value">${d.heat_level === 'low' ? '小火' : d.heat_level === 'high' ? '大火' : '中火'}</span>
        </div>
        <div class="decoction-detail-item">
          <span class="label">出液量:</span>
          <span class="value">${d.output_volume ? d.output_volume + 'ml' : '-'}</span>
        </div>
        <div class="decoction-detail-item">
          <span class="label">操作人:</span>
          <span class="value">${d.operator || '-'}</span>
        </div>
      </div>
      <div style="font-size:12px; color:#888; margin-bottom:12px;">
        创建时间: ${formatDateTime(d.created_at)}
        ${d.start_time ? `<br>开始时间: ${formatDateTime(d.start_time)}` : ''}
        ${d.finish_time ? `<br>完成时间: ${formatDateTime(d.finish_time)}` : ''}
      </div>
      <div class="decoction-card-footer">
        <div style="font-size:12px; color:#888;">
          总剂量: ${d.total_dose}g · 费用: ¥${d.total_cost}
        </div>
        <div class="decoction-actions">
          <button class="btn btn-sm" onclick="viewDecoctionDetail(${d.id})">详情</button>
          ${renderActionButton(d)}
        </div>
      </div>
    </div>
  `).join('');
}

function renderActionButton(d) {
  if (d.status === 'cancelled') {
    return '';
  }
  switch(d.status) {
    case 'pending_material':
      return `<button class="btn btn-sm btn-primary" onclick="updateDecoctionStatus(${d.id}, 'pending_decoction')">配药完成</button>`;
    case 'pending_decoction':
      return `<button class="btn btn-sm" onclick="updateDecoctionStatus(${d.id}, 'pending_material')">退回配药</button>
              <button class="btn btn-sm btn-primary" onclick="updateDecoctionStatus(${d.id}, 'boiling')">开始煎煮</button>`;
    case 'boiling':
      return `<button class="btn btn-sm" onclick="updateDecoctionStatus(${d.id}, 'pending_material')">退回配药</button>
              <button class="btn btn-sm btn-primary" onclick="updateDecoctionStatus(${d.id}, 'completed')">完成煎煮</button>`;
    case 'completed':
      return `<button class="btn btn-sm btn-primary" onclick="updateDecoctionStatus(${d.id}, 'picked')">已领取</button>`;
    case 'picked':
      return '';
    default:
      return '';
  }
}

async function viewDecoctionDetail(id) {
  try {
    const decoction = await API.getDecoction(id);
    const dispensing = decoction.dispensing || [];
    const activeDispensing = dispensing.filter(d => d.rollback_flag === 0);
    const rolledBackDispensing = dispensing.filter(d => d.rollback_flag === 1);

    const stockWarnings = decoction.herbs.filter(h => (h.current_stock || 0) < h.dose);
    
    const content = `
      <div class="modal-header">
        <h3>煎煮详情 #${decoction.id}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body" style="max-height:78vh;overflow-y:auto;">
        <div class="prescription-detail-section">
          <h4>基本信息</h4>
          <div class="form-row">
            <div class="prescription-detail-row"><span class="label">患者:</span><span class="value">${decoction.patient_name}</span></div>
            <div class="prescription-detail-row"><span class="label">方剂:</span><span class="value">${decoction.formula_name || '自拟方'}</span></div>
          </div>
          <div class="prescription-detail-row"><span class="label">诊断:</span><span class="value">${decoction.diagnosis || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">状态:</span><span class="value"><span class="status-badge ${getStatusClass(decoction.status)}">${getStatusText(decoction.status)}</span></span></div>
        </div>

        ${decoction.status === 'cancelled' ? `
        <div class="prescription-detail-section" style="background:#ffebee;border-radius:8px;padding:16px;border-left:4px solid #f44336;">
          <h4 style="color:#c62828;">❌ 处方已取消</h4>
          <p style="color:#555;">该处方已被取消，相关库存已回滚（如有配药）。</p>
        </div>
        ` : ''}

        ${stockWarnings.length > 0 && decoction.status === 'pending_material' ? `
        <div class="prescription-detail-section" style="background:#ffebee;border-radius:8px;padding:16px;border-left:4px solid #f44336;">
          <h4 style="color:#c62828;">⚠️ 库存预警（配药将失败）</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead><tr><th>药材</th><th>需要</th><th>可用</th><th>缺口</th></tr></thead>
            <tbody>
              ${stockWarnings.map(h => {
                const need = h.dose;
                const have = h.current_stock || 0;
                const gap = Math.max(0, need - have);
                return `<tr>
                  <td><strong>${h.herb_name}</strong></td>
                  <td>${need}g</td>
                  <td style="color:#f44336;">${have}g</td>
                  <td style="color:#f44336;font-weight:600;">-${gap}g</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        ` : ''}

        <div class="prescription-detail-section">
          <h4>处方药材</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead>
              <tr><th>药材</th><th>剂量</th><th>当前库存</th><th>单价</th><th>小计</th></tr>
            </thead>
            <tbody>
              ${decoction.herbs.map(h => {
                const enough = (h.current_stock || 0) >= h.dose;
                return `<tr>
                  <td>${h.herb_name}</td>
                  <td>${h.dose}g</td>
                  <td style="${!enough ? 'color:#f44336;font-weight:500;' : ''}">${h.current_stock || 0}g</td>
                  <td>¥${h.price}/g</td>
                  <td>¥${(h.dose * h.price).toFixed(2)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>

        ${activeDispensing.length > 0 ? `
        <div class="prescription-detail-section" style="background:#e8f5e9;border-radius:8px;padding:16px;border-left:4px solid #4caf50;">
          <h4 style="color:#2e7d32;">✅ 配药批次明细（FEFO近效期先出）</h4>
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

        <div class="prescription-detail-section">
          <h4>煎煮参数</h4>
          <div class="form-row-3">
            <div class="prescription-detail-row"><span class="label">浸泡时长:</span><span class="value">${decoction.soak_time || 30}分钟</span></div>
            <div class="prescription-detail-row"><span class="label">一煎时间:</span><span class="value">${decoction.first_boil_time || 30}分钟</span></div>
            <div class="prescription-detail-row"><span class="label">二煎时间:</span><span class="value">${decoction.second_boil_time || 20}分钟</span></div>
          </div>
          <div class="form-row">
            <div class="prescription-detail-row"><span class="label">火候:</span><span class="value">${decoction.heat_level === 'low' ? '小火' : decoction.heat_level === 'high' ? '大火' : '中火'}</span></div>
            <div class="prescription-detail-row"><span class="label">出液量:</span><span class="value">${decoction.output_volume ? decoction.output_volume + 'ml' : '-'}</span></div>
          </div>
          <div class="prescription-detail-row"><span class="label">操作人:</span><span class="value">${decoction.operator || '-'}</span></div>
        </div>

        <div class="prescription-detail-section">
          <h4>时间记录</h4>
          <div class="form-row">
            <div class="prescription-detail-row"><span class="label">创建时间:</span><span class="value">${formatDateTime(decoction.created_at)}</span></div>
            <div class="prescription-detail-row"><span class="label">开始时间:</span><span class="value">${formatDateTime(decoction.start_time)}</span></div>
          </div>
          <div class="prescription-detail-row"><span class="label">完成时间:</span><span class="value">${formatDateTime(decoction.finish_time)}</span></div>
        </div>

        ${decoction.notes ? `
        <div class="prescription-detail-section">
          <h4>备注</h4>
          <p>${decoction.notes}</p>
        </div>` : ''}
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">关闭</button>
        ${decoction.status !== 'picked' && decoction.status !== 'cancelled' ? `
          <button class="btn" onclick="closeModal(); editDecoction(${decoction.id})">编辑</button>
          ${renderActionButton(decoction).replace(/onclick="/g, 'onclick="closeModal(); ')}
        ` : ''}
      </div>
    `;
    
    openModal(content);
  } catch (error) {
    showToast('加载详情失败', 'error');
    console.error(error);
  }
}

async function updateDecoctionStatus(id, status) {
  let operator = null;
  
  if (status !== 'pending_material') {
    operator = prompt('请输入操作人姓名:', '');
    if (operator === null) return;
    if (!operator.trim()) {
      showToast('请输入操作人姓名', 'warning');
      return;
    }
  } else {
    if (!confirm('确定要退回待配药状态吗？库存将自动回滚。')) return;
    operator = prompt('请输入退回操作人姓名:', '');
    if (operator === null) return;
  }
  
  try {
    const result = await API.updateDecoctionStatus(id, { status, operator: operator.trim() });
    
    let msg = '状态更新成功';
    if (result.message) {
      msg = result.message;
    }
    if (result.dispensing_summary) {
      const detail = result.dispensing_summary.map(s => 
        `${s.herb_name}: ${s.batches.map(b => `${b.batch_no}(${b.deducted}g)`).join(' + ')}`
      ).join('; ');
      showToast(msg + '\n' + detail, 'success');
    } else {
      showToast(msg, 'success');
    }
    
    closeModal();
    loadDecoctions();
    if (currentPage === 'dashboard') loadDashboard();
  } catch (error) {
    if (error.message && error.message.includes('库存不足')) {
      try {
        const resp = JSON.parse(error.message.replace(/^[^{]*/, '').match(/\{.*\}/)?.[0] || '{}');
        if (resp.shortage_details) {
          const detail = resp.shortage_details.map(s => 
            `${s.herb_name}: 需要${s.required}g，仅有${s.available}g，缺口${s.shortage}g`
          ).join('\n');
          alert('库存不足，无法完成配药：\n\n' + detail);
        } else {
          showToast(error.message, 'error');
        }
      } catch (e) {
        showToast(error.message || '库存不足', 'error');
      }
    } else {
      showToast(error.message || '更新失败', 'error');
    }
  }
}

async function editDecoction(id) {
  try {
    const decoction = await API.getDecoction(id);
    
    const content = `
      <div class="modal-header">
        <h3>编辑煎煮任务 #${id}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body">
        <form id="decoction-edit-form">
          <div class="form-row-3">
            <div class="form-group">
              <label>浸泡时长(分钟)</label>
              <input type="number" name="soak_time" value="${decoction.soak_time || 30}">
            </div>
            <div class="form-group">
              <label>一煎时间(分钟)</label>
              <input type="number" name="first_boil_time" value="${decoction.first_boil_time || 30}">
            </div>
            <div class="form-group">
              <label>二煎时间(分钟)</label>
              <input type="number" name="second_boil_time" value="${decoction.second_boil_time || 20}">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>火候</label>
              <select name="heat_level">
                <option value="low" ${decoction.heat_level === 'low' ? 'selected' : ''}>小火</option>
                <option value="medium" ${decoction.heat_level === 'medium' ? 'selected' : ''}>中火</option>
                <option value="high" ${decoction.heat_level === 'high' ? 'selected' : ''}>大火</option>
              </select>
            </div>
            <div class="form-group">
              <label>出液量(ml)</label>
              <input type="number" name="output_volume" value="${decoction.output_volume || ''}">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>操作人</label>
              <input type="text" name="operator" value="${decoction.operator || ''}">
            </div>
            <div class="form-group">
              <label>状态</label>
              <select name="status">
                <option value="pending_material" ${decoction.status === 'pending_material' ? 'selected' : ''}>待配药</option>
                <option value="pending_decoction" ${decoction.status === 'pending_decoction' ? 'selected' : ''}>待煎煮</option>
                <option value="boiling" ${decoction.status === 'boiling' ? 'selected' : ''}>煎煮中</option>
                <option value="completed" ${decoction.status === 'completed' ? 'selected' : ''}>已完成</option>
                <option value="picked" ${decoction.status === 'picked' ? 'selected' : ''}>已领取</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>备注</label>
            <textarea name="notes" rows="2">${decoction.notes || ''}</textarea>
          </div>
        </form>
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">取消</button>
        <button class="btn btn-primary" onclick="saveDecoction(${id})">保存</button>
      </div>
    `;
    
    openModal(content);
  } catch (error) {
    showToast('加载失败', 'error');
  }
}

async function saveDecoction(id) {
  const form = document.getElementById('decoction-edit-form');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  data.soak_time = parseInt(data.soak_time) || 30;
  data.first_boil_time = parseInt(data.first_boil_time) || 30;
  data.second_boil_time = parseInt(data.second_boil_time) || 20;
  data.output_volume = data.output_volume ? parseInt(data.output_volume) : null;
  
  try {
    await API.updateDecoction(id, data);
    showToast('保存成功', 'success');
    closeModal();
    loadDecoctions();
  } catch (error) {
    showToast('保存失败', 'error');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const statusFilter = document.getElementById('decoction-status-filter');
  if (statusFilter) {
    statusFilter.addEventListener('change', () => {
      currentDecoctionStatus = statusFilter.value;
      loadDecoctions();
    });
  }
  
  document.querySelectorAll('.status-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.status-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentDecoctionStatus = tab.dataset.status;
      
      const select = document.getElementById('decoction-status-filter');
      if (select) select.value = tab.dataset.status;
      
      loadDecoctions();
    });
  });
});
