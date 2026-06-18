async function loadReports() {
  try {
    const [summary, realConsumption, batchValue, expiringBatches, lowStockHerbs, abnormalRecords, symptoms] = await Promise.all([
      API.getStatsSummary(),
      API.getMonthRealConsumption(),
      API.getBatchStockValue(),
      API.getExpiringBatches(30),
      API.getLowStockHerbs(),
      API.getDispensingAbnormal(),
      API.getSymptoms()
    ]);
    
    document.getElementById('report-month-prescriptions').textContent = summary.monthPrescriptions;
    document.getElementById('report-total-prescriptions').textContent = summary.totalPrescriptions;
    document.getElementById('report-completion-rate').textContent = summary.completionRate + '%';
    document.getElementById('report-stock-value').textContent = '¥' + Number(summary.stockValue).toFixed(2);
    
    renderRealConsumptionList('report-real-consumption', realConsumption);
    renderBatchValueTable(batchValue);
    renderExpiringBatchesTable(expiringBatches);
    renderLowStockHerbsTable(lowStockHerbs);
    renderAbnormalTable(abnormalRecords);
    renderSymptomList('report-symptoms', symptoms);
    
  } catch (error) {
    showToast('加载报表失败', 'error');
    console.error(error);
  }
}

function renderRealConsumptionList(containerId, data) {
  const container = document.getElementById(containerId);
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>暂无本月配药数据</p></div>';
    return;
  }
  
  const maxDose = Math.max(...data.map(d => d.total_dose || d.total_grams || 0));
  
  container.innerHTML = data.map((item, index) => `
    <div class="ranking-item">
      <div class="ranking-num">${index + 1}</div>
      <div class="ranking-info">
        <div class="ranking-name">${item.herb_name || item.name}</div>
        <div class="ranking-bar-container">
          <div class="ranking-bar" style="width: ${maxDose > 0 ? (((item.total_dose || item.total_grams || 0) / maxDose) * 100) : 0}%"></div>
        </div>
      </div>
      <div class="ranking-value">${(item.total_dose || item.total_grams || 0).toFixed(0)}g</div>
    </div>
  `).join('');
}

function renderBatchValueTable(data) {
  const tbody = document.getElementById('report-batch-value-table');
  const summaryEl = document.getElementById('report-batch-value-summary');
  
  if (!data || data.length === 0) {
    if (summaryEl) summaryEl.textContent = '¥0.00';
    tbody.innerHTML = '<tr><td colspan="8" class="empty-state"><div class="empty-state-icon">📦</div><p>暂无批次数据</p></td></tr>';
    return;
  }
  
  const totalValue = data.reduce((sum, b) => sum + (b.batch_value || b.total_value || 0), 0);
  if (summaryEl) summaryEl.textContent = '¥' + Number(totalValue).toFixed(2);
  
  tbody.innerHTML = data.map(item => {
    const days = getDaysRemaining(item.expiry_date);
    const isExpired = days !== null && days < 0;
    const isNear = days !== null && days >= 0 && days <= 30;
    const remaining = item.remaining_grams || 0;
    const inbound = item.inbound_grams || remaining;
    const lowRatio = inbound > 0 ? (remaining / inbound) : 0;
    
    return `
      <tr>
        <td><strong>${item.herb_name || item.name}</strong></td>
        <td>${item.batch_no || '-'}</td>
        <td>${item.supplier || '-'}</td>
        <td>${remaining.toFixed(0)}g / ${inbound.toFixed(0)}g</td>
        <td>¥${Number(item.unit_price || 0).toFixed(2)}/g</td>
        <td>¥${Number(item.batch_value || item.total_value || 0).toFixed(2)}</td>
        <td>${item.expiry_date || '-'}</td>
        <td>
          ${isExpired 
            ? '<span class="status-badge danger">已过期</span>' 
            : isNear 
              ? '<span class="status-badge warning">临期</span>' 
              : lowRatio < 0.2 
                ? '<span class="status-badge info">低剩余</span>' 
                : '<span class="status-badge completed">正常</span>'}
        </td>
      </tr>
    `;
  }).join('');
}

