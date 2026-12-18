// === KUNCI SUPABASE KAMU ===
const SUPABASE_URL = 'https://vxyzqbafhvvvkifrowgq.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_4mv9LhfeVQCvUYnUtFNh7Q_WnfAg-Ps';

let supabaseClient = null;
try {
  supabaseClient = window.supabase.createClient(SUPABASE_URL.trim(), SUPABASE_ANON_KEY.trim());
} catch (err) {
  const msgEl = document.getElementById('auth-msg');
  if (msgEl) {
    msgEl.className = 'text-xs text-center text-red-400 min-h-[1rem]';
    msgEl.textContent = 'Ralat konfigurasi Supabase: ' + err.message;
  }
}

// State
let allStaff = [];
let dayLeaves = [];
let dayLogs = [];
let currentShift = 'A';

let selectedLeaveFile = null;
let selectedLogFile = null;
let selectedEditLeaveFile = null;
let selectedEditLogFile = null;
let shouldRemoveLeaveAttachment = false;
let shouldRemoveLogAttachment = false;

const DEFAULT_DEPARTMENTS = [
  'LEADER',
  'SUPERVISOR',
  'TRAFFIC CONTROL',
  'SPS - FRONT LINE',
  'SPS - Receiving',
  'SPS E22H',
  'SPS TRIM / SPS DOOR',
  'SPS - N2',
  'SPS - N5',
  'SPS',
  'LINE PETROL',
  'TENT TF2',
  'TENT TF1',
  'DIRECT SUPPLY',
  'RACK REPAIR',
  'ORDERING ADMIN',
  'ADMIN',
  'FORKLIFT',
  'RECEIVING',
  'PROCESS CONTROL'
];

const DEFAULT_POSITIONS = [
  'OPERATOR',
  'PRODUCTION LEADER',
  'TEAM LEADER',
  'SUPERVISOR',
  'ADMIN',
  'FORKLIFT DRIVER'
];

const LEAVE_LABELS = {
  MC: { label: 'Sick Leave (MC)', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  EL: { label: 'Emergency Leave (EL)', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  AL: { label: 'Annual Leave (AL)', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  UL: { label: 'Unpaid Leave (UL)', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' }
};

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ===== SUSUNAN KHAS: SUPERVISOR & TEAM LEADER DI ATAS, STAF LAIN IKUT A-Z =====
function getStaffRoleRank(s) {
  const pos = (s.position || '').toUpperCase();
  const dept = (s.department || '').toUpperCase();
  if (pos.includes('SUPERVISOR') || dept === 'SUPERVISOR') return 1;
  if (pos.includes('LEADER') || dept === 'LEADER') return 2;
  return 3;
}

function sortStaffCustom(list) {
  return [...list].sort((a, b) => {
    const rankA = getStaffRoleRank(a);
    const rankB = getStaffRoleRank(b);
    if (rankA !== rankB) return rankA - rankB;
    if (rankA < 3) return (a.staff_no || 0) - (b.staff_no || 0);
    return (a.name || '').localeCompare(b.name || '', 'ms', { sensitivity: 'base' });
  });
}

// ===== AUTH =====
async function checkSession() {
  if (!supabaseClient) return;
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    document.getElementById('auth-section').classList.add('hidden');
    document.getElementById('app-section').classList.remove('hidden');
    document.getElementById('settings-email').textContent = session.user.email;
    await refreshAllData();
  } else {
    document.getElementById('auth-section').classList.remove('hidden');
    document.getElementById('app-section').classList.add('hidden');
  }
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const authMsg = document.getElementById('auth-msg');
  if (!supabaseClient) {
    authMsg.className = 'text-xs text-center text-red-400 min-h-[1rem]';
    authMsg.textContent = 'Ralat: Sambungan Supabase gagal dimulakan.';
    return;
  }

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  authMsg.className = 'text-xs text-center text-slate-300 min-h-[1rem]';
  authMsg.textContent = 'Sedang log masuk...';

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    authMsg.className = 'text-xs text-center text-red-400 min-h-[1rem]';
    authMsg.textContent = 'Ralat: ' + error.message;
  } else {
    authMsg.textContent = '';
    checkSession();
  }
});

document.getElementById('btn-logout').addEventListener('click', async () => {
  if (!supabaseClient) return;
  await supabaseClient.auth.signOut();
  checkSession();
});

// ===== NAVIGATION =====
const tabTitles = {
  home: 'Dashboard',
  attendance: 'Attendance & Cuti',
  staff: 'Staff Information',
  settings: 'Settings'
};

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    ['home', 'attendance', 'staff', 'settings'].forEach(t => {
      document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== target);
    });
    document.querySelectorAll('.nav-btn').forEach(b => {
      const active = b.dataset.tab === target;
      b.classList.toggle('text-blue-400', active);
      b.classList.toggle('text-slate-400', !active);
    });
    document.getElementById('page-title').textContent = tabTitles[target];
  });
});

// ===== DATA LOADING =====
window.refreshAllData = async function() {
  if (!supabaseClient) return;
  const { data: staffData, error: staffErr } = await supabaseClient
    .from('staff_masterlist')
    .select('*')
    .order('staff_no', { ascending: true });

  if (staffErr) {
    alert('Ralat Masterlist: ' + staffErr.message);
    return;
  }
  allStaff = staffData || [];
  populateStaffDropdowns();
  populateDeptAndPosDropdowns();
  renderStaffList();
  await loadDayRecords();
};

function getFilteredStaff() {
  const base = currentShift === 'ALL' ? allStaff : allStaff.filter(s => s.shift === currentShift);
  return sortStaffCustom(base);
}

