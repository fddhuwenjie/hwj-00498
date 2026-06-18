async function loadReports() {
  try {
    const [summary, consumption, symptoms, expiring] = await Promise.all([
      API.getStatsSummary(),
      API.getHerbConsumption(),
      API.getSymptoms(),
      API.getExpiringStock()
    ]);
    
    document.getElementById('report-month-prescriptions').textContent = summary.monthPrescriptions;
    document.getElementById('report-total-prescriptions').textContent = summary.totalPrescriptions;
    document.getElementById('report-completion-rate').textContent = summary.completionRate + '%';
    document.getElementById('report-stock-value').textContent = '¥' + Number(summary.stockValue).toFixed(2);
    
    renderConsumptionList('report-herb-consumption', consumption);
    renderSymptomList('report-symptoms', symptoms);
    renderExpiringTable(expiring);
    
  } catch (error) {
    showToast('加载报表失败', 'error');
    console.error(error);
  }
}

function renderExpiringTable(data) {
  const tbody = document.getElementById('report-expiring-table');
  
  if (!data || data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><div class="empty-state-icon">✅</div><p>暂无临期药材</p></td></tr>';
    return;
  }
  
  tbody.innerHTML = data.map(item => {
    const days = getDaysRemaining(item.expiry_date);
    const isExpired = days < 0;
    
    return `
      <tr>
        <td><strong>${item.name}</strong></td>
        <td>${item.batch_no || '-'}</td>
        <td>${item.supplier || '-'}</td>
        <td ${item.stock <= item.threshold ? 'style="color:#f44336;font-weight:500;"' : ''}>${item.stock}g</td>
        <td>¥${item.price}/g</td>
        <td class="${isExpired ? 'status-badge danger' : days <= 7 ? 'status-badge warning' : ''}" 
            style="${isExpired || days <= 7 ? 'padding:2px 8px;border-radius:4px;' : ''}">
          ${item.expiry_date}
        </td>
        <td>
          <span class="status-badge ${isExpired ? 'danger' : days <= 7 ? 'warning' : 'info'}">
            ${isExpired ? '已过期' : '剩余' + days + '天'}
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

function exportCSV(type) {
  API.exportCSV(type);
  showToast('导出已开始，请在新窗口查看', 'success');
}
