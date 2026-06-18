let herbSearchTimeout = null;

async function loadHerbs() {
  try {
    const keyword = document.getElementById('herb-search').value;
    const lowStock = document.getElementById('herb-filter-low-stock').checked;
    const expiring = document.getElementById('herb-filter-expiring').checked;
    
    const params = {};
    if (keyword) params.keyword = keyword;
    if (lowStock) params.lowStock = 'true';
    if (expiring) params.expiring = 'true';
    
    const herbs = await API.getHerbs(params);
    renderHerbsTable(herbs);
  } catch (error) {
    showToast('加载药材失败', 'error');
    console.error(error);
  }
}

function renderHerbsTable(herbs) {
  const tbody = document.getElementById('herbs-table-body');
  
  if (herbs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" class="empty-state"><div class="empty-state-icon">🌿</div><p>暂无药材数据</p></td></tr>';
    return;
  }
  
  tbody.innerHTML = herbs.map(herb => {
    const isLowStock = herb.is_low_stock;
    const isExpiring = herb.is_expiring;
    const days = getDaysRemaining(herb.earliest_expiry);
    
    let statusBadge = '';
    if (isLowStock && isExpiring) {
      statusBadge = '<span class="status-badge danger">库存不足+临期</span>';
    } else if (isLowStock) {
      statusBadge = '<span class="status-badge warning">库存不足</span>';
    } else if (isExpiring) {
      statusBadge = '<span class="status-badge danger">临期</span>';
    } else {
      statusBadge = '<span class="status-badge completed">正常</span>';
    }
    
    return `
      <tr>
        <td><strong>${herb.name}</strong></td>
        <td>${herb.alias || '-'}</td>
        <td>${herb.nature || '-'}</td>
        <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${herb.effects || ''}">${herb.effects || '-'}</td>
        <td>${herb.min_dose || 0} - ${herb.max_dose || 0}g</td>
        <td class="${isLowStock ? 'status-badge danger' : ''}" style="${isLowStock ? 'padding: 2px 8px; border-radius: 4px;' : ''}">${herb.stock}g</td>
        <td>¥${herb.price}</td>
        <td ${isExpiring ? 'style="color:#f44336;font-weight:500;"' : ''}>
          ${herb.earliest_expiry || '-'}
          ${isExpiring ? `<br><small>(${days !== null ? (days > 0 ? '剩余' + days + '天' : '已过期') : ''})</small>` : ''}
        </td>
        <td>${statusBadge}</td>
        <td>
          <div class="action-buttons">
            <button class="btn btn-sm" onclick="viewHerb(${herb.id})">查看</button>
            <button class="btn btn-sm btn-primary" onclick="editHerb(${herb.id})">编辑</button>
            <button class="btn btn-sm btn-danger" onclick="deleteHerb(${herb.id})">删除</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function openHerbModal(herb = null) {
  const isEdit = !!herb;
  const title = isEdit ? '编辑药材' : '新增药材';
  
  const content = `
    <div class="modal-header">
      <h3>${title}</h3>
      <span class="modal-close" onclick="closeModal()">&times;</span>
    </div>
    <div class="modal-body">
      <form id="herb-form">
        <div class="form-row">
          <div class="form-group">
            <label>药材名称 *</label>
            <input type="text" name="name" value="${herb?.name || ''}" required>
          </div>
          <div class="form-group">
            <label>别名</label>
            <input type="text" name="alias" value="${herb?.alias || ''}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>性味</label>
            <input type="text" name="nature" value="${herb?.nature || ''}" placeholder="如：甘、苦，微寒">
          </div>
          <div class="form-group">
            <label>归经</label>
            <input type="text" name="meridians" value="${herb?.meridians || ''}" placeholder="如：心、肝、肾经">
          </div>
        </div>
        <div class="form-group">
          <label>功效</label>
          <textarea name="effects" rows="2">${herb?.effects || ''}</textarea>
        </div>
        <div class="form-group">
          <label>禁忌</label>
          <textarea name="contraindications" rows="2">${herb?.contraindications || ''}</textarea>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label>最小剂量(g)</label>
            <input type="number" name="min_dose" value="${herb?.min_dose || ''}" step="0.1">
          </div>
          <div class="form-group">
            <label>最大剂量(g)</label>
            <input type="number" name="max_dose" value="${herb?.max_dose || ''}" step="0.1">
          </div>
          <div class="form-group">
            <label>库存阈值(g)</label>
            <input type="number" name="threshold" value="${herb?.threshold || 100}">
          </div>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label>当前库存(g)</label>
            <input type="number" name="stock" value="${herb?.stock || 0}">
          </div>
          <div class="form-group">
            <label>单价(元/g)</label>
            <input type="number" name="price" value="${herb?.price || 0}" step="0.01">
          </div>
          <div class="form-group">
            <label>有效期</label>
            <input type="date" name="expiry_date" value="${herb?.expiry_date || ''}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>供应商</label>
            <input type="text" name="supplier" value="${herb?.supplier || ''}">
          </div>
          <div class="form-group">
            <label>批号</label>
            <input type="text" name="batch_no" value="${herb?.batch_no || ''}">
          </div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" onclick="saveHerb(${herb?.id || 'null'})">保存</button>
    </div>
  `;
  
  openModal(content);
}

async function viewHerb(id) {
  try {
    const [herb, transactions] = await Promise.all([
      API.getHerb(id),
      API.getHerbTransactions(id)
    ]);
    
    const batches = herb.batches || [];
    const isLowStock = herb.is_low_stock;
    const isExpiring = herb.is_expiring;

    const expiringBatches = batches.filter(b => {
      if (!b.expiry_date || b.status !== 'active' || b.remaining_grams <= 0) return false;
      const days = getDaysRemaining(b.expiry_date);
      return days !== null && days <= 30;
    });
    
    const content = `
      <div class="modal-header">
        <h3>药材详情 - ${herb.name}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body" style="max-height:75vh;overflow-y:auto;">
        <div class="prescription-detail-section">
          <h4>基本信息</h4>
          <div class="form-row">
            <div class="prescription-detail-row"><span class="label">名称:</span><span class="value">${herb.name}</span></div>
            <div class="prescription-detail-row"><span class="label">别名:</span><span class="value">${herb.alias || '-'}</span></div>
          </div>
          <div class="form-row">
            <div class="prescription-detail-row"><span class="label">性味:</span><span class="value">${herb.nature || '-'}</span></div>
            <div class="prescription-detail-row"><span class="label">归经:</span><span class="value">${herb.meridians || '-'}</span></div>
          </div>
          <div class="prescription-detail-row"><span class="label">功效:</span><span class="value" style="flex:1;">${herb.effects || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">禁忌:</span><span class="value" style="flex:1;">${herb.contraindications || '-'}</span></div>
        </div>

        <div class="prescription-detail-section">
          <h4>库存汇总</h4>
          <div class="form-row-3">
            <div class="prescription-detail-row"><span class="label">总库存:</span><span class="value"><strong style="${isLowStock ? 'color:#f44336' : ''}">${herb.stock}g</strong></span></div>
            <div class="prescription-detail-row"><span class="label">阈值:</span><span class="value">${herb.threshold}g</span></div>
            <div class="prescription-detail-row"><span class="label">单价:</span><span class="value">¥${herb.price}/g</span></div>
          </div>
          <div class="prescription-detail-row"><span class="label">最早效期:</span><span class="value" style="${isExpiring ? 'color:#f44336;font-weight:500' : ''}">${herb.earliest_expiry || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">状态:</span><span class="value">
            ${isLowStock ? '<span class="status-badge warning">库存不足</span>' : ''}
            ${isExpiring ? '<span class="status-badge danger">临期预警</span>' : ''}
            ${!isLowStock && !isExpiring ? '<span class="status-badge completed">正常</span>' : ''}
          </span></div>
        </div>

        ${expiringBatches.length > 0 ? `
        <div class="prescription-detail-section" style="background:#fff8e1;border-radius:8px;padding:16px;border-left:4px solid #ff9800;">
          <h4 style="color:#e65100;">⚠️ 近效期预警批次</h4>
          <table class="data-table" style="margin-top:8px;">
            <thead>
              <tr><th>批号</th><th>剩余克数</th><th>有效期</th><th>剩余天数</th></tr>
            </thead>
            <tbody>
              ${expiringBatches.map(b => {
                const days = getDaysRemaining(b.expiry_date);
                return `<tr>
                  <td>${b.batch_no}</td>
                  <td>${b.remaining_grams}g</td>
                  <td>${b.expiry_date}</td>
                  <td><span class="status-badge ${days <= 7 ? 'danger' : 'warning'}">${days !== null ? (days > 0 ? days + '天' : '已过期') : '-'}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        ` : ''}

        <div class="prescription-detail-section">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h4 style="margin-bottom:0;">批次列表 (${batches.length})</h4>
            <button class="btn btn-sm btn-primary" onclick="closeModal(); setTimeout(() => openBatchModal(${herb.id}), 100);">+ 新增批次入库</button>
          </div>
          <div class="table-container" style="margin-top:8px;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>批号</th>
                  <th>供应商</th>
                  <th>入库日期</th>
                  <th>有效期</th>
                  <th>入库克数</th>
                  <th>剩余克数</th>
                  <th>单价</th>
                  <th>库位</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                ${batches.length === 0 ? '<tr><td colspan="9" style="text-align:center;color:#999;padding:20px;">暂无批次</td></tr>' :
                batches.map(b => {
                  const bDays = getDaysRemaining(b.expiry_date);
                  const bExpiring = bDays !== null && bDays <= 30 && b.status === 'active' && b.remaining_grams > 0;
                  const bLow = b.remaining_grams <= 0;
                  return `<tr>
                    <td><strong>${b.batch_no}</strong></td>
                    <td>${b.supplier || '-'}</td>
                    <td>${formatDate(b.inbound_date)}</td>
                    <td ${bExpiring ? 'style="color:#f44336;font-weight:500;"' : ''}>
                      ${b.expiry_date || '-'}
                      ${bExpiring && bDays !== null ? `<br><small>(${bDays > 0 ? bDays + '天' : '已过期'})</small>` : ''}
                    </td>
                    <td>${b.inbound_grams}g</td>
                    <td style="${bLow ? 'color:#999;' : ''}">${b.remaining_grams}g</td>
                    <td>¥${b.unit_price}</td>
                    <td>${b.location || '-'}</td>
                    <td><span class="status-badge ${getBatchStatusClass(b.status)}">${getBatchStatusText(b.status)}</span></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="prescription-detail-section">
          <h4>库存流水 (最近 ${transactions.length} 条)</h4>
          <div class="table-container" style="margin-top:8px;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>类型</th>
                  <th>批号</th>
                  <th>变动克数</th>
                  <th>剩余克数</th>
                  <th>操作人</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                ${transactions.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:#999;padding:20px;">暂无流水</td></tr>' :
                transactions.map(t => `<tr>
                  <td>${formatDateTime(t.operated_at)}</td>
                  <td><span class="status-badge ${getTransactionTypeClass(t.transaction_type)}">${getTransactionTypeText(t.transaction_type)}</span></td>
                  <td>${t.batch_no || '-'}</td>
                  <td style="${t.change_grams < 0 ? 'color:#f44336;' : 'color:#2e7d32;font-weight:500;'}">${t.change_grams > 0 ? '+' : ''}${t.change_grams}g</td>
                  <td>${t.remaining_grams}g</td>
                  <td>${t.operator || '-'}</td>
                  <td style="font-size:12px;color:#666;">${t.notes || '-'}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">关闭</button>
        <button class="btn" onclick="closeModal(); setTimeout(() => openBatchModal(${herb.id}), 100);">批次入库</button>
        <button class="btn btn-primary" onclick="closeModal(); setTimeout(() => editHerb(${herb.id}), 100);">编辑</button>
      </div>
    `;
    
    openModal(content);
  } catch (error) {
    showToast('加载药材详情失败', 'error');
    console.error(error);
  }
}

function openBatchModal(herbId) {
  const content = `
    <div class="modal-header">
      <h3>新增批次入库</h3>
      <span class="modal-close" onclick="closeModal()">&times;</span>
    </div>
    <div class="modal-body">
      <form id="batch-form">
        <input type="hidden" name="herb_id" value="${herbId}">
        <div class="form-row">
          <div class="form-group">
            <label>批号 *</label>
            <input type="text" name="batch_no" required placeholder="如：BATCH202606001">
          </div>
          <div class="form-group">
            <label>入库日期</label>
            <input type="date" name="inbound_date" value="${new Date().toISOString().split('T')[0]}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>入库克数(g) *</label>
            <input type="number" name="inbound_grams" required min="0.1" step="0.1" placeholder="请输入入库克数">
          </div>
          <div class="form-group">
            <label>单价(元/g)</label>
            <input type="number" name="unit_price" step="0.01" min="0" value="0">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>有效期</label>
            <input type="date" name="expiry_date">
          </div>
          <div class="form-group">
            <label>库位</label>
            <input type="text" name="location" placeholder="如：A区-01-03" value="默认库位">
          </div>
        </div>
        <div class="form-group">
          <label>供应商</label>
          <input type="text" name="supplier" placeholder="供应商名称">
        </div>
        <div class="form-group">
          <label>操作人</label>
          <input type="text" name="operator" placeholder="请输入操作人姓名">
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" onclick="saveBatch(${herbId})">确认入库</button>
    </div>
  `;
  openModal(content);
}

async function saveBatch(herbId) {
  const form = document.getElementById('batch-form');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  data.inbound_grams = parseFloat(data.inbound_grams);
  data.unit_price = parseFloat(data.unit_price) || 0;
  
  if (!data.batch_no || !data.batch_no.trim()) {
    showToast('请输入批号', 'warning');
    return;
  }
  if (!data.inbound_grams || data.inbound_grams <= 0) {
    showToast('入库克数必须大于0', 'warning');
    return;
  }

  try {
    await API.createHerbBatch(herbId, data);
    showToast('批次入库成功', 'success');
    closeModal();
    loadHerbs();
    if (currentPage === 'dashboard') loadDashboard();
  } catch (error) {
    showToast(error.message || '入库失败', 'error');
  }
}

async function editHerb(id) {
  try {
    const herb = await API.getHerb(id);
    openHerbModal(herb);
  } catch (error) {
    showToast('加载药材失败', 'error');
  }
}

async function saveHerb(id) {
  const form = document.getElementById('herb-form');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  data.stock = parseFloat(data.stock) || 0;
  data.price = parseFloat(data.price) || 0;
  data.min_dose = parseFloat(data.min_dose) || 0;
  data.max_dose = parseFloat(data.max_dose) || 0;
  data.threshold = parseFloat(data.threshold) || 100;
  
  try {
    if (id) {
      await API.updateHerb(id, data);
      showToast('药材更新成功', 'success');
    } else {
      await API.createHerb(data);
      showToast('药材添加成功', 'success');
    }
    closeModal();
    loadHerbs();
    if (currentPage === 'dashboard') loadDashboard();
  } catch (error) {
    showToast(error.message || '保存失败', 'error');
  }
}

async function deleteHerb(id) {
  if (!confirm('确定要删除这味药材吗？')) return;
  
  try {
    await API.deleteHerb(id);
    showToast('删除成功', 'success');
    loadHerbs();
    if (currentPage === 'dashboard') loadDashboard();
  } catch (error) {
    showToast('删除失败', 'error');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const searchInput = document.getElementById('herb-search');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(herbSearchTimeout);
      herbSearchTimeout = setTimeout(loadHerbs, 300);
    });
  }
  
  const lowStockFilter = document.getElementById('herb-filter-low-stock');
  if (lowStockFilter) {
    lowStockFilter.addEventListener('change', loadHerbs);
  }
  
  const expiringFilter = document.getElementById('herb-filter-expiring');
  if (expiringFilter) {
    expiringFilter.addEventListener('change', loadHerbs);
  }
});