function buildStaffOptGroups(staffList, showShiftTag) {
  const leadersAndSv = staffList.filter(s => getStaffRoleRank(s) < 3);
  const othersAZ = staffList.filter(s => getStaffRoleRank(s) === 3);

  const buildOpt = (s) =>
    `<option value="${s.staff_no}">${escHtml(s.name)} — ${escHtml(s.department)}${showShiftTag ? ' (Shift ' + escHtml(s.shift) + ')' : ''}</option>`;

  let html = '';
  if (leadersAndSv.length > 0) {
    html += `<optgroup label="Supervisor &amp; Team Leader">${leadersAndSv.map(buildOpt).join('')}</optgroup>`;
  }
  if (othersAZ.length > 0) {
    html += `<optgroup label="Senarai Staf (A - Z)">${othersAZ.map(buildOpt).join('')}</optgroup>`;
  }
  return html;
}

function populateStaffDropdowns() {
  const sortedFiltered = getFilteredStaff();
  const filteredGroups = buildStaffOptGroups(sortedFiltered, currentShift === 'ALL');
  const allSortedGroups = buildStaffOptGroups(sortStaffCustom(allStaff), true);

  document.getElementById('leave-staff').innerHTML = `<option value="">-- Pilih Nama Staf --</option>` + filteredGroups;
  document.getElementById('log-staff').innerHTML = `<option value="">-- Staf (Pilihan) --</option>` + filteredGroups;

  const editLeaveStaffEl = document.getElementById('edit-leave-staff');
  if (editLeaveStaffEl) editLeaveStaffEl.innerHTML = allSortedGroups;

  const editLogStaffEl = document.getElementById('edit-log-staff');
  if (editLogStaffEl) editLogStaffEl.innerHTML = `<option value="">-- Catatan Umum (Tiada Staf) --</option>` + allSortedGroups;
}

function populateDeptAndPosDropdowns(selectedDept = '', selectedPos = '') {
  const deptSet = new Set(DEFAULT_DEPARTMENTS);
  const posSet = new Set(DEFAULT_POSITIONS);

  allStaff.forEach(s => {
    if (s.department) deptSet.add(s.department.trim());
    if (s.position) posSet.add(s.position.trim());
  });
  if (selectedDept) deptSet.add(selectedDept);
  if (selectedPos) posSet.add(selectedPos);

  const sortedDepts = [...deptSet].sort((a, b) => a.localeCompare(b));
  const sortedPositions = [...posSet].sort((a, b) => a.localeCompare(b));

  const deptSelect = document.getElementById('new-staff-dept');
  deptSelect.innerHTML =
    sortedDepts.map(d => `<option value="${escHtml(d)}">${escHtml(d)}</option>`).join('') +
    `<option value="__NEW__">➕ Tambah Department Baru...</option>`;

  if (selectedDept) deptSelect.value = selectedDept;

  const posSelect = document.getElementById('new-staff-pos');
  posSelect.innerHTML =
    sortedPositions.map(p => `<option value="${escHtml(p)}">${escHtml(p)}</option>`).join('') +
    `<option value="__NEW__">➕ Tambah Position Baru...</option>`;

  if (selectedPos) posSelect.value = selectedPos;
}

async function loadDayRecords() {
  if (!supabaseClient) return;
  const selectedDate = document.getElementById('dash-date').value;

  const [leavesRes, logsRes] = await Promise.all([
    supabaseClient
      .from('leave_records')
      .select('*, staff_masterlist(*)')
      .eq('leave_date', selectedDate)
      .order('created_at', { ascending: false }),
    supabaseClient
      .from('supervisor_logs')
      .select('*, staff_masterlist(*)')
      .eq('log_date', selectedDate)
      .order('created_at', { ascending: false })
  ]);

  if (!leavesRes.error) dayLeaves = leavesRes.data || [];
  if (!logsRes.error) dayLogs = logsRes.data || [];

  renderDashboard();
  renderRecentLeaves();
  renderRecentLogs();
}

function renderAttachmentStatus(url, name, recordId, isLeave = true) {
  if (url) {
    const safeUrl = escHtml(url);
    const safeName = escHtml(name || 'Lampiran');
    return `<button type="button" onclick="openAttachmentModal('${safeUrl}', '${safeName}')" class="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-300 bg-blue-500/15 border border-blue-500/30 px-2.5 py-1 rounded-lg">📎 Lihat Lampiran</button>`;
  }
  if (isLeave) {
    return `<button type="button" onclick="openEditLeaveModal('${escHtml(recordId)}')" class="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-amber-300/90 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded-lg">+ Tambah Dokumen</button>`;
  }
  return '';
}