function renderExpiringBatchesTable(data) {
  const tbody = document.getElementById('report-expiring-batches-table');
  const countEl = document.getElementById('report-expiring-batches-count');
  
  if (!data || data.length === 0) {
    if (countEl) countEl.textContent = '0';
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><div class="empty-state-icon">✅</div><p>暂无30天内临期批次</p></td></tr>';
    return;
  }
  
  if (countEl) countEl.textContent = data.length;
  
  tbody.innerHTML = data.map(item => {
    const days = item.days_remaining !== undefined ? Math.ceil(item.days_remaining) : getDaysRemaining(item.expiry_date);
    const isExpired = days !== null && days < 0;
    const remaining = item.remaining_grams || 0;
    
    return `
      <tr>
        <td><strong>${item.herb_name || item.name}</strong></td>
        <td>${item.batch_no || '-'}</td>
        <td>${item.supplier || '-'}</td>
        <td style="${remaining <= 50 ? 'color:#f44336;font-weight:500;' : ''}">${remaining.toFixed(0)}g</td>
        <td>¥${Number(item.unit_price || 0).toFixed(2)}/g</td>
        <td class="${isExpired ? 'status-badge danger' : (days !== null && days <= 7) ? 'status-badge warning' : ''}" 
            style="${isExpired || (days !== null && days <= 7) ? 'padding:2px 8px;border-radius:4px;' : ''}">
          ${item.expiry_date || '-'}
        </td>
        <td>
          <span class="status-badge ${isExpired ? 'danger' : (days !== null && days <= 7) ? 'warning' : 'info'}">
            ${isExpired ? '已过期' : days + '天'}
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

function renderLowStockHerbsTable(data) {
  const tbody = document.getElementById('report-low-stock-table');
  const countEl = document.getElementById('report-low-stock-count');
  
  if (!data || data.length === 0) {
    if (countEl) countEl.textContent = '0';
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><div class="empty-state-icon">✅</div><p>库存充足</p></td></tr>';
    return;
  }
  
  if (countEl) countEl.textContent = data.length;
  
  tbody.innerHTML = data.map(item => {
    const totalStock = item.total_stock !== undefined ? item.total_stock : (item.stock || 0);
    return `
      <tr>
        <td><strong>${item.herb_name || item.name}</strong></td>
        <td>${totalStock.toFixed(0)}g</td>
        <td>${item.threshold || 100}g</td>
        <td>${item.batch_count || '-'}</td>
        <td>¥${Number(item.lowest_price || item.price || 0).toFixed(2)}/g</td>
        <td>
          <span class="status-badge ${totalStock === 0 ? 'danger' : 'warning'}">
            ${totalStock === 0 ? '缺货' : '库存不足'}
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

function renderAbnormalTable(data) {
  const tbody = document.getElementById('report-abnormal-table');
  const countEl = document.getElementById('report-abnormal-count');
  
  if (!data || data.length === 0) {
    if (countEl) countEl.textContent = '0';
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><div class="empty-state-icon">✅</div><p>暂无配药异常记录</p></td></tr>';
    return;
  }
  
  if (countEl) countEl.textContent = data.length;
  
  tbody.innerHTML = data.map(item => `
    <tr>
      <td><strong>${item.prescription_id ? '#' + item.prescription_id : '-'}</strong></td>
      <td>${item.decoction_id ? '#' + item.decoction_id : '-'}</td>
      <td>${item.herb_name || '-'}</td>
      <td><span class="status-badge warning">退回回滚</span></td>
      <td>${item.rollback_operator || item.operator || '-'}</td>
      <td>${item.rollback_at || item.operated_at || '-'}</td>
      <td>批:${item.batch_no || '-'} / 克数:${(item.deducted_grams || 0).toFixed(0)}g</td>
    </tr>
  `).join('');
}

function exportCSV(type) {
  const typeMap = {
    'prescriptions': '处方数据',
    'herbs': '药材数据',
    'batch_stock': '批次库存',
    'inventory_transactions': '库存流水'
  };
  API.exportCSV(type);
  showToast(`已开始导出${typeMap[type] || '数据'}，请在新窗口查看`, 'success');
}
