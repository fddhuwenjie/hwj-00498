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

  getDecoctions: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/decoctions${query ? '?' + query : ''}`);
  },
  getDecoction: (id) => apiRequest(`/decoctions/${id}`),
  updateDecoction: (id, data) => apiRequest(`/decoctions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateDecoctionStatus: (id, data) => apiRequest(`/decoctions/${id}/status`, { method: 'PUT', body: JSON.stringify(data) }),

  getFollowUps: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/follow-ups${query ? '?' + query : ''}`);
  },
  createFollowUp: (data) => apiRequest('/follow-ups', { method: 'POST', body: JSON.stringify(data) }),

  getStatsSummary: () => apiRequest('/statistics/summary'),
  getHerbConsumption: () => apiRequest('/statistics/herb-consumption'),
  getSymptoms: () => apiRequest('/statistics/symptoms'),
  getExpiringStock: () => apiRequest('/statistics/expiring-stock'),
  getLowStock: () => apiRequest('/statistics/low-stock'),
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
  }, 2500);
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
  if (!expiryDate) return '-';
  const expiry = new Date(expiryDate);
  const now = new Date();
  const diffDays = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
  return diffDays;
}