function renderDashboard() {
  const shiftStaff = getFilteredStaff();
  const shiftStaffNos = new Set(shiftStaff.map(s => s.staff_no));
  const filteredLeaves = dayLeaves.filter(l => shiftStaffNos.has(l.staff_no));

  const counts = { MC: 0, EL: 0, AL: 0, UL: 0 };
  filteredLeaves.forEach(l => {
    if (counts[l.leave_type] !== undefined) counts[l.leave_type]++;
  });

  const totalAbsent = filteredLeaves.length;
  const totalPresent = Math.max(0, shiftStaff.length - totalAbsent);

  document.getElementById('stat-present').textContent = totalPresent;
  document.getElementById('stat-total').textContent = `/ ${shiftStaff.length} staf`;
  document.getElementById('stat-mc').textContent = counts.MC;
  document.getElementById('stat-el').textContent = counts.EL;
  document.getElementById('stat-al').textContent = counts.AL;
  document.getElementById('stat-ul').textContent = counts.UL;

  const listEl = document.getElementById('dash-leave-list');
  if (filteredLeaves.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-slate-400">Semua staf hadir (tiada rekod cuti/MC pada tarikh ini).</p>`;
    return;
  }

  listEl.innerHTML = filteredLeaves.map(l => {
    const meta = LEAVE_LABELS[l.leave_type] || { label: l.leave_type, cls: 'bg-slate-800 text-slate-300 border-slate-700' };
    return `
      <div class="flex items-start justify-between bg-slate-950 border border-slate-800 rounded-xl p-3 gap-2.5">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-md border ${meta.cls}">${escHtml(l.leave_type)}</span>
            <p class="text-sm font-semibold text-white truncate">${escHtml(l.staff_masterlist?.name || '-')}</p>
          </div>
          <p class="text-[11px] text-slate-400 mt-1">${escHtml(l.staff_masterlist?.department || '-')}${l.notes ? ' • ' + escHtml(l.notes) : ''}</p>
          ${renderAttachmentStatus(l.attachment_url, l.attachment_name, l.id, true)}
        </div>
        <div class="shrink-0 flex items-center gap-1.5">
          <button type="button" onclick="openEditLeaveModal('${l.id}')" class="text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg transition">
            Edit
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderRecentLeaves() {
  const el = document.getElementById('recent-leaves-list');
  const shiftStaffNos = new Set(getFilteredStaff().map(s => s.staff_no));
  const filtered = dayLeaves.filter(l => shiftStaffNos.has(l.staff_no));
  if (filtered.length === 0) {
    el.innerHTML = `<p class="text-xs text-slate-400">Tiada rekod cuti pada tarikh ini.</p>`;
    return;
  }
  el.innerHTML = filtered.map(l => {
    const meta = LEAVE_LABELS[l.leave_type] || { label: l.leave_type, cls: 'bg-blue-600/20 text-blue-300 border-blue-500/30' };
    return `
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-2.5">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded border ${meta.cls}">${escHtml(l.leave_type)}</span>
            <span class="text-[11px] text-slate-400">${escHtml(l.leave_date)}</span>
          </div>
          <p class="text-sm font-semibold text-white mt-1 truncate">${escHtml(l.staff_masterlist?.name || '-')}</p>
          <p class="text-[11px] text-slate-400">${escHtml(l.staff_masterlist?.department || '-')}${l.notes ? ' • ' + escHtml(l.notes) : ''}</p>
          ${renderAttachmentStatus(l.attachment_url, l.attachment_name, l.id, true)}
        </div>
        <div class="shrink-0 flex items-center gap-1.5">
          <button type="button" onclick="openEditLeaveModal('${l.id}')" class="text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg transition">
            Edit
          </button>
          <button type="button" onclick="deleteLeave('${l.id}')" class="text-xs font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 rounded-lg transition">
            Padam
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderRecentLogs() {
  const el = document.getElementById('recent-logs-list');
  if (!el) return;
  const shiftStaffNos = new Set(getFilteredStaff().map(s => s.staff_no));
  const filtered = dayLogs.filter(l => !l.staff_no || shiftStaffNos.has(l.staff_no));
  if (filtered.length === 0) {
    el.innerHTML = `<p class="text-xs text-slate-400">Tiada catatan SV pada tarikh ini.</p>`;
    return;
  }
  el.innerHTML = filtered.map(l => `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-2.5">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">${escHtml(l.category)}</span>
          <span class="text-[11px] text-slate-400">${escHtml(l.log_date)}</span>
        </div>
        <p class="text-sm font-semibold text-white mt-1 truncate">${escHtml(l.staff_masterlist?.name || 'Catatan Umum')}</p>
        <p class="text-[11px] text-slate-300 mt-0.5">${escHtml(l.notes || '-')}</p>
        ${renderAttachmentStatus(l.attachment_url, l.attachment_name, l.id, false)}
      </div>
      <div class="shrink-0 flex items-center gap-1.5">
        <button type="button" onclick="openEditLogModal('${l.id}')" class="text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg transition">
          Edit
        </button>
        <button type="button" onclick="deleteSvLog('${l.id}')" class="text-xs font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 rounded-lg transition">
          Padam
        </button>
      </div>
    </div>
  `).join('');
}

function renderStaffList() {
  const q = document.getElementById('staff-search').value.trim().toLowerCase();
  const list = getFilteredStaff().filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.department.toLowerCase().includes(q) ||
    s.position.toLowerCase().includes(q)
  );
  document.getElementById('staff-count-label').textContent = list.length;
  document.getElementById('staff-list-container').innerHTML = list.map(s => {
    const rank = getStaffRoleRank(s);
    const roleBadge = rank === 1
      ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">SV</span>`
      : rank === 2
        ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">LEADER</span>`
        : '';

    return `
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <p class="text-sm font-semibold text-white truncate">${escHtml(s.name)}</p>
            ${roleBadge}
          </div>
          <p class="text-[11px] text-slate-400 mt-0.5 truncate">${escHtml(s.department)} • ${escHtml(s.position)}</p>
        </div>
        <div class="shrink-0 flex items-center gap-1.5">
          <span class="text-[10px] font-semibold px-2 py-1 rounded-lg bg-slate-800 text-blue-300">Shift ${escHtml(s.shift)}</span>
          <button type="button" onclick="openEditStaffModal(${s.staff_no})" class="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200">Edit</button>
        </div>
      </div>
    `;
  }).join('');
}

// ===== UPLOAD GAMBAR / DOKUMEN KE SUPABASE STORAGE =====
function setupFilePickers(prefix, onSelect) {
  ['cam', 'gal', 'doc'].forEach(kind => {
    const input = document.getElementById(`${prefix}-${kind}-input`);
    if (!input) return;
    input.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) onSelect(file);
    });
  });
}

