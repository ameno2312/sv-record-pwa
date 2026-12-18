// === KUNCI SUPABASE KAMU ===
const SUPABASE_URL = 'https://vxyzqbafhvvvkifrowgq.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_8TLdde97BQd_j--zVRJ1Lw_0LXAgFVx';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// State
let allStaff = [];
let dayLeaves = [];
let currentShift = 'A';

const LEAVE_LABELS = {
  MC: { label: 'Sick Leave (MC)', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  EL: { label: 'Emergency Leave (EL)', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  AL: { label: 'Annual Leave (AL)', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  UL: { label: 'Unpaid Leave (UL)', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' }
};

// ===== CLEAR CACHE & FORCE REFRESH =====
window.forceClearCacheAndReload = async function() {
  const btn = document.getElementById('btn-clear-cache');
  if (btn) {
    btn.textContent = 'Sedang membuang cache...';
    btn.disabled = true;
  }

  try {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
    }
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(reg => reg.unregister()));
    }
    sessionStorage.clear();
    window.location.href = window.location.pathname + '?v=' + Date.now();
  } catch (err) {
    alert('Gagal clear cache: ' + err.message);
    if (btn) {
      btn.textContent = '↻ Clear Cache & Refresh App';
      btn.disabled = false;
    }
  }
};

const btnClearCache = document.getElementById('btn-clear-cache');
if (btnClearCache) {
  btnClearCache.addEventListener('click', window.forceClearCacheAndReload);
}

// ===== AUTH =====
async function checkSession() {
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

document.getElementById('btn-login').addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const authMsg = document.getElementById('auth-msg');
  authMsg.textContent = 'Sedang log masuk...';
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    authMsg.textContent = 'Ralat: ' + error.message;
  } else {
    authMsg.textContent = '';
    checkSession();
  }
});

document.getElementById('btn-logout').addEventListener('click', async () => {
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
async function refreshAllData() {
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
  renderStaffList();
  await loadDayLeaves();
}

function getFilteredStaff() {
  if (currentShift === 'ALL') return allStaff;
  return allStaff.filter(s => s.shift === currentShift);
}

function populateStaffDropdowns() {
  const list = getFilteredStaff();
  const options = list.map(s =>
    `<option value="${s.staff_no}">${s.name} — ${s.department} (Shift ${s.shift})</option>`
  ).join('');
  document.getElementById('leave-staff').innerHTML = `<option value="">-- Pilih Nama Staf --</option>` + options;
  document.getElementById('log-staff').innerHTML = `<option value="">-- Staf (Pilihan) --</option>` + options;
}

async function loadDayLeaves() {
  const selectedDate = document.getElementById('dash-date').value;
  const { data, error } = await supabaseClient
    .from('leave_records')
    .select('*, staff_masterlist(*)')
    .eq('leave_date', selectedDate)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    return;
  }
  dayLeaves = data || [];
  renderDashboard();
  renderRecentLeaves();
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
    const meta = LEAVE_LABELS[l.leave_type] || { label: l.leave_type, cls: 'bg-slate-800 text-slate-300' };
    return `
      <div class="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl p-3">
        <div>
          <p class="text-sm font-semibold text-white">${l.staff_masterlist?.name || '-'}</p>
          <p class="text-[11px] text-slate-400">${l.staff_masterlist?.department || '-'} ${l.notes ? '• ' + l.notes : ''}</p>
        </div>
        <span class="text-[10px] font-bold px-2.5 py-1 rounded-lg border ${meta.cls}">${l.leave_type}</span>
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
  el.innerHTML = filtered.map(l => `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2">
      <div>
        <div class="flex items-center gap-2">
          <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-600/20 text-blue-300">${l.leave_type}</span>
          <span class="text-[11px] text-slate-400">${l.leave_date}</span>
        </div>
        <p class="text-sm font-semibold text-white mt-1">${l.staff_masterlist?.name || '-'}</p>
        <p class="text-[11px] text-slate-400">${l.staff_masterlist?.department || '-'} ${l.notes ? '• ' + l.notes : ''}</p>
      </div>
      <button onclick="deleteLeave('${l.id}')" class="text-xs text-rose-400 bg-rose-500/10 px-2.5 py-1.5 rounded-lg">Padam</button>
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
  document.getElementById('staff-list-container').innerHTML = list.map(s => `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between">
      <div>
        <p class="text-sm font-semibold text-white">${s.name}</p>
        <p class="text-[11px] text-slate-400 mt-0.5">${s.department} • ${s.position}</p>
      </div>
      <span class="text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-slate-800 text-blue-300">Shift ${s.shift}</span>
    </div>
  `).join('');
}

// ===== MODAL DETAIL KATEGORI =====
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
      <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
        <div>
          <p class="text-sm font-medium text-white">${s.name}</p>
          <p class="text-[11px] text-slate-400">${s.department}</p>
        </div>
        <span class="text-[10px] text-emerald-400 font-semibold">HADIR</span>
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
        <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center">
          <div>
            <p class="text-sm font-medium text-white">${l.staff_masterlist?.name || '-'}</p>
            <p class="text-[11px] text-slate-400">${l.staff_masterlist?.department || '-'} ${l.notes ? '• ' + l.notes : ''}</p>
          </div>
          <span class="text-[10px] font-bold px-2 py-1 rounded border ${meta.cls}">${type}</span>
        </div>
      `).join('');
    }
  }
  document.getElementById('detail-modal').classList.remove('hidden');
};

window.closeSummaryModal = function() {
  document.getElementById('detail-modal').classList.add('hidden');
};

// ===== TAMBAH STAF BARU KE MASTERLIST =====
window.openAddStaffModal = function() {
  document.getElementById('new-staff-shift').value = currentShift === 'B' ? 'B' : 'A';
  document.getElementById('add-staff-modal').classList.remove('hidden');
};

window.closeAddStaffModal = function() {
  document.getElementById('add-staff-modal').classList.add('hidden');
};

document.getElementById('add-staff-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const maxNo = allStaff.reduce((max, s) => Math.max(max, s.staff_no || 0), 0);
  const newStaff = {
    staff_no: maxNo + 1,
    name: document.getElementById('new-staff-name').value.trim().toUpperCase(),
    gender: document.getElementById('new-staff-gender').value,
    shift: document.getElementById('new-staff-shift').value,
    department: document.getElementById('new-staff-dept').value,
    position: document.getElementById('new-staff-pos').value
  };

  const { error } = await supabaseClient.from('staff_masterlist').insert([newStaff]);
  if (error) {
    alert('Gagal tambah staf: ' + error.message);
  } else {
    document.getElementById('add-staff-form').reset();
    closeAddStaffModal();
    await refreshAllData();
    alert(`${newStaff.name} berjaya ditambah ke Masterlist (#${newStaff.staff_no})!`);
  }
});

