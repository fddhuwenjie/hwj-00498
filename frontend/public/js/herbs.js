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
    const isLowStock = herb.stock <= herb.threshold;
    const isExpiring = isExpiringSoon(herb.expiry_date);
    const days = getDaysRemaining(herb.expiry_date);
    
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
          ${herb.expiry_date || '-'}
          ${isExpiring ? `<br><small>(${days > 0 ? '剩余' + days + '天' : '已过期'})</small>` : ''}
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
    const herb = await API.getHerb(id);
    
    const content = `
      <div class="modal-header">
        <h3>药材详情 - ${herb.name}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body">
        <div class="prescription-detail-section">
          <h4>基本信息</h4>
          <div class="prescription-detail-row"><span class="label">名称:</span><span class="value">${herb.name}</span></div>
          <div class="prescription-detail-row"><span class="label">别名:</span><span class="value">${herb.alias || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">性味:</span><span class="value">${herb.nature || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">归经:</span><span class="value">${herb.meridians || '-'}</span></div>
        </div>
        <div class="prescription-detail-section">
          <h4>功效与禁忌</h4>
          <div class="prescription-detail-row"><span class="label">功效:</span><span class="value">${herb.effects || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">禁忌:</span><span class="value">${herb.contraindications || '-'}</span></div>
        </div>
        <div class="prescription-detail-section">
          <h4>用量与库存</h4>
          <div class="prescription-detail-row"><span class="label">常用剂量:</span><span class="value">${herb.min_dose || 0} - ${herb.max_dose || 0}g</span></div>
          <div class="prescription-detail-row"><span class="label">当前库存:</span><span class="value">${herb.stock}g</span></div>
          <div class="prescription-detail-row"><span class="label">库存阈值:</span><span class="value">${herb.threshold}g</span></div>
          <div class="prescription-detail-row"><span class="label">单价:</span><span class="value">¥${herb.price}/g</span></div>
        </div>
        <div class="prescription-detail-section">
          <h4>采购信息</h4>
          <div class="prescription-detail-row"><span class="label">供应商:</span><span class="value">${herb.supplier || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">批号:</span><span class="value">${herb.batch_no || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">有效期:</span><span class="value">${herb.expiry_date || '-'}</span></div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">关闭</button>
        <button class="btn btn-primary" onclick="closeModal(); editHerb(${herb.id})">编辑</button>
      </div>
    `;
    
    openModal(content);
  } catch (error) {
    showToast('加载药材详情失败', 'error');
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