function renderSelectedFilePreview(previewId, file, clearFnName) {
  const box = document.getElementById(previewId);
  if (!box) return;
  if (!file) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const sizeKB = Math.max(1, Math.round(file.size / 1024));
  const isImg = file.type && file.type.startsWith('image/');
  const thumbHtml = isImg
    ? `<img src="${URL.createObjectURL(file)}" class="w-10 h-10 shrink-0 rounded-lg object-cover border border-slate-700" />`
    : `<div class="w-10 h-10 shrink-0 rounded-lg bg-slate-800 flex items-center justify-center text-lg">📄</div>`;

  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex items-center gap-2.5 min-w-0 flex-1">
      ${thumbHtml}
      <div class="min-w-0 flex-1">
        <p class="text-xs font-medium text-white truncate">${escHtml(file.name)}</p>
        <p class="text-[10px] text-slate-400">${sizeKB} KB • Sedia dimuat naik</p>
      </div>
    </div>
    <button type="button" onclick="${clearFnName}()" class="shrink-0 text-xs text-rose-400 px-2 py-1">✕</button>
  `;
}

function resetFileInputs(prefix) {
  ['cam', 'gal', 'doc'].forEach(k => {
    const el = document.getElementById(`${prefix}-${k}-input`);
    if (el) el.value = '';
  });
}

window.clearLeaveFile = function() {
  selectedLeaveFile = null;
  resetFileInputs('leave');
  renderSelectedFilePreview('leave-file-preview', null, 'clearLeaveFile');
};

window.clearLogFile = function() {
  selectedLogFile = null;
  resetFileInputs('log');
  renderSelectedFilePreview('log-file-preview', null, 'clearLogFile');
};

window.clearEditLeaveFile = function() {
  selectedEditLeaveFile = null;
  resetFileInputs('edit-leave');
  renderSelectedFilePreview('edit-leave-file-preview', null, 'clearEditLeaveFile');
};

window.clearEditLogFile = function() {
  selectedEditLogFile = null;
  resetFileInputs('edit-log');
  renderSelectedFilePreview('edit-log-file-preview', null, 'clearEditLogFile');
};

setupFilePickers('leave', (file) => {
  selectedLeaveFile = file;
  renderSelectedFilePreview('leave-file-preview', file, 'clearLeaveFile');
});

setupFilePickers('log', (file) => {
  selectedLogFile = file;
  renderSelectedFilePreview('log-file-preview', file, 'clearLogFile');
});

setupFilePickers('edit-leave', (file) => {
  selectedEditLeaveFile = file;
  renderSelectedFilePreview('edit-leave-file-preview', file, 'clearEditLeaveFile');
});

setupFilePickers('edit-log', (file) => {
  selectedEditLogFile = file;
  renderSelectedFilePreview('edit-log-file-preview', file, 'clearEditLogFile');
});

async function compressImageIfNeeded(file) {
  if (!file.type || !file.type.startsWith('image/') || file.size <= 350 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const maxDim = 1300;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (!blob) return resolve(file);
        const cleanName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
        resolve(new File([blob], cleanName, { type: 'image/jpeg' }));
      }, 'image/jpeg', 0.8);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });
}

async function uploadFileToSupabase(file, folder) {
  const processed = await compressImageIfNeeded(file);
  const safeName = processed.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${folder}/${Date.now()}_${safeName}`;

  const { error: upErr } = await supabaseClient.storage
    .from('sv-documents')
    .upload(filePath, processed, { upsert: false });

  if (upErr) {
    throw new Error('Gagal muat naik dokumen (' + upErr.message + ').');
  }

  const { data } = supabaseClient.storage.from('sv-documents').getPublicUrl(filePath);
  return {
    url: data.publicUrl,
    name: processed.name
  };
}

window.openAttachmentModal = function(url, name) {
  document.getElementById('attachment-modal-title').textContent = name || 'Lampiran Dokumen';
  document.getElementById('attachment-modal-open').href = url;
  const body = document.getElementById('attachment-modal-body');
  const isPdfOrDoc = /\.(pdf|doc|docx)(\?|$)/i.test(url);

  if (isPdfOrDoc) {
    body.innerHTML = `
      <div class="text-center py-8 space-y-2">
        <div class="text-4xl">📄</div>
        <p class="text-xs text-slate-300">${escHtml(name)}</p>
        <p class="text-[11px] text-slate-400">Tekan butang biru di bawah untuk buka dokumen penuh.</p>
      </div>
    `;
  } else {
    body.innerHTML = `<img src="${escHtml(url)}" alt="Lampiran" class="max-h-[60vh] w-auto rounded-xl object-contain" />`;
  }
  document.getElementById('attachment-modal').classList.remove('hidden');
};

window.closeAttachmentModal = function() {
  document.getElementById('attachment-modal').classList.add('hidden');
};