// ===== FORMS =====
document.getElementById('leave-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { data: { user } } = await supabaseClient.auth.getUser();
  const staffNo = parseInt(document.getElementById('leave-staff').value);
  if (!staffNo) return;

  const payload = {
    user_id: user.id,
    staff_no: staffNo,
    leave_date: document.getElementById('leave-date').value,
    leave_type: document.getElementById('leave-type').value,
    notes: document.getElementById('leave-notes').value.trim()
  };

  const { error } = await supabaseClient.from('leave_records').insert([payload]);
  if (error) {
    alert(error.code === '23505' ? 'Staf ini sudah ada rekod cuti pada tarikh tersebut!' : 'Ralat: ' + error.message);
  } else {
    document.getElementById('leave-notes').value = '';
    document.getElementById('leave-staff').value = '';
    document.getElementById('dash-date').value = payload.leave_date;
    await loadDayLeaves();
    alert('Rekod cuti berjaya disimpan!');
  }
});

document.getElementById('log-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { data: { user } } = await supabaseClient.auth.getUser();
  const staffNoVal = document.getElementById('log-staff').value;
  const payload = {
    user_id: user.id,
    staff_no: staffNoVal ? parseInt(staffNoVal) : null,
    log_date: document.getElementById('dash-date').value,
    category: document.getElementById('log-category').value,
    notes: document.getElementById('log-notes').value.trim()
  };
  const { error } = await supabaseClient.from('supervisor_logs').insert([payload]);
  if (error) alert('Ralat: ' + error.message);
  else {
    document.getElementById('log-notes').value = '';
    alert('Catatan SV disimpan!');
  }
});

window.deleteLeave = async function(id) {
  if (!confirm('Padam rekod cuti ini?')) return;
  await supabaseClient.from('leave_records').delete().eq('id', id);
  await loadDayLeaves();
};

// ===== EVENTS =====
document.getElementById('global-shift').addEventListener('change', (e) => {
  currentShift = e.target.value;
  document.getElementById('header-shift-label').textContent = currentShift === 'ALL' ? 'Semua Shift' : `Shift ${currentShift}`;
  populateStaffDropdowns();
  renderStaffList();
  renderDashboard();
  renderRecentLeaves();
});

document.getElementById('dash-date').addEventListener('change', loadDayLeaves);
document.getElementById('staff-search').addEventListener('input', renderStaffList);

// ===== INIT =====
const todayStr = new Date().toISOString().split('T')[0];
document.getElementById('dash-date').value = todayStr;
document.getElementById('leave-date').value = todayStr;
checkSession();