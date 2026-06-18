let patientSearchTimeout = null;

async function loadPatients() {
  try {
    const keyword = document.getElementById('patient-search')?.value || '';
    
    const params = {};
    if (keyword) params.keyword = keyword;
    
    const patients = await API.getPatients(params);
    renderPatientsGrid(patients);
  } catch (error) {
    showToast('加载患者失败', 'error');
    console.error(error);
  }
}

function renderPatientsGrid(patients) {
  const grid = document.getElementById('patients-grid');
  
  if (patients.length === 0) {
    grid.innerHTML = '<div class="empty-state" style="grid-column: 1/-1;"><div class="empty-state-icon">👤</div><p>暂无患者数据</p></div>';
    return;
  }
  
  grid.innerHTML = patients.map(p => `
    <div class="patient-card" onclick="viewPatientDetail(${p.id})">
      <div class="patient-card-header">
        <div class="patient-avatar">${p.gender === '女' ? '👩' : '👨'}</div>
        <div>
          <div class="patient-name">${p.name}</div>
          <div class="patient-meta">${p.age || '-'}岁 · ${p.gender || '-'}</div>
        </div>
      </div>
      <div class="patient-info-row">
        <span class="label">📞</span>
        <span>${p.phone || '-'}</span>
      </div>
      <div class="patient-info-row">
        <span class="label">📍</span>
        <span>${p.address || '-'}</span>
      </div>
      <div class="patient-info-row" style="margin-bottom:0;">
        <span class="label">📋</span>
        <span style="font-size:12px; color:#888;">${p.medical_history || '无特殊病史'}</span>
      </div>
      <div class="patient-card-footer">
        <span>共 ${p.prescription_count || 0} 张处方</span>
        <span>${formatDate(p.created_at)}</span>
      </div>
    </div>
  `).join('');
}

async function viewPatientDetail(id) {
  try {
    const patient = await API.getPatient(id);
    const followUps = await API.getFollowUps({ patient_id: id });
    
    const content = `
      <div class="modal-header">
        <h3>患者详情 - ${patient.name}</h3>
        <span class="modal-close" onclick="closeModal()">&times;</span>
      </div>
      <div class="modal-body">
        <div class="prescription-detail-section">
          <h4>基本信息</h4>
          <div class="form-row-3">
            <div class="prescription-detail-row"><span class="label">姓名:</span><span class="value">${patient.name}</span></div>
            <div class="prescription-detail-row"><span class="label">年龄:</span><span class="value">${patient.age || '-'}岁</span></div>
            <div class="prescription-detail-row"><span class="label">性别:</span><span class="value">${patient.gender || '-'}</span></div>
          </div>
          <div class="prescription-detail-row"><span class="label">电话:</span><span class="value">${patient.phone || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">地址:</span><span class="value">${patient.address || '-'}</span></div>
          <div class="prescription-detail-row"><span class="label">既往史:</span><span class="value">${patient.medical_history || '无'}</span></div>
        </div>
        
        <div class="prescription-detail-section">
          <h4>疗效曲线</h4>
          <div id="efficacy-chart" class="follow-up-chart"></div>
        </div>
        
        <div class="prescription-detail-section">
          <h4>历史处方 (${patient.prescriptions?.length || 0})</h4>
          <div class="table-container" style="margin-top:8px;">
            <table class="data-table">
              <thead>
                <tr><th>处方号</th><th>诊断</th><th>方剂</th><th>状态</th><th>费用</th><th>日期</th><th>操作</th></tr>
              </thead>
              <tbody>
                ${patient.prescriptions && patient.prescriptions.length > 0 ? patient.prescriptions.map(p => `
                  <tr>
                    <td>#${p.id}</td>
                    <td>${p.diagnosis || '-'}</td>
                    <td>${p.formula_name || '-'}</td>
                    <td><span class="status-badge ${getStatusClass(p.decoction_status)}">${getStatusText(p.decoction_status)}</span></td>
                    <td>¥${p.total_cost}</td>
                    <td>${formatDate(p.created_at)}</td>
                    <td>
                      <button class="btn btn-sm" onclick="event.stopPropagation(); viewPrescription(${p.id})">查看</button>
                      <button class="btn btn-sm" onclick="event.stopPropagation(); addFollowUp(${p.id}, ${patient.id})">复诊</button>
                    </td>
                  </tr>
                `).join('') : '<tr><td colspan="7" style="text-align:center;color:#999;padding:20px;">暂无处方记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
        
        <div class="prescription-detail-section">
          <h4>复诊记录 (${followUps.length})</h4>
          <div class="table-container" style="margin-top:8px;">
            <table class="data-table">
              <thead>
                <tr><th>日期</th><th>处方号</th><th>症状变化</th><th>评分</th><th>不良反应</th></tr>
              </thead>
              <tbody>
                ${followUps.length > 0 ? followUps.map(f => `
                  <tr>
                    <td>${formatDate(f.follow_up_date)}</td>
                    <td>#${f.prescription_id}</td>
                    <td>${f.symptom_change || '-'}</td>
                    <td><span class="status-badge ${f.score >= 7 ? 'completed' : f.score >= 4 ? 'warning' : 'danger'}">${f.score}/10</span></td>
                    <td>${f.has_adverse_reaction ? '<span class="status-badge danger">有</span>' : '无'}</td>
                  </tr>
                `).join('') : '<tr><td colspan="5" style="text-align:center;color:#999;padding:20px;">暂无复诊记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" onclick="closeModal()">关闭</button>
        <button class="btn btn-primary" onclick="closeModal(); openPrescriptionModal(null); setTimeout(() => { document.querySelector('[name=patient_id]').value='${patient.id}'; }, 200);">新开处方</button>
      </div>
    `;
    
    openModal(content);
    
    setTimeout(() => {
      renderEfficacyChart(followUps);
    }, 100);
  } catch (error) {
    showToast('加载患者详情失败', 'error');
    console.error(error);
  }
}