// ===== MODAL EDIT REKOD CUTI / TAMBAH DOKUMEN =====
window.openEditLeaveModal = function(leaveId) {
  const rec = dayLeaves.find(l => l.id === leaveId);
  if (!rec) return;

  // Tutup modal ringkasan jika dibuka dari kad MC/EL/AL/UL di Dashboard
  closeSummaryModal();

  document.getElementById('edit-leave-id').value = rec.id;
  document.getElementById('edit-leave-date').value = rec.leave_date;
  document.getElementById('edit-leave-type').value = rec.leave_type;
  document.getElementById('edit-leave-staff').value = String(rec.staff_no);
  document.getElementById('edit-leave-notes').value = rec.notes || '';

  shouldRemoveLeaveAttachment = false;
  window.clearEditLeaveFile();

  const existingWrap = document.getElementById('edit-leave-existing-wrap');
  if (rec.attachment_url) {
    existingWrap.classList.remove('hidden');
    document.getElementById('edit-leave-existing-name').textContent = rec.attachment_name || 'Lampiran Dokumen';
    document.getElementById('edit-leave-view-existing').onclick = () => {
      openAttachmentModal(rec.attachment_url, rec.attachment_name || 'Lampiran');
    };
  } else {
    existingWrap.classList.add('hidden');
  }

  document.getElementById('edit-leave-modal').classList.remove('hidden');
};

window.closeEditLeaveModal = function() {
  document.getElementById('edit-leave-modal').classList.add('hidden');
};

window.removeExistingLeaveAttachment = function() {
  shouldRemoveLeaveAttachment = true;
  document.getElementById('edit-leave-existing-wrap').classList.add('hidden');
};

window.deleteLeaveFromEditModal = async function() {
  const leaveId = document.getElementById('edit-leave-id').value;
  if (!leaveId) return;
  if (!confirm('Padam rekod cuti staf ini?')) return;

  const { error } = await supabaseClient.from('leave_records').delete().eq('id', leaveId);
  if (error) {
    alert('Gagal padam rekod: ' + error.message);
  } else {
    closeEditLeaveModal();
    await loadDayRecords();
  }
};

document.getElementById('edit-leave-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const leaveId = document.getElementById('edit-leave-id').value;
  const staffNo = parseInt(document.getElementById('edit-leave-staff').value, 10);
  if (!leaveId || !staffNo) return;

  const submitBtn = document.getElementById('edit-leave-submit-btn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Sedang mengemaskini...';

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const updatePayload = {
      user_id: user.id,
      staff_no: staffNo,
      leave_date: document.getElementById('edit-leave-date').value,
      leave_type: document.getElementById('edit-leave-type').value,
      notes: document.getElementById('edit-leave-notes').value.trim()
    };

    if (selectedEditLeaveFile) {
      submitBtn.textContent = 'Memuat naik dokumen...';
      const uploaded = await uploadFileToSupabase(selectedEditLeaveFile, 'leaves');
      updatePayload.attachment_url = uploaded.url;
      updatePayload.attachment_name = uploaded.name;
    } else if (shouldRemoveLeaveAttachment) {
      updatePayload.attachment_url = null;
      updatePayload.attachment_name = null;
    }

    const { error } = await supabaseClient
      .from('leave_records')
      .update(updatePayload)
      .eq('id', leaveId);

    if (error) {
      alert(error.code === '23505' ? 'Staf ini sudah mempunyai rekod cuti lain pada tarikh tersebut!' : 'Gagal kemaskini: ' + error.message);
    } else {
      window.clearEditLeaveFile();
      closeEditLeaveModal();
      await loadDayRecords();
      alert('Rekod cuti berjaya dikemaskini!');
    }
  } catch (err) {
    alert(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Simpan Perubahan';
  }
});

// ===== MODAL EDIT CATATAN SV / TAMBAH BUKTI =====
window.openEditLogModal = function(logId) {
  const rec = dayLogs.find(l => l.id === logId);
  if (!rec) return;

  document.getElementById('edit-log-id').value = rec.id;
  document.getElementById('edit-log-staff').value = rec.staff_no ? String(rec.staff_no) : '';
  document.getElementById('edit-log-category').value = rec.category || 'Lain-lain';
  document.getElementById('edit-log-notes').value = rec.notes || '';

  shouldRemoveLogAttachment = false;
  window.clearEditLogFile();

  const existingWrap = document.getElementById('edit-log-existing-wrap');
  if (rec.attachment_url) {
    existingWrap.classList.remove('hidden');
    document.getElementById('edit-log-existing-name').textContent = rec.attachment_name || 'Lampiran Bukti';
    document.getElementById('edit-log-view-existing').onclick = () => {
      openAttachmentModal(rec.attachment_url, rec.attachment_name || 'Lampiran Bukti');
    };
  } else {
    existingWrap.classList.add('hidden');
  }

  document.getElementById('edit-log-modal').classList.remove('hidden');
};

window.closeEditLogModal = function() {
  document.getElementById('edit-log-modal').classList.add('hidden');
};

window.removeExistingLogAttachment = function() {
  shouldRemoveLogAttachment = true;
  document.getElementById('edit-log-existing-wrap').classList.add('hidden');
};

