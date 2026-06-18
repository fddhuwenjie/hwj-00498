async function loadDashboard() {
  try {
    const [summary, consumption, symptoms, expiring, lowStock] = await Promise.all([
      API.getStatsSummary(),
      API.getHerbConsumption(),
      API.getSymptoms(),
      API.getExpiringStock(),
      API.getLowStock()
    ]);
    
    document.getElementById('stat-month-prescriptions').textContent = summary.monthPrescriptions;
    document.getElementById('stat-completion-rate').textContent = summary.completionRate + '%';
    document.getElementById('stat-total-patients').textContent = summary.totalPatients;
    document.getElementById('stat-month-revenue').textContent = '¥' + Number(summary.monthRevenue).toFixed(2);
    document.getElementById('stat-low-stock').textContent = summary.lowStockCount;
    document.getElementById('stat-expiring').textContent = summary.expiringCount;
    
    renderConsumptionList('herb-consumption-list', consumption);
    renderSymptomList('symptom-distribution', symptoms);
    renderExpiringStock('expiring-stock-list', expiring);
    renderLowStock('low-stock-list', lowStock);
    
  } catch (error) {
    showToast('加载数据失败', 'error');
    console.error(error);
  }
}

function renderConsumptionList(containerId, data) {
  const container = document.getElementById(containerId);
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📊</div><p>暂无数据</p></div>';
    return;
  }
  
  const maxDose = Math.max(...data.map(d => d.total_dose));
  
  container.innerHTML = data.map((item, index) => `
    <div class="ranking-item">
      <div class="ranking-num">${index + 1}</div>
      <div class="ranking-info">
        <div class="ranking-name">${item.name}</div>
        <div class="ranking-bar-container">
          <div class="ranking-bar" style="width: ${(item.total_dose / maxDose * 100)}%"></div>
        </div>
      </div>
      <div class="ranking-value">${item.total_dose.toFixed(0)}g</div>
    </div>
  `).join('');
}

function renderSymptomList(containerId, data) {
  const container = document.getElementById(containerId);
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🏥</div><p>暂无数据</p></div>';
    return;
  }
  
  container.innerHTML = data.map(item => `
    <div class="symptom-item">
      <span class="symptom-name">${item.diagnosis}</span>
      <span class="symptom-count">${item.count} 例</span>
    </div>
  `).join('');
}

function renderExpiringStock(containerId, data) {
  const container = document.getElementById(containerId);
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">✅</div><p>暂无临期药材</p></div>';
    return;
  }
  
  container.innerHTML = data.slice(0, 5).map(item => {
    const days = getDaysRemaining(item.expiry_date);
    return `
      <div class="stock-alert-item ${days <= 7 ? 'danger' : ''}">
        <div>
          <div class="stock-alert-name">${item.name}</div>
          <div class="stock-alert-info">库存: ${item.stock}g · 批号: ${item.batch_no || '-'}</div>
        </div>
        <div class="stock-alert-info">
          ${item.expiry_date}
          <br>
          <strong>${days > 0 ? '剩余' + days + '天' : '已过期'}</strong>
        </div>
      </div>
    `;
  }).join('');
}

function renderLowStock(containerId, data) {
  const container = document.getElementById(containerId);
  if (!data || data.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">✅</div><p>库存充足</p></div>';
    return;
  }
  
  container.innerHTML = data.slice(0, 5).map(item => `
    <div class="stock-alert-item">
      <div>
        <div class="stock-alert-name">${item.name}</div>
        <div class="stock-alert-info">单价: ¥${item.price}/g · 阈值: ${item.threshold}g</div>
      </div>
      <div class="stock-alert-info">
        当前: <strong>${item.stock}g</strong>
      </div>
    </div>
  `).join('');
}
