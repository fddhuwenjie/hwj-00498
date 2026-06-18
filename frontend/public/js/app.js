let currentPage = 'dashboard';

function navigateTo(page) {
  currentPage = page;
  
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
    if (item.dataset.page === page) {
      item.classList.add('active');
    }
  });
  
  document.querySelectorAll('.page').forEach(p => {
    p.classList.remove('active');
  });
  
  const pageEl = document.getElementById(`page-${page}`);
  if (pageEl) {
    pageEl.classList.add('active');
  }
  
  const titleMap = {
    'dashboard': '统计概览',
    'herbs': '药材库',
    'formulas': '方剂管理',
    'prescriptions': '处方开具',
    'decoctions': '煎煮记录',
    'patients': '复诊跟踪',
    'reports': '统计报表'
  };
  document.getElementById('page-title').textContent = titleMap[page] || '';
  
  loadPageData(page);
}

function loadPageData(page) {
  switch(page) {
    case 'dashboard':
      loadDashboard();
      break;
    case 'herbs':
      loadHerbs();
      break;
    case 'formulas':
      loadFormulas();
      break;
    case 'prescriptions':
      loadPrescriptions();
      break;
    case 'decoctions':
      loadDecoctions();
      break;
    case 'patients':
      loadPatients();
      break;
    case 'reports':
      loadReports();
      break;
  }
}

function openModal(content) {
  const modal = document.getElementById('modal');
  const modalContent = document.getElementById('modal-content');
  modalContent.innerHTML = content;
  modal.classList.add('show');
}

function closeModal() {
  const modal = document.getElementById('modal');
  modal.classList.remove('show');
}

document.getElementById('modal').addEventListener('click', (e) => {
  if (e.target.id === 'modal') {
    closeModal();
  }
});

function exportCSV(type) {
  API.exportCSV(type);
  showToast('导出已开始', 'success');
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      navigateTo(item.dataset.page);
    });
  });
  
  navigateTo('dashboard');
});