document.getElementById('edit-log-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const logId = document.getElementById('edit-log-id').value;
  if (!logId) return;

  const submitBtn = document.getElementById('edit-log-submit-btn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Sedang mengemaskini...';

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const staffVal = document.getElementById('edit-log-staff').value;
    const updatePayload = {
      user_id: user.id,
      staff_no: staffVal ? parseInt(staffVal, 10) : null,
      category: document.getElementById('edit-log-category').value,
      notes: document.getElementById('edit-log-notes').value.trim()
    };

    if (selectedEditLogFile) {
      submitBtn.textContent = 'Memuat naik lampiran...';
      const uploaded = await uploadFileToSupabase(selectedEditLogFile, 'logs');
      updatePayload.attachment_url = uploaded.url;
      updatePayload.attachment_name = uploaded.name;
    } else if (shouldRemoveLogAttachment) {
      updatePayload.attachment_url = null;
      updatePayload.attachment_name = null;
    }

    const { error } = await supabaseClient
      .from('supervisor_logs')
      .update(updatePayload)
      .eq('id', logId);

    if (error) {
      alert('Gagal kemaskini catatan: ' + error.message);
    } else {
      window.clearEditLogFile();
      closeEditLogModal();
      await loadDayRecords();
      alert('Catatan SV berjaya dikemaskini!');
    }
  } catch (err) {
    alert(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Simpan Perubahan';
  }
});

// ===== JANA & HANTAR LAPORAN ATTENDANCE KE WHATSAPP =====
const MONTHS_EN = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
];

const DEPT_ORDER_PRIORITY = [
  'LEADER',
  'SUPERVISOR',
  'TRAFFIC CONTROL',
  'PROCESS CONTROL',
  'SPS',
  'SPS - FRONT LINE',
  'SPS TRIM / SPS DOOR',
  'SPS E22H',
  'SPS - RECEIVING',
  'SPS - N2',
  'SPS - N5',
  'LINE PETROL',
  'TENT TF2',
  'TENT TF1',
  'DIRECT SUPPLY',
  'RACK REPAIR',
  'ORDERING ADMIN',
  'ADMIN',
  'FORKLIFT',
  'RECEIVING'
];

function formatReportDate(yyyyMmDd) {
  if (!yyyyMmDd) return '';
  const parts = yyyyMmDd.split('-').map(Number);
  if (parts.length !== 3) return yyyyMmDd;
  const [year, month, day] = parts;
  return `${day} ${MONTHS_EN[month - 1] || ''} ${year}`;
}

