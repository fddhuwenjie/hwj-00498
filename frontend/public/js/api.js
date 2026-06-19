const API_BASE = 'http://localhost:8498/api';

async function apiRequest(url, options = {}) {
  try {
    const response = await fetch(`${API_BASE}${url}`, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...options
    });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || `请求失败: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('API请求错误:', error);
    throw error;
  }
}

const API = {
  getHerbs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/herbs${query ? '?' + query : ''}`);
  },
  getHerb: (id) => apiRequest(`/herbs/${id}`),
  createHerb: (data) => apiRequest('/herbs', { method: 'POST', body: JSON.stringify(data) }),
  updateHerb: (id, data) => apiRequest(`/herbs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteHerb: (id) => apiRequest(`/herbs/${id}`, { method: 'DELETE' }),

  getHerbBatches: (herbId) => apiRequest(`/herbs/${herbId}/batches`),
  createHerbBatch: (herbId, data) => apiRequest(`/herbs/${herbId}/batches`, { method: 'POST', body: JSON.stringify(data) }),
  updateHerbBatch: (batchId, data) => apiRequest(`/herbs/batches/${batchId}`, { method: 'PUT', body: JSON.stringify(data) }),
  getHerbTransactions: (herbId) => apiRequest(`/herbs/${herbId}/transactions`),
  getInventoryTransactions: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/inventory/transactions${query ? '?' + query : ''}`);
  },

  getFormulas: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/formulas${query ? '?' + query : ''}`);
  },
  getFormula: (id) => apiRequest(`/formulas/${id}`),
  createFormula: (data) => apiRequest('/formulas', { method: 'POST', body: JSON.stringify(data) }),
  updateFormula: (id, data) => apiRequest(`/formulas/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteFormula: (id) => apiRequest(`/formulas/${id}`, { method: 'DELETE' }),

  getPatients: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/patients${query ? '?' + query : ''}`);
  },
  getPatient: (id) => apiRequest(`/patients/${id}`),
  createPatient: (data) => apiRequest('/patients', { method: 'POST', body: JSON.stringify(data) }),

  getPrescriptions: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/prescriptions${query ? '?' + query : ''}`);
  },
  getPrescription: (id) => apiRequest(`/prescriptions/${id}`),
  createPrescription: (data) => apiRequest('/prescriptions', { method: 'POST', body: JSON.stringify(data) }),
  updatePrescription: (id, data) => apiRequest(`/prescriptions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  getPrescriptionDispensing: (id) => apiRequest(`/prescriptions/${id}/dispensing`),
  cancelPrescription: (id, data) => apiRequest(`/prescriptions/${id}/cancel`, { method: 'POST', body: JSON.stringify(data) }),

  getDecoctions: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/decoctions${query ? '?' + query : ''}`);
  },
  getDecoction: (id) => apiRequest(`/decoctions/${id}`),
  updateDecoction: (id, data) => apiRequest(`/decoctions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateDecoctionStatus: (id, data) => apiRequest(`/decoctions/${id}/status`, { method: 'PUT', body: JSON.stringify(data) }),
  getDecoctionDispensing: (id) => apiRequest(`/decoctions/${id}/dispensing`),

  getFollowUps: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/follow-ups${query ? '?' + query : ''}`);
  },
  createFollowUp: (data) => apiRequest('/follow-ups', { method: 'POST', body: JSON.stringify(data) }),

  getStatsSummary: () => apiRequest('/statistics/summary'),
  getHerbConsumption: () => apiRequest('/statistics/herb-consumption'),
  getMonthRealConsumption: () => apiRequest('/statistics/herb-consumption'),
  getSymptoms: () => apiRequest('/statistics/symptoms'),
  getExpiringStock: () => apiRequest('/statistics/expiring-stock'),
  getLowStock: () => apiRequest('/statistics/low-stock'),
  getBatchStockValue: async () => {
    const result = await apiRequest('/statistics/batch-stock-value');
    return (result && result.batches) ? result.batches : (Array.isArray(result) ? result : []);
  },
  getExpiringBatches: (days) => {
    const query = days ? `?days=${days}` : '';
    return apiRequest(`/statistics/expiring-batches${query}`);
  },
  getLowStockHerbs: () => apiRequest('/statistics/low-stock-herbs'),
  getDispensingAbnormal: () => apiRequest('/statistics/dispensing-abnormal'),
  exportCSV: (type) => {
    window.open(`${API_BASE}/statistics/export?type=${type}`, '_blank');
  }
};

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => {
    toast.className = 'toast';
  }, 3500);
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', { 
    year: 'numeric', 
    month: '2-digit', 
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getStatusText(status) {
  const statusMap = {
    'pending': '待处理',
    'completed': '已完成',
    'cancelled': '已取消',
    'pending_material': '待配药',
    'pending_decoction': '待煎煮',
    'boiling': '煎煮中',
    'picked': '已领取'
  };
  return statusMap[status] || status;
}

function getStatusClass(status) {
  const classMap = {
    'pending': 'pending',
    'completed': 'completed',
    'cancelled': 'cancelled',
    'pending_material': 'warning',
    'pending_decoction': 'info',
    'boiling': 'boiling',
    'picked': 'picked'
  };
  return classMap[status] || '';
}

function isExpiringSoon(expiryDate) {
  if (!expiryDate) return false;
  const expiry = new Date(expiryDate);
  const now = new Date();
  const diffDays = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
  return diffDays <= 30;
}

function getDaysRemaining(expiryDate) {
  if (!expiryDate) return null;
  const expiry = new Date(expiryDate);
  const now = new Date();
  return Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
}

function getBatchStatusText(status) {
  const map = { 'active': '有效', 'inactive': '停用', 'exhausted': '已用完' };
  return map[status] || status;
}

function getBatchStatusClass(status) {
  if (status === 'active') return 'completed';
  if (status === 'exhausted') return 'pending';
  return 'warning';
}

function getTransactionTypeText(type) {
  const map = {
    'initial_migration': '初始迁移',
    'inbound': '入库',
    'dispense': '配药扣减',
    'rollback': '退回回滚'
  };
  return map[type] || type;
}

function getTransactionTypeClass(type) {
  if (type === 'inbound' || type === 'initial_migration') return 'completed';
  if (type === 'dispense') return 'danger';
  if (type === 'rollback') return 'info';
  return '';
}