function renderEfficacyChart(followUps) {
  const chart = document.getElementById('efficacy-chart');
  if (!chart || followUps.length === 0) {
    if (chart) {
      chart.innerHTML = '<div style="width:100%; text-align:center; color:#999; padding:40px;">暂无疗效数据</div>';
    }
    return;
  }
  
  const sorted = [...followUps].sort((a, b) => new Date(a.follow_up_date) - new Date(b.follow_up_date));
  const maxScore = 10;
  
  chart.innerHTML = sorted.map((f, i) => {
    const height = (f.score / maxScore) * 100;
    return `
      <div class="chart-bar" style="height: ${height}%;">
        <span class="chart-bar-value">${f.score}</span>
        <span class="chart-bar-label">${formatDate(f.follow_up_date)}</span>
      </div>
    `;
  }).join('');
}

function openPatientModal() {
  const content = `
    <div class="modal-header">
      <h3>新增患者</h3>
      <span class="modal-close" onclick="closeModal()">&times;</span>
    </div>
    <div class="modal-body">
      <form id="patient-form">
        <div class="form-row">
          <div class="form-group">
            <label>姓名 *</label>
            <input type="text" name="name" required>
          </div>
          <div class="form-group">
            <label>性别</label>
            <select name="gender">
              <option value="">请选择</option>
              <option value="男">男</option>
              <option value="女">女</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>年龄</label>
            <input type="number" name="age">
          </div>
          <div class="form-group">
            <label>电话</label>
            <input type="text" name="phone">
          </div>
        </div>
        <div class="form-group">
          <label>地址</label>
          <input type="text" name="address">
        </div>
        <div class="form-group">
          <label>既往病史</label>
          <textarea name="medical_history" rows="2"></textarea>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" onclick="savePatient()">保存</button>
    </div>
  `;
  
  openModal(content);
}

async function savePatient() {
  const form = document.getElementById('patient-form');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  if (!data.name) {
    showToast('请输入患者姓名', 'warning');
    return;
  }
  
  data.age = data.age ? parseInt(data.age) : null;
  
  try {
    await API.createPatient(data);
    showToast('患者添加成功', 'success');
    closeModal();
    loadPatients();
    if (currentPage === 'dashboard') loadDashboard();
  } catch (error) {
    showToast('保存失败', 'error');
  }
}

function addFollowUp(prescriptionId, patientId) {
  const content = `
    <div class="modal-header">
      <h3>复诊记录</h3>
      <span class="modal-close" onclick="closeModal()">&times;</span>
    </div>
    <div class="modal-body">
      <form id="followup-form">
        <input type="hidden" name="prescription_id" value="${prescriptionId}">
        <input type="hidden" name="patient_id" value="${patientId}">
        
        <div class="form-group">
          <label>症状变化</label>
          <textarea name="symptom_change" rows="3" placeholder="请描述患者服药后的症状变化..."></textarea>
        </div>
        
        <div class="form-group">
          <label>疗效评分 (1-10分)</label>
          <div style="display: flex; gap: 8px; align-items: center;">
            <input type="range" name="score" min="1" max="10" value="7" 
                   style="flex:1;" oninput="document.getElementById('score-display').textContent=this.value">
            <span id="score-display" style="font-size:20px; font-weight:600; color:#2c5244; min-width:30px;">7</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size:12px; color:#999; margin-top:4px;">
            <span>差</span>
            <span>一般</span>
            <span>好</span>
          </div>
        </div>
        
        <div class="form-group">
          <label>
            <input type="checkbox" name="has_adverse_reaction" onchange="toggleAdverseReaction(this)">
            有不良反应
          </label>
          <div id="adverse-reaction-detail" style="display:none; margin-top:8px;">
            <textarea name="adverse_reaction_detail" rows="2" placeholder="请描述不良反应..."></textarea>
          </div>
        </div>
        
        <div class="form-group">
          <label>备注</label>
          <textarea name="notes" rows="2"></textarea>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" onclick="saveFollowUp()">保存</button>
    </div>
  `;
  
  openModal(content);
}

function toggleAdverseReaction(checkbox) {
  const detail = document.getElementById('adverse-reaction-detail');
  if (detail) {
    detail.style.display = checkbox.checked ? 'block' : 'none';
  }
}

async function saveFollowUp() {
  const form = document.getElementById('followup-form');
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  
  data.score = parseInt(data.score) || 7;
  data.has_adverse_reaction = data.has_adverse_reaction === 'on' ? 1 : 0;
  
  if (!data.has_adverse_reaction) {
    data.adverse_reaction_detail = null;
  }
  
  try {
    await API.createFollowUp(data);
    showToast('复诊记录保存成功', 'success');
    closeModal();
    if (data.patient_id) {
      viewPatientDetail(data.patient_id);
    }
  } catch (error) {
    showToast('保存失败', 'error');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const searchInput = document.getElementById('patient-search');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(patientSearchTimeout);
      patientSearchTimeout = setTimeout(loadPatients, 300);
    });
  }
});