function generateWhatsAppReportText() {
  const selectedDate = document.getElementById('dash-date').value;
  const mergeSps = document.getElementById('wa-merge-sps')?.checked;
  const shiftStaff = getFilteredStaff();

  const leaveMap = new Map();
  dayLeaves.forEach(l => leaveMap.set(l.staff_no, l));

  const groups = new Map();
  shiftStaff.forEach(s => {
    let deptName = (s.department || 'LAIN-LAIN').trim().toUpperCase();
    if (mergeSps && deptName.startsWith('SPS')) {
      deptName = 'SPS';
    }
    if (!groups.has(deptName)) groups.set(deptName, []);
    groups.get(deptName).push(s);
  });

  const deptKeys = [...groups.keys()].sort((a, b) => {
    const idxA = DEPT_ORDER_PRIORITY.indexOf(a);
    const idxB = DEPT_ORDER_PRIORITY.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  let totalPresent = 0;
  const totalStaff = shiftStaff.length;

  let lines = [
    '*GOODWILL SQUARE MALAYSIA (GSM)*',
    '',
    '*DAILY ATTENDANCE REPORT*',
    '',
    'Project: PONSB TGM (TF2)',
    `Date: ${formatReportDate(selectedDate)}`,
    ''
  ];

  deptKeys.forEach(dept => {
    const members = sortStaffCustom(groups.get(dept));
    let deptPresent = 0;
    const memberLines = members.map(s => {
      const lv = leaveMap.get(s.staff_no);
      if (lv) {
        const remark = (lv.leave_type || 'CUTI').toLowerCase();
        return `• ${s.name} ❌ ${remark}`;
      } else {
        deptPresent++;
        totalPresent++;
        return `• ${s.name} ✅`;
      }
    });

    const sep = (dept === 'LEADER' || dept === 'SUPERVISOR') ? ' ' : ' — ';
    lines.push(`*${dept}${sep}${deptPresent}/${members.length}*`);
    lines.push(...memberLines);
    lines.push('');
  });

  lines.push(`*TOTAL MANPOWER ${totalPresent}/${totalStaff}*`);
  return lines.join('\n');
}

window.sendAttendanceToWhatsApp = function() {
  const reportText = generateWhatsAppReportText();
  const waUrl = 'https://wa.me/?text=' + encodeURIComponent(reportText);
  window.location.href = waUrl;
};

window.openWhatsAppPreview = function() {
  document.getElementById('wa-preview-text').textContent = generateWhatsAppReportText();
  document.getElementById('wa-preview-modal').classList.remove('hidden');
};

window.closeWhatsAppPreview = function() {
  document.getElementById('wa-preview-modal').classList.add('hidden');
};

window.copyWhatsAppText = async function() {
  const txt = generateWhatsAppReportText();
  try {
    await navigator.clipboard.writeText(txt);
    alert('Teks laporan berjaya disalin!');
  } catch (e) {
    alert('Gagal salin automatik, sila salin dari kotak preview.');
  }
};

// ===== MODAL DETAIL KATEGORI DASHBOARD =====
window.openSummaryModal = function(type) {
  const shiftStaff = getFilteredStaff();
  const shiftStaffNos = new Set(shiftStaff.map(s => s.staff_no));
  const filteredLeaves = dayLeaves.filter(l => shiftStaffNos.has(l.staff_no));
  const absentNos = new Set(filteredLeaves.map(l => l.staff_no));

  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');

  if (type === 'PRESENT') {
    const presentStaff = shiftStaff.filter(s => !absentNos.has(s.staff_no));
    titleEl.textContent = `Hadir / Masuk Kerja (${presentStaff.length})`;
    bodyEl.innerHTML = presentStaff.map(s => `
      <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center gap-2">
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium text-white truncate">${escHtml(s.name)}</p>
          <p class="text-[11px] text-slate-400 truncate">${escHtml(s.department)}</p>
        </div>
        <span class="shrink-0 text-[10px] text-emerald-400 font-semibold">HADIR</span>
      </div>
    `).join('');
  } else {
    const items = filteredLeaves.filter(l => l.leave_type === type);
    const meta = LEAVE_LABELS[type];
    titleEl.textContent = `${meta.label} (${items.length})`;
    if (items.length === 0) {
      bodyEl.innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">Tiada staf direkodkan dalam kategori ${type} pada tarikh ini.</p>`;
    } else {
      bodyEl.innerHTML = items.map(l => `
        <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-start gap-2.5">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="text-[10px] font-bold px-2 py-0.5 rounded border ${meta.cls}">${escHtml(type)}</span>
              <p class="text-sm font-medium text-white truncate">${escHtml(l.staff_masterlist?.name || '-')}</p>
            </div>
            <p class="text-[11px] text-slate-400 mt-1">${escHtml(l.staff_masterlist?.department || '-')}${l.notes ? ' • ' + escHtml(l.notes) : ''}</p>
            ${renderAttachmentStatus(l.attachment_url, l.attachment_name, l.id, true)}
          </div>
          <button type="button" onclick="openEditLeaveModal('${l.id}')" class="shrink-0 text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg">
            Edit
          </button>
        </div>
      `).join('');
    }
  }
  document.getElementById('detail-modal').classList.remove('hidden');
};

window.closeSummaryModal = function() {
  document.getElementById('detail-modal').classList.add('hidden');
};

// ===== TAMBAH / EDIT STAF + NEW DEPARTMENT & NEW POSITION =====
const deptSelectEl = document.getElementById('new-staff-dept');
const posSelectEl = document.getElementById('new-staff-pos');

deptSelectEl.addEventListener('change', () => {
  const isNew = deptSelectEl.value === '__NEW__';
  document.getElementById('custom-dept-wrap').classList.toggle('hidden', !isNew);
  if (isNew) document.getElementById('custom-dept-input').focus();
});

posSelectEl.addEventListener('change', () => {
  const isNew = posSelectEl.value === '__NEW__';
  document.getElementById('custom-pos-wrap').classList.toggle('hidden', !isNew);
  if (isNew) document.getElementById('custom-pos-input').focus();
});

window.triggerNewDeptOption = function() {
  deptSelectEl.value = '__NEW__';
  document.getElementById('custom-dept-wrap').classList.remove('hidden');
  document.getElementById('custom-dept-input').focus();
};

window.triggerNewPosOption = function() {
  posSelectEl.value = '__NEW__';
  document.getElementById('custom-pos-wrap').classList.remove('hidden');
  document.getElementById('custom-pos-input').focus();
};

window.openAddStaffModal = function() {
  document.getElementById('staff-modal-title').textContent = 'Tambah Staf Baru';
  document.getElementById('edit-staff-no').value = '';
  document.getElementById('add-staff-form').reset();
  document.getElementById('custom-dept-wrap').classList.add('hidden');
  document.getElementById('custom-pos-wrap').classList.add('hidden');
  document.getElementById('btn-delete-staff').classList.add('hidden');
  populateDeptAndPosDropdowns('SPS - FRONT LINE', 'OPERATOR');
  document.getElementById('new-staff-shift').value = currentShift === 'B' ? 'B' : 'A';
  document.getElementById('add-staff-modal').classList.remove('hidden');
};

window.openEditStaffModal = function(staffNo) {
  const staff = allStaff.find(s => s.staff_no === staffNo);
  if (!staff) return;
  document.getElementById('staff-modal-title').textContent = 'Kemaskini Maklumat Staf';
  document.getElementById('edit-staff-no').value = String(staff.staff_no);
  document.getElementById('new-staff-name').value = staff.name || '';
  document.getElementById('new-staff-gender').value = staff.gender || 'M';
  document.getElementById('new-staff-shift').value = staff.shift || 'A';
  document.getElementById('custom-dept-wrap').classList.add('hidden');
  document.getElementById('custom-pos-wrap').classList.add('hidden');
  document.getElementById('custom-dept-input').value = '';
  document.getElementById('custom-pos-input').value = '';
  populateDeptAndPosDropdowns(staff.department, staff.position);
  document.getElementById('btn-delete-staff').classList.remove('hidden');
  document.getElementById('add-staff-modal').classList.remove('hidden');
};

window.closeAddStaffModal = function() {
  document.getElementById('add-staff-modal').classList.add('hidden');
};

window.deleteStaffFromModal = async function() {
  const editNo = parseInt(document.getElementById('edit-staff-no').value, 10);
  if (!editNo) return;
  if (!confirm('Padam staf ini daripada Masterlist?')) return;

  const { error } = await supabaseClient.from('staff_masterlist').delete().eq('staff_no', editNo);
  if (error) {
    alert('Gagal padam staf: ' + error.message);
  } else {
    closeAddStaffModal();
    await refreshAllData();
  }
};

document.getElementById('add-staff-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  let dept = deptSelectEl.value;
  if (dept === '__NEW__') {
    dept = document.getElementById('custom-dept-input').value.trim().toUpperCase();
    if (!dept) {
      alert('Sila taip nama Department baru.');
      return;
    }
  }

  let pos = posSelectEl.value;
  if (pos === '__NEW__') {
    pos = document.getElementById('custom-pos-input').value.trim().toUpperCase();
    if (!pos) {
      alert('Sila taip nama Position baru.');
      return;
    }
  }

  const editNoVal = document.getElementById('edit-staff-no').value;
  const staffPayload = {
    name: document.getElementById('new-staff-name').value.trim().toUpperCase(),
    gender: document.getElementById('new-staff-gender').value,
    shift: document.getElementById('new-staff-shift').value,
    department: dept,
    position: pos
  };

  if (editNoVal) {
    const staffNo = parseInt(editNoVal, 10);
    const { error } = await supabaseClient
      .from('staff_masterlist')
      .update(staffPayload)
      .eq('staff_no', staffNo);

    if (error) {
      alert('Gagal kemaskini staf: ' + error.message);
      return;
    }
    closeAddStaffModal();
    await refreshAllData();
    alert(`Maklumat ${staffPayload.name} berjaya dikemaskini!`);
  } else {
    const maxNo = allStaff.reduce((max, s) => Math.max(max, s.staff_no || 0), 0);
    const newStaff = { staff_no: maxNo + 1, ...staffPayload };
    const { error } = await supabaseClient.from('staff_masterlist').insert([newStaff]);
    if (error) {
      alert('Gagal tambah staf: ' + error.message);
      return;
    }
    document.getElementById('add-staff-form').reset();
    closeAddStaffModal();
    await refreshAllData();
    alert(`${newStaff.name} berjaya ditambah ke Masterlist!`);
  }
});

// ===== FORMS: SIMPAN REKOD CUTI BARU & CATATAN SV BARU =====
document.getElementById('leave-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = document.getElementById('leave-submit-btn');
  const staffNo = parseInt(document.getElementById('leave-staff').value, 10);
  if (!staffNo) return;

  submitBtn.disabled = true;
  submitBtn.textContent = 'Sedang menyimpan...';

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const payload = {
      user_id: user.id,
      staff_no: staffNo,
      leave_date: document.getElementById('leave-date').value,
      leave_type: document.getElementById('leave-type').value,
      notes: document.getElementById('leave-notes').value.trim()
    };

    if (selectedLeaveFile) {
      submitBtn.textContent = 'Memuat naik lampiran...';
      const uploaded = await uploadFileToSupabase(selectedLeaveFile, 'leaves');
      payload.attachment_url = uploaded.url;
      payload.attachment_name = uploaded.name;
    }

    const { error } = await supabaseClient.from('leave_records').insert([payload]);
    if (error) {
      alert(error.code === '23505' ? 'Staf ini sudah ada rekod cuti pada tarikh tersebut! Sila tekan butang Edit pada rekod sedia ada.' : 'Ralat: ' + error.message);
    } else {
      document.getElementById('leave-notes').value = '';
      document.getElementById('leave-staff').value = '';
      window.clearLeaveFile();
      document.getElementById('dash-date').value = payload.leave_date;
      await loadDayRecords();
      alert('Rekod cuti berjaya disimpan!');
    }
  } catch (err) {
    alert(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Simpan Rekod Cuti / MC';
  }
});

document.getElementById('log-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = document.getElementById('log-submit-btn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Sedang menyimpan...';

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const staffNoVal = document.getElementById('log-staff').value;
    const payload = {
      user_id: user.id,
      staff_no: staffNoVal ? parseInt(staffNoVal, 10) : null,
      log_date: document.getElementById('dash-date').value,
      category: document.getElementById('log-category').value,
      notes: document.getElementById('log-notes').value.trim()
    };

    if (selectedLogFile) {
      submitBtn.textContent = 'Memuat naik lampiran...';
      const uploaded = await uploadFileToSupabase(selectedLogFile, 'logs');
      payload.attachment_url = uploaded.url;
      payload.attachment_name = uploaded.name;
    }

    const { error } = await supabaseClient.from('supervisor_logs').insert([payload]);
    if (error) {
      alert('Ralat: ' + error.message);
    } else {
      document.getElementById('log-notes').value = '';
      window.clearLogFile();
      await loadDayRecords();
      alert('Catatan SV disimpan!');
    }
  } catch (err) {
    alert(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Simpan Catatan SV';
  }
});

window.deleteLeave = async function(id) {
  if (!confirm('Padam rekod cuti ini?')) return;
  await supabaseClient.from('leave_records').delete().eq('id', id);
  await loadDayRecords();
};

window.deleteSvLog = async function(id) {
  if (!confirm('Padam catatan SV ini?')) return;
  await supabaseClient.from('supervisor_logs').delete().eq('id', id);
  await loadDayRecords();
};

// ===== EVENTS =====
document.getElementById('global-shift').addEventListener('change', (e) => {
  currentShift = e.target.value;
  document.getElementById('header-shift-label').textContent = currentShift === 'ALL' ? 'Semua Shift' : `Shift ${currentShift}`;
  populateStaffDropdowns();
  renderStaffList();
  renderDashboard();
  renderRecentLeaves();
  renderRecentLogs();
});

document.getElementById('dash-date').addEventListener('change', (e) => {
  document.getElementById('leave-date').value = e.target.value;
  loadDayRecords();
});

document.getElementById('staff-search').addEventListener('input', renderStaffList);

// ===== INIT (TARIKH WAKTU TEMPATAN MALAYSIA) =====
const nowLocal = new Date();
const todayStr = new Date(nowLocal.getTime() - nowLocal.getTimezoneOffset() * 60000).toISOString().split('T')[0];
document.getElementById('dash-date').value = todayStr;
document.getElementById('leave-date').value = todayStr;
checkSession();