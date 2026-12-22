const SUPABASE_URL = 'https://vxyzqbafhvvvkifrowgq.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_4mv9LhfeVQCvUYnUtFNh7Q_WnfAg-Ps';
let supabaseClient = null;
try {
    supabaseClient = window.supabase.createClient(SUPABASE_URL.trim(), SUPABASE_ANON_KEY.trim());
}
catch (err) {
    const m = document.getElementById('auth-msg');
    if (m) {
        m.className = 'text-xs text-center text-red-400 min-h-[1rem]';
        m.textContent = 'Ralat konfigurasi Supabase: ' + err.message;
    }
}
let allStaff = [], dayLeaves = [], dayLogs = [], attendanceRows = [], currentShift = 'A', attendanceTeam = 'A', scheduledShift = 'NIGHT', presentSet = new Set(), normalShiftSet = new Set(), selectedLeaveFile = null, selectedLogFile = null, selectedEditLeaveFile = null, selectedEditLogFile = null, shouldRemoveLeaveAttachment = false, shouldRemoveLogAttachment = false;
const NORMAL_SHIFT_PRESET = ['AISYAHIRAH', 'NOOR SYAZWANI', 'SIVALINGAM'];

let currentLanguage = localStorage.getItem('sv-record-language') || 'ms';

const translations = {
    ms: {
        teamAttendance: 'Kehadiran Pasukan', teamAttendanceHint: 'Tetapkan pasukan dan jadual, kemudian simpan tanpa senarai panjang.',
        attendanceDate: 'Tarikh Kehadiran', team: 'Pasukan / Team', weeklySchedule: 'Jadual Mingguan', teamA: 'Team A', teamB: 'Team B',
        night: 'NIGHT / MALAM', day: 'DAY / SIANG', markAllPresent: 'Semua Hadir', clearAll: 'Kosongkan', normalShiftPreset: 'Normal 3',
        editIndividual: 'Edit Individu', saveAttendance: 'Simpan Kehadiran', language: 'Bahasa / Language', languageHint: 'Pilih bahasa aplikasi',
        present: 'Hadir', absent: 'Tidak Hadir', normalShift: 'Normal Shift', leaveHistory: 'Rekod Cuti Pada Tarikh Ini',
        noLeaveToday: 'Tiada rekod cuti pada tarikh ini.', svHistory: 'Catatan SV Pada Tarikh Ini', noSvToday: 'Tiada catatan SV pada tarikh ini.',
        add: 'Tambah', actions: 'Tindakan', loginAccount: 'Akaun Log Masuk', refreshData: 'Muat Semula Data Terkini', clearCache: 'Clear Cache & Refresh App', logout: 'Log Keluar',
        dashboard: 'Dashboard', attendance: 'Kehadiran', staff: 'Staff', settings: 'Tetapan', noStaffTeam: 'Tiada staf dalam pasukan',
        savedAttendance: 'Kehadiran pasukan berjaya disimpan!', saveError: 'Gagal simpan kehadiran pasukan', selectDate: 'Sila pilih tarikh kehadiran.',
        reportDate: 'Tarikh Laporan', selectAttendanceDate: 'Pilih tarikh kehadiran', presentWork: 'Hadir / Masuk Kerja', absentToday: 'Tidak Hadir Hari Ini',
        home: 'Laman Utama', staff: 'Staf', settings: 'Tetapan', actions: 'Tindakan', leaveHistory: 'Rekod Cuti Pada Tarikh Ini', svHistory: 'Catatan SV Pada Tarikh Ini',
        noLeaveToday: 'Tiada rekod cuti pada tarikh ini.', noSvToday: 'Tiada catatan SV pada tarikh ini.', add: '+ Tambah', loginAccount: 'Akaun Log Masuk',
        editAttendance: 'Edit Kehadiran', selectAttachment: 'Pilih / Ambil Lampiran'
    },
    en: {
        teamAttendance: 'Team Attendance', teamAttendanceHint: 'Set team and schedule, then save without a long staff list.',
        attendanceDate: 'Attendance Date', team: 'Team', weeklySchedule: 'Weekly Schedule', teamA: 'Team A', teamB: 'Team B',
        night: 'NIGHT', day: 'DAY', markAllPresent: 'Mark All Present', clearAll: 'Clear All', normalShiftPreset: 'Set Normal 3',
        editIndividual: 'Edit Individually', saveAttendance: 'Save Attendance', language: 'Language / Bahasa', languageHint: 'Choose app language',
        present: 'Present', absent: 'Absent', normalShift: 'Normal Shift', leaveHistory: 'Leave Records for This Date',
        noLeaveToday: 'No leave records for this date.', svHistory: 'SV Records for This Date', noSvToday: 'No SV records for this date.',
        add: 'Add', actions: 'Actions', loginAccount: 'Login Account', refreshData: 'Refresh Latest Data', clearCache: 'Clear Cache & Refresh App', logout: 'Log Out',
        dashboard: 'Dashboard', attendance: 'Attendance', staff: 'Staff', settings: 'Settings', noStaffTeam: 'No staff in team',
        savedAttendance: 'Team attendance saved successfully!', saveError: 'Failed to save team attendance', selectDate: 'Please select attendance date.',
        reportDate: 'Report Date', selectAttendanceDate: 'Select attendance date', presentWork: 'Present / Working', absentToday: 'Absent Today',
        home: 'Home', staff: 'Staff', settings: 'Settings', actions: 'Actions', leaveHistory: 'Leave Records for This Date', svHistory: 'SV Records for This Date',
        noLeaveToday: 'No leave records for this date.', noSvToday: 'No SV records for this date.', add: '+ Add', loginAccount: 'Login Account',
        editAttendance: 'Edit Attendance', selectAttachment: 'Choose / Take Attachment'
    }
};

function t(key) {
    return translations[currentLanguage]?.[key] || translations.ms[key] || key;
}

const textTranslations = {
    'Laporan Kehadiran WhatsApp': 'WhatsApp Attendance Report',
    'Format rasmi GSM • PONSB TGM (TF2)': 'Official GSM format • PONSB TGM (TF2)',
    'Gabung semua sub-bahagian SPS menjadi': 'Merge all SPS sub-departments into',
    'Hantar ke WhatsApp': 'Send to WhatsApp',
    'Preview': 'Preview',
    'Tidak Hadir Hari Ini': 'Absent Today',
    'Tekan Edit untuk kemas kini atau muat naik dokumen': 'Tap Edit to update or upload documents',
    'Semua staf hadir (tiada rekod cuti).': 'All staff present (no leave records).',
    'Rekod MC / Cuti Staf': 'MC / Staff Leave Records',
    'Supervisor & Leader di atas, staf lain ikut A–Z.': 'Supervisor & Leader first, followed by staff A–Z.',
    'Tarikh': 'Date',
    'Jenis Cuti': 'Leave Type',
    'Pilih Nama Staf (Masterlist A–Z)': 'Select Staff Name (A–Z Masterlist)',
    '-- Memuatkan senarai staf --': '-- Loading staff list --',
    'Catatan (Pilihan)': 'Notes (Optional)',
    'Lampiran Sijil MC / Dokumen (Pilihan)': 'MC Certificate / Document Attachment (Optional)',
    'Simpan Rekod Cuti / MC': 'Save MC / Leave Record',
    'Rekod Teguran / Salah Timestamp': 'Warning / Timestamp Record',
    'Rekod disiplin, kelewatan, atau isu punch card.': 'Disciplinary, lateness, or punch card issues.',
    'Nama Staf (Pilihan)': 'Staff Name (Optional)',
    'Kategori Isu': 'Issue Category',
    'Catatan Ringkas': 'Short Notes',
    'Lampiran Bukti (Pilihan)': 'Evidence Attachment (Optional)',
    'Simpan Catatan SV': 'Save SV Record',
    'Rekod Cuti Pada Tarikh Ini': 'Leave Records for This Date',
    'Tiada rekod cuti pada tarikh ini.': 'No leave records for this date.',
    'Catatan SV Pada Tarikh Ini': 'SV Records for This Date',
    'Tiada catatan SV pada tarikh ini.': 'No SV records for this date.',
    'Muat Semula Data Terkini': 'Refresh Latest Data',
    'Log Keluar': 'Log Out',
    'Akaun Log Masuk': 'Login Account',
    'Tindakan': 'Actions',
    'Tetapkan pasukan dan jadual, kemudian simpan tanpa senarai panjang.': 'Set team and schedule, then save attendance quickly.',
    'Pilih / Ambil Lampiran': 'Choose / Take Attachment',
    'Pilih / Ambil Lampiran Baharu': 'Choose / Take New Attachment',
    'Edit Individu': 'Edit Individually'
};

function applyTextTranslations() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const reverseTranslations = Object.fromEntries(Object.entries(textTranslations).map(([key, value]) => [value, key]));

    while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = node.textContent.trim();
        if (!text)
            continue;

        const translated = currentLanguage === 'en'
            ? textTranslations[text]
            : reverseTranslations[text];

        if (translated)
            node.textContent = node.textContent.replace(text, translated);
    }
}

function applyLanguage() {
    document.documentElement.lang = currentLanguage === 'en' ? 'en' : 'ms';

    document.querySelectorAll('[data-i18n]').forEach((element) => {
        const key = element.dataset.i18n;
        if (translations[currentLanguage]?.[key])
            element.textContent = translations[currentLanguage][key];
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
        const key = element.dataset.i18nPlaceholder;
        element.placeholder = t(key);
    });

    const msButton = document.getElementById('lang-ms');
    const enButton = document.getElementById('lang-en');
    [msButton, enButton].forEach((button) => {
        if (!button)
            return;
        button.classList.remove('border-blue-500', 'bg-blue-600', 'text-white');
        button.classList.add('border-slate-700', 'bg-slate-800', 'text-slate-200');
    });

    const activeButton = currentLanguage === 'en' ? enButton : msButton;
    if (activeButton) {
        activeButton.classList.remove('border-slate-700', 'bg-slate-800', 'text-slate-200');
        activeButton.classList.add('border-blue-500', 'bg-blue-600', 'text-white');
    }

    const activeTab = document.querySelector('.nav-btn.text-blue-400')?.dataset.tab
        || document.querySelector('.nav-btn[data-tab].text-blue-400')?.dataset.tab;
    if (activeTab && tabTitles[currentLanguage]?.[activeTab])
        document.getElementById('page-title').textContent = tabTitles[currentLanguage][activeTab];

    applyTextTranslations();

    const headerTeam = document.getElementById('global-shift')?.value || attendanceTeam;
    const headerLabel = document.getElementById('header-shift-label');
    if (headerLabel)
        headerLabel.textContent = `Team ${headerTeam}`;
}

window.setLanguage = function (language) {
    if (!translations[language])
        return;
    currentLanguage = language;
    localStorage.setItem('sv-record-language', language);
    applyLanguage();
    renderAttendanceBoard();
    renderDashboard();
};
const DEFAULT_DEPARTMENTS = ['LEADER', 'SUPERVISOR', 'TRAFFIC CONTROL', 'SPS - FRONT LINE', 'SPS - Receiving', 'SPS E22H', 'SPS TRIM / SPS DOOR', 'SPS - N2', 'SPS - N5', 'SPS', 'LINE PETROL', 'TENT TF2', 'TENT TF1', 'DIRECT SUPPLY', 'RACK REPAIR', 'ORDERING ADMIN', 'ADMIN', 'FORKLIFT', 'RECEIVING', 'PROCESS CONTROL'];
const DEFAULT_POSITIONS = ['OPERATOR', 'PRODUCTION LEADER', 'TEAM LEADER', 'SUPERVISOR', 'ADMIN', 'FORKLIFT DRIVER'];
const LEAVE_LABELS = { MC: { label: 'Sick Leave (MC)', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/30' }, EL: { label: 'Emergency Leave (EL)', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30' }, AL: { label: 'Annual Leave (AL)', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/30' }, UL: { label: 'Unpaid Leave (UL)', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/30' } };
function escHtml(str) { return String(str || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;'); }
function syncHeaderOffset() { const hdr = document.getElementById('top-header'), mainEl = document.getElementById('app-main'); if (hdr && mainEl && hdr.offsetHeight > 0)
    mainEl.style.paddingTop = (hdr.offsetHeight + 16) + 'px'; }
window.addEventListener('resize', syncHeaderOffset);
function getStaffRoleRank(s) { const pos = (s.position || '').toUpperCase(), dept = (s.department || '').toUpperCase(); if (pos.includes('SUPERVISOR') || dept === 'SUPERVISOR')
    return 1; if (pos.includes('LEADER') || dept === 'LEADER')
    return 2; return 3; }
function sortStaffCustom(list) { return [...list].sort((a, b) => { const rA = getStaffRoleRank(a), rB = getStaffRoleRank(b); if (rA !== rB)
    return rA - rB; if (rA < 3)
    return (a.staff_no || 0) - (b.staff_no || 0); return (a.name || '').localeCompare(b.name || '', 'ms', { sensitivity: 'base' }); }); }
async function checkSession() { if (!supabaseClient)
    return; const { data: { session } } = await supabaseClient.auth.getSession(); if (session) {
    document.getElementById('auth-section').classList.add('hidden');
    document.getElementById('app-section').classList.remove('hidden');
    document.getElementById('settings-email').textContent = session.user.email;
    syncHeaderOffset();
    await refreshAllData();
}
else {
    document.getElementById('auth-section').classList.remove('hidden');
    document.getElementById('app-section').classList.add('hidden');
} }
document.getElementById('login-form').addEventListener('submit', async (e) => { e.preventDefault(); const authMsg = document.getElementById('auth-msg'); if (!supabaseClient) {
    authMsg.className = 'text-xs text-center text-red-400 min-h-[1rem]';
    authMsg.textContent = 'Ralat: Sambungan Supabase gagal dimulakan.';
    return;
} const email = document.getElementById('email').value.trim(), password = document.getElementById('password').value; authMsg.className = 'text-xs text-center text-slate-300 min-h-[1rem]'; authMsg.textContent = 'Sedang log masuk...'; const { error } = await supabaseClient.auth.signInWithPassword({ email, password }); if (error) {
    authMsg.className = 'text-xs text-center text-red-400 min-h-[1rem]';
    authMsg.textContent = 'Ralat: ' + error.message;
}
else {
    authMsg.textContent = '';
    checkSession();
} });
document.getElementById('btn-logout').addEventListener('click', async () => { if (!supabaseClient)
    return; await supabaseClient.auth.signOut(); checkSession(); });
const tabTitles = {
    ms: { home: 'Dashboard', attendance: 'Kehadiran & Cuti', staff: 'Maklumat Staf', settings: 'Tetapan' },
    en: { home: 'Dashboard', attendance: 'Attendance & Leave', staff: 'Staff Information', settings: 'Settings' }
};
document.querySelectorAll('.nav-btn').forEach(btn => { btn.addEventListener('click', () => { const target = btn.dataset.tab; ['home', 'attendance', 'staff', 'settings'].forEach(t => document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== target)); document.querySelectorAll('.nav-btn').forEach(b => { const active = b.dataset.tab === target; b.classList.toggle('text-blue-400', active); b.classList.toggle('text-slate-400', !active); }); document.getElementById('page-title').textContent = tabTitles[currentLanguage][target]; syncHeaderOffset(); window.scrollTo(0, 0); }); });
window.refreshAllData = async function () { if (!supabaseClient)
    return; const { data: staffData, error: staffErr } = await supabaseClient.from('staff_masterlist').select('*').order('staff_no', { ascending: true }); if (staffErr) {
    alert('Ralat Masterlist: ' + staffErr.message);
    return;
} allStaff = staffData || []; populateStaffDropdowns(); populateDeptAndPosDropdowns(); renderStaffList(); await loadDayRecords(); };
function getFilteredStaff() { return sortStaffCustom(currentShift === 'ALL' ? allStaff : allStaff.filter((staff) => getBaseTeam(staff) === currentShift)); }
function buildStaffOptGroups(staffList, showShiftTag) { const sv = staffList.filter(s => getStaffRoleRank(s) < 3), az = staffList.filter(s => getStaffRoleRank(s) === 3), opt = (s) => `<option value="${s.staff_no}">${escHtml(s.name)} — ${escHtml(s.department)}${showShiftTag ? ' (Shift ' + escHtml(s.shift) + ')' : ''}</option>`; return (sv.length ? `<optgroup label="Supervisor &amp; Team Leader">${sv.map(opt).join('')}</optgroup>` : '') + (az.length ? `<optgroup label="Senarai Staf (A - Z)">${az.map(opt).join('')}</optgroup>` : ''); }
function populateStaffDropdowns() { const fg = buildStaffOptGroups(getFilteredStaff(), currentShift === 'ALL'), ag = buildStaffOptGroups(sortStaffCustom(allStaff), true); document.getElementById('leave-staff').innerHTML = `<option value="">-- Pilih Nama Staf --</option>` + fg; document.getElementById('log-staff').innerHTML = `<option value="">-- Staf (Pilihan) --</option>` + fg; document.getElementById('edit-leave-staff').innerHTML = ag; document.getElementById('edit-log-staff').innerHTML = `<option value="">-- Catatan Umum (Tiada Staf) --</option>` + ag; }
function populateDeptAndPosDropdowns(selectedDept = '', selectedPos = '') { const dSet = new Set(DEFAULT_DEPARTMENTS), pSet = new Set(DEFAULT_POSITIONS); allStaff.forEach(s => { if (s.department)
    dSet.add(s.department.trim()); if (s.position)
    pSet.add(s.position.trim()); }); if (selectedDept)
    dSet.add(selectedDept); if (selectedPos)
    pSet.add(selectedPos); const ds = document.getElementById('new-staff-dept'), ps = document.getElementById('new-staff-pos'); ds.innerHTML = [...dSet].sort((a, b) => a.localeCompare(b)).map(d => `<option value="${escHtml(d)}">${escHtml(d)}</option>`).join('') + `<option value="__NEW__">➕ Tambah Department Baru...</option>`; if (selectedDept)
    ds.value = selectedDept; ps.innerHTML = [...pSet].sort((a, b) => a.localeCompare(b)).map(p => `<option value="${escHtml(p)}">${escHtml(p)}</option>`).join('') + `<option value="__NEW__">➕ Tambah Position Baru...</option>`; if (selectedPos)
    ps.value = selectedPos; }
async function loadDayRecords() {
    if (!supabaseClient)
        return;

    const d = document.getElementById('attendance-date')?.value
        || document.getElementById('dash-date')?.value;

    const [lRes, gRes, aRes] = await Promise.all([
        supabaseClient.from('leave_records').select('*, staff_masterlist(*)').eq('leave_date', d).order('created_at', { ascending: false }),
        supabaseClient.from('supervisor_logs').select('*, staff_masterlist(*)').eq('log_date', d).order('created_at', { ascending: false }),
        supabaseClient.from('attendance_records').select('*').eq('attendance_date', d)
    ]);

    if (!lRes.error)
        dayLeaves = lRes.data || [];
    if (!gRes.error)
        dayLogs = gRes.data || [];

    attendanceRows = aRes.error ? [] : (aRes.data || []);
    presentSet.clear();
    normalShiftSet.clear();

    attendanceRows.forEach((row) => {
        if (row.actual_shift === 'NORMAL') {
            normalShiftSet.add(row.staff_no);
            presentSet.delete(row.staff_no);
        }
        else if (row.status === 'PRESENT') {
            presentSet.add(row.staff_no);
        }
    });

    const leaveStaffNos = new Set(dayLeaves.map((leave) => Number(leave.staff_no)));

    if (scheduledShift === 'NIGHT') {
        getTeamStaff(attendanceTeam).forEach((staff) => {
            const staffNo = Number(staff.staff_no);
            const existingRow = attendanceRows.find((row) => Number(row.staff_no) === staffNo);

            if (!existingRow && !leaveStaffNos.has(staffNo)) {
                if (isNormalShiftPreset(staff)) {
                    normalShiftSet.add(staffNo);
                    presentSet.delete(staffNo);
                }
                else {
                    presentSet.add(staffNo);
                }
            }
        });
    }

    const savedTeamRow = attendanceRows.find((row) => {
        const staff = allStaff.find((item) => Number(item.staff_no) === Number(row.staff_no));
        return staff && getBaseTeam(staff) === attendanceTeam;
    });

    if (savedTeamRow && ['DAY', 'NIGHT'].includes(savedTeamRow.scheduled_shift)) {
        scheduledShift = savedTeamRow.scheduled_shift;
        const scheduledSelect = document.getElementById('scheduled-shift');
        if (scheduledSelect)
            scheduledSelect.value = scheduledShift;
    }

    renderDashboard();
    renderRecentLeaves();
    renderRecentLogs();
    renderAttendanceBoard();
}

function getBaseTeam(staff) {
    const team = staff.team_code || staff.team || staff.base_team;
    if (typeof team === 'string' && /^[AB]$/i.test(team.trim()))
        return team.trim().toUpperCase();

    const shift = String(staff.shift || '').trim().toUpperCase();
    return shift === 'B' ? 'B' : 'A';
}

function getTeamStaff(teamCode) {
    return sortStaffCustom(allStaff.filter((staff) => getBaseTeam(staff) === teamCode));
}

function isNormalShiftPreset(staff) {
    const name = String(staff.name || '')
        .toUpperCase()
        .replace(/[^A-Z ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    return NORMAL_SHIFT_PRESET.some((preset) => name.includes(preset));
}

window.toggleAttendancePresent = function (staffNo, checked) {
    staffNo = Number(staffNo);
    if (checked) {
        presentSet.add(staffNo);
        normalShiftSet.delete(staffNo);
    }
    else {
        presentSet.delete(staffNo);
    }
    renderAttendanceBoard();
};

window.toggleNormalShift = function (staffNo, checked) {
    staffNo = Number(staffNo);
    if (checked) {
        presentSet.delete(staffNo);
        normalShiftSet.add(staffNo);
    }
    else {
        normalShiftSet.delete(staffNo);
    }
    renderAttendanceBoard();
};

window.openAttendanceEditModal = function () {
    const teamStaff = getTeamStaff(attendanceTeam);
    const leaveNos = new Set(dayLeaves.map((leave) => Number(leave.staff_no)));

    teamStaff.forEach((staff) => {
        const staffNo = Number(staff.staff_no);
        const existing = attendanceRows.find((row) => Number(row.staff_no) === staffNo);

        if (existing) {
            if (existing.actual_shift === 'NORMAL') {
                normalShiftSet.add(staffNo);
                presentSet.delete(staffNo);
            }
            else if (existing.status === 'PRESENT') {
                presentSet.add(staffNo);
                normalShiftSet.delete(staffNo);
            }
            else {
                presentSet.delete(staffNo);
                normalShiftSet.delete(staffNo);
            }
        }
        else if (!leaveNos.has(staffNo)) {
            if (scheduledShift === 'NIGHT' && isNormalShiftPreset(staff)) {
                normalShiftSet.add(staffNo);
                presentSet.delete(staffNo);
            }
            else if (scheduledShift === 'DAY' && isNormalShiftPreset(staff)) {
                normalShiftSet.add(staffNo);
                presentSet.delete(staffNo);
            }
            else {
                presentSet.add(staffNo);
                normalShiftSet.delete(staffNo);
            }
        }
        else {
            presentSet.delete(staffNo);
            normalShiftSet.delete(staffNo);
        }
    });

    const summary = document.getElementById('attendance-edit-summary');
    if (summary)
        summary.textContent = `${attendanceTeam} • ${scheduledShift} • ${document.getElementById('attendance-date')?.value || ''}`;

    renderAttendanceBoard();
    document.getElementById('attendance-edit-modal')?.classList.remove('hidden');
};

window.closeAttendanceEditModal = function () {
    document.getElementById('attendance-edit-modal')?.classList.add('hidden');
};

function renderAttendanceBoard() {
    const list = document.getElementById('attendance-staff-list');
    if (!list)
        return;

    const teamStaff = getTeamStaff(attendanceTeam);
    document.getElementById('attendance-team-count')?.replaceChildren();

    if (!teamStaff.length) {
        list.innerHTML = '<p class="text-xs text-slate-400 py-2 text-center">Tiada staf dalam Team ' + escHtml(attendanceTeam) + '.</p>';
        return;
    }

    list.innerHTML = teamStaff.map((staff) => {
        const staffNo = Number(staff.staff_no);
        const isPresent = presentSet.has(staffNo);
        const isNormal = normalShiftSet.has(staffNo);

        return '<div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-3">'
            + '<div class="min-w-0 flex-1"><p class="text-sm font-semibold text-white truncate">' + escHtml(staff.name) + '</p>'
            + '<p class="text-[11px] text-slate-400 truncate">' + escHtml(staff.department) + ' • ' + escHtml(staff.position) + '</p></div>'
            + '<div class="shrink-0 flex items-center gap-3">'
            + '<label class="flex items-center gap-1.5 text-[11px] text-slate-300"><input type="checkbox" ' + (isPresent ? 'checked' : '') + ' onchange="toggleAttendancePresent(' + staffNo + ', this.checked)" class="w-4 h-4 accent-emerald-500" /><span>' + escHtml(t('present')) + '</span></label>'
            + '<label class="flex items-center gap-1.5 text-[11px] ' + (isNormal ? 'text-sky-300' : 'text-slate-300') + '"><input type="checkbox" ' + (isNormal ? 'checked' : '') + ' onchange="toggleNormalShift(' + staffNo + ', this.checked)" class="w-4 h-4 accent-sky-500" /><span>' + escHtml(t('normalShift')) + '</span></label>'
            + '</div></div>';
    }).join('');
}

window.saveAttendanceBatch = async function () {
    if (!supabaseClient)
        return;

    const button = document.getElementById('save-attendance-btn');
    const attendanceDate = document.getElementById('attendance-date')?.value;

    if (!attendanceDate) {
        alert(t('selectDate'));
        return;
    }

    const teamStaff = getTeamStaff(attendanceTeam);
    if (!teamStaff.length) {
        alert('Tiada staf dalam Team ' + attendanceTeam + '.');
        return;
    }

    const leaveStaffNos = new Set(dayLeaves.map((leave) => Number(leave.staff_no)).filter((staffNo) => getTeamStaff(attendanceTeam).some((staff) => Number(staff.staff_no) === staffNo)));

    const payload = teamStaff.map((staff) => {
        const staffNo = Number(staff.staff_no);
        const isLeave = leaveStaffNos.has(staffNo);
        const isNormal = !isLeave && scheduledShift === 'DAY' && normalShiftSet.has(staffNo);
        const isPresent = !isLeave && (presentSet.has(staffNo) || (scheduledShift === 'DAY' && isNormal));

        return {
            attendance_date: attendanceDate,
            staff_no: staffNo,
            team_code: getBaseTeam(staff),
            scheduled_shift: scheduledShift,
            actual_shift: normalShiftSet.has(staffNo) && scheduledShift === 'NIGHT' ? 'NORMAL' : (isNormal ? 'NORMAL' : scheduledShift),
            status: (scheduledShift === 'NIGHT' && normalShiftSet.has(staffNo)) ? 'PRESENT' : (isPresent ? 'PRESENT' : 'ABSENT'),
            shift_note: isNormal ? 'Join Normal Shift (siang)' : null
        };
    });

    button.disabled = true;
    button.textContent = currentLanguage === 'en' ? 'Saving attendance...' : 'Sedang menyimpan kehadiran...';

    const { error } = await supabaseClient
        .from('attendance_records')
        .upsert(payload, { onConflict: 'attendance_date,staff_no' });

    button.disabled = false;
    button.textContent = t('saveAttendance');

    if (error) {
        alert(t('saveError') + ': ' + error.message);
        return;
    }

    await loadDayRecords();
    closeAttendanceEditModal();
    alert(t('savedAttendance'));
};
function renderAttachmentStatus(url, name, recordId, isLeave = true) { if (url)
    return `<button type="button" onclick="openAttachmentModal('${escHtml(url)}', '${escHtml(name || 'Lampiran')}')" class="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-300 bg-blue-500/15 border border-blue-500/30 px-2.5 py-1 rounded-lg">📎 Lihat Lampiran</button>`; return isLeave ? `<button type="button" onclick="openEditLeaveModal('${escHtml(recordId)}')" class="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-amber-300/90 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded-lg">+ Tambah Dokumen</button>` : ''; }
function renderDashboard() {
    const teamStaff = getTeamStaff(attendanceTeam);
    const teamNos = new Set(teamStaff.map((staff) => Number(staff.staff_no)));
    const leaves = dayLeaves.filter((leave) => teamNos.has(Number(leave.staff_no)));
    const leaveMap = new Map(leaves.map((leave) => [Number(leave.staff_no), leave]));
    const counts = { MC: 0, EL: 0, AL: 0, UL: 0 };

    leaves.forEach((leave) => {
        if (counts[leave.leave_type] !== undefined)
            counts[leave.leave_type]++;
    });

    const scheduledStaff = scheduledShift === 'NIGHT'
        ? teamStaff.filter((staff) => !normalShiftSet.has(Number(staff.staff_no)))
        : teamStaff;
    const presentStaff = scheduledStaff.filter((staff) => {
        const staffNo = Number(staff.staff_no);
        const isPresent = scheduledShift === 'DAY'
            ? (presentSet.has(staffNo) || normalShiftSet.has(staffNo))
            : presentSet.has(staffNo);
        return isPresent && !leaveMap.has(staffNo);
    });
    const planned = scheduledStaff.length;
    const present = presentStaff.length;

    document.getElementById('stat-present').textContent = present;
    document.getElementById('stat-total').textContent = `/ ${planned} ${t('staff')}`;
    document.getElementById('stat-mc').textContent = counts.MC;
    document.getElementById('stat-el').textContent = counts.EL;
    document.getElementById('stat-al').textContent = counts.AL;
    document.getElementById('stat-ul').textContent = counts.UL;

    const listEl = document.getElementById('dash-leave-list');
    if (!leaves.length) {
    listEl.innerHTML = `<p class="text-xs text-slate-400">${escHtml(currentLanguage === 'en' ? 'All staff present (no leave/MC records for this date).' : 'Semua staf hadir (tiada rekod cuti/MC pada tarikh ini).')}</p>`;
    return;
    }

    listEl.innerHTML = leaves.map((leave) => {
        const meta = LEAVE_LABELS[leave.leave_type] || { cls: 'bg-slate-800 text-slate-300 border-slate-700' };
        return `<div class="flex items-start justify-between bg-slate-950 border border-slate-800 rounded-xl p-3 gap-2.5"><div class="min-w-0 flex-1"><div class="flex items-center gap-2 flex-wrap"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md border ${meta.cls}">${escHtml(leave.leave_type)}</span><p class="text-sm font-semibold text-white truncate">${escHtml(leave.staff_masterlist?.name || '-')}</p></div><p class="text-[11px] text-slate-400 mt-1">${escHtml(leave.staff_masterlist?.department || '-')}${leave.notes ? ' • ' + escHtml(leave.notes) : ''}</p>${renderAttachmentStatus(leave.attachment_url, leave.attachment_name, leave.id, true)}</div><div class="shrink-0 flex items-center gap-1.5"><button type="button" onclick="openEditLeaveModal('${leave.id}')" class="text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg transition">Edit</button></div></div>`;
    }).join('');
}
function renderRecentLeaves() {
    const el = document.getElementById('recent-leaves-list');
    if (!el)
        return;

    const teamNos = new Set(getTeamStaff(attendanceTeam).map((staff) => Number(staff.staff_no)));
    const fl = dayLeaves.filter((leave) => teamNos.has(Number(leave.staff_no)));

    if (!fl.length) {
    el.innerHTML = `<p class="text-xs text-slate-400">${escHtml(t('noLeaveToday'))}</p>`;
    return;
    }

    el.innerHTML = fl.map((leave) => {
        const meta = LEAVE_LABELS[leave.leave_type] || { cls: 'bg-blue-600/20 text-blue-300 border-blue-500/30' };
        return `<div class="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-2.5"><div class="min-w-0 flex-1"><div class="flex items-center gap-2"><span class="text-[10px] font-bold px-2 py-0.5 rounded border ${meta.cls}">${escHtml(leave.leave_type)}</span><span class="text-[11px] text-slate-400">${escHtml(leave.leave_date)}</span></div><p class="text-sm font-semibold text-white mt-1 truncate">${escHtml(leave.staff_masterlist?.name || '-')}</p><p class="text-[11px] text-slate-400">${escHtml(leave.staff_masterlist?.department || '-')}${leave.notes ? ' • ' + escHtml(leave.notes) : ''}</p>${renderAttachmentStatus(leave.attachment_url, leave.attachment_name, leave.id, true)}</div><div class="shrink-0 flex items-center gap-1.5"><button type="button" onclick="openEditLeaveModal('${leave.id}')" class="text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg transition">Edit</button><button type="button" onclick="deleteLeave('${leave.id}')" class="text-xs font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 rounded-lg transition">Padam</button></div></div>`;
    }).join('');
}
function renderRecentLogs() { const el = document.getElementById('recent-logs-list'), nos = new Set(getFilteredStaff().map(s => s.staff_no)), fl = dayLogs.filter(l => !l.staff_no || nos.has(l.staff_no)); if (!fl.length) {
    el.innerHTML = `<p class="text-xs text-slate-400">${escHtml(t('noSvToday'))}</p>`;
    return;
} el.innerHTML = fl.map(l => `<div class="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-2.5"><div class="min-w-0 flex-1"><div class="flex items-center gap-2"><span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">${escHtml(l.category)}</span><span class="text-[11px] text-slate-400">${escHtml(l.log_date)}</span></div><p class="text-sm font-semibold text-white mt-1 truncate">${escHtml(l.staff_masterlist?.name || 'Catatan Umum')}</p><p class="text-[11px] text-slate-300 mt-0.5">${escHtml(l.notes || '-')}</p>${renderAttachmentStatus(l.attachment_url, l.attachment_name, l.id, false)}</div><div class="shrink-0 flex items-center gap-1.5"><button type="button" onclick="openEditLogModal('${l.id}')" class="text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg transition">Edit</button><button type="button" onclick="deleteSvLog('${l.id}')" class="text-xs font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 rounded-lg transition">Padam</button></div></div>`).join(''); }
function renderStaffList() { const q = document.getElementById('staff-search').value.trim().toLowerCase(), list = getFilteredStaff().filter(s => s.name.toLowerCase().includes(q) || s.department.toLowerCase().includes(q) || s.position.toLowerCase().includes(q)); document.getElementById('staff-count-label').textContent = list.length; document.getElementById('staff-list-container').innerHTML = list.map(s => { const r = getStaffRoleRank(s), badge = r === 1 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">SV</span>` : r === 2 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">LEADER</span>` : ''; return `<div class="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-2"><div class="min-w-0 flex-1"><div class="flex items-center gap-1.5"><p class="text-sm font-semibold text-white truncate">${escHtml(s.name)}</p>${badge}</div><p class="text-[11px] text-slate-400 mt-0.5 truncate">${escHtml(s.department)} • ${escHtml(s.position)}</p></div><div class="shrink-0 flex items-center gap-1.5"><span class="text-[10px] font-semibold px-2 py-1 rounded-lg bg-slate-800 text-blue-300">Shift ${escHtml(s.shift)}</span><button type="button" onclick="openEditStaffModal(${s.staff_no})" class="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200">Edit</button></div></div>`; }).join(''); }
function setupFilePickers(prefix, onSelect) { ['cam', 'gal', 'doc'].forEach(k => { const inp = document.getElementById(`${prefix}-${k}-input`); if (inp)
    inp.addEventListener('change', (e) => { if (e.target.files && e.target.files[0])
        onSelect(e.target.files[0]); }); }); }
function renderSelectedFilePreview(previewId, file, clearFnName) { const box = document.getElementById(previewId); if (!box)
    return; if (!file) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
} const sizeKB = Math.max(1, Math.round(file.size / 1024)), thumb = (file.type && file.type.startsWith('image/')) ? `<img src="${URL.createObjectURL(file)}" class="w-10 h-10 shrink-0 rounded-lg object-cover border border-slate-700" />` : `<div class="w-10 h-10 shrink-0 rounded-lg bg-slate-800 flex items-center justify-center text-lg">📄</div>`; box.classList.remove('hidden'); box.innerHTML = `<div class="flex items-center gap-2.5 min-w-0 flex-1">${thumb}<div class="min-w-0 flex-1"><p class="text-xs font-medium text-white truncate">${escHtml(file.name)}</p><p class="text-[10px] text-slate-400">${sizeKB} KB • Sedia dimuat naik</p></div></div><button type="button" onclick="${clearFnName}()" class="shrink-0 text-xs text-rose-400 px-2 py-1">✕</button>`; }
function resetFileInputs(prefix) { ['cam', 'gal', 'doc'].forEach(k => { const el = document.getElementById(`${prefix}-${k}-input`); if (el)
    el.value = ''; }); }
window.clearLeaveFile = function () { selectedLeaveFile = null; resetFileInputs('leave'); renderSelectedFilePreview('leave-file-preview', null, 'clearLeaveFile'); };
window.clearLogFile = function () { selectedLogFile = null; resetFileInputs('log'); renderSelectedFilePreview('log-file-preview', null, 'clearLogFile'); };
window.clearEditLeaveFile = function () { selectedEditLeaveFile = null; resetFileInputs('edit-leave'); renderSelectedFilePreview('edit-leave-file-preview', null, 'clearEditLeaveFile'); };
window.clearEditLogFile = function () { selectedEditLogFile = null; resetFileInputs('edit-log'); renderSelectedFilePreview('edit-log-file-preview', null, 'clearEditLogFile'); };
setupFilePickers('leave', (f) => { selectedLeaveFile = f; renderSelectedFilePreview('leave-file-preview', f, 'clearLeaveFile'); });

const leaveUploadInput = document.getElementById('leave-upload-input');
if (leaveUploadInput) {
    leaveUploadInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            selectedLeaveFile = e.target.files[0];
            renderSelectedFilePreview('leave-file-preview', selectedLeaveFile, 'clearLeaveFile');
        }
    });
}
setupFilePickers('log', (f) => { selectedLogFile = f; renderSelectedFilePreview('log-file-preview', f, 'clearLogFile'); });
setupFilePickers('edit-leave', (f) => { selectedEditLeaveFile = f; renderSelectedFilePreview('edit-leave-file-preview', f, 'clearEditLeaveFile'); });

const editLeaveUploadInput = document.getElementById('edit-leave-upload-input');
if (editLeaveUploadInput) {
    editLeaveUploadInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            selectedEditLeaveFile = e.target.files[0];
            renderSelectedFilePreview('edit-leave-file-preview', selectedEditLeaveFile, 'clearEditLeaveFile');
        }
    });
}
setupFilePickers('edit-log', (f) => { selectedEditLogFile = f; renderSelectedFilePreview('edit-log-file-preview', f, 'clearEditLogFile'); });
async function compressImageIfNeeded(file) { if (!file.type || !file.type.startsWith('image/') || file.size <= 350 * 1024)
    return file; return new Promise((resolve) => { const img = new Image(), objUrl = URL.createObjectURL(file); img.onload = () => { URL.revokeObjectURL(objUrl); const maxDim = 1300; let w = img.width, h = img.height; if (w > maxDim || h > maxDim) {
    if (w > h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
    }
    else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
    }
} const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; canvas.getContext('2d').drawImage(img, 0, 0, w, h); canvas.toBlob((blob) => blob ? resolve(new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })) : resolve(file), 'image/jpeg', 0.8); }; img.onerror = () => { URL.revokeObjectURL(objUrl); resolve(file); }; img.src = objUrl; }); }
async function uploadFileToSupabase(file, folder) { const processed = await compressImageIfNeeded(file), filePath = `${folder}/${Date.now()}_${processed.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`; const { error } = await supabaseClient.storage.from('sv-documents').upload(filePath, processed, { upsert: false }); if (error)
    throw new Error('Gagal muat naik dokumen (' + error.message + ').'); const { data } = supabaseClient.storage.from('sv-documents').getPublicUrl(filePath); return { url: data.publicUrl, name: processed.name }; }
window.openAttachmentModal = function (url, name) { document.getElementById('attachment-modal-title').textContent = name || 'Lampiran Dokumen'; document.getElementById('attachment-modal-open').href = url; const body = document.getElementById('attachment-modal-body'); body.innerHTML = /\.(pdf|doc|docx)(\?|$)/i.test(url) ? `<div class="text-center py-8 space-y-2"><div class="text-4xl">📄</div><p class="text-xs text-slate-300">${escHtml(name)}</p><p class="text-[11px] text-slate-400">Tekan butang biru di bawah untuk buka dokumen penuh.</p></div>` : `<img src="${escHtml(url)}" alt="Lampiran" class="max-h-[60vh] w-auto rounded-xl object-contain" />`; document.getElementById('attachment-modal').classList.remove('hidden'); };
window.closeAttachmentModal = function () { document.getElementById('attachment-modal').classList.add('hidden'); };
window.openEditLeaveModal = function (leaveId) { const rec = dayLeaves.find(l => l.id === leaveId); if (!rec)
    return; closeSummaryModal(); document.getElementById('edit-leave-id').value = rec.id; document.getElementById('edit-leave-date').value = rec.leave_date; document.getElementById('edit-leave-type').value = rec.leave_type; document.getElementById('edit-leave-staff').value = String(rec.staff_no); document.getElementById('edit-leave-notes').value = rec.notes || ''; shouldRemoveLeaveAttachment = false; window.clearEditLeaveFile(); const wrap = document.getElementById('edit-leave-existing-wrap'); if (rec.attachment_url) {
    wrap.classList.remove('hidden');
    document.getElementById('edit-leave-existing-name').textContent = rec.attachment_name || 'Lampiran Dokumen';
    document.getElementById('edit-leave-view-existing').onclick = () => openAttachmentModal(rec.attachment_url, rec.attachment_name || 'Lampiran');
}
else {
    wrap.classList.add('hidden');
} document.getElementById('edit-leave-modal').classList.remove('hidden'); };
window.closeEditLeaveModal = function () { document.getElementById('edit-leave-modal').classList.add('hidden'); };
window.removeExistingLeaveAttachment = function () { shouldRemoveLeaveAttachment = true; document.getElementById('edit-leave-existing-wrap').classList.add('hidden'); };
window.deleteLeaveFromEditModal = async function () { const id = document.getElementById('edit-leave-id').value; if (!id || !confirm('Padam rekod cuti staf ini?'))
    return; const { error } = await supabaseClient.from('leave_records').delete().eq('id', id); if (error)
    alert('Gagal padam rekod: ' + error.message);
else {
    closeEditLeaveModal();
    await loadDayRecords();
} };
document.getElementById('edit-leave-form').addEventListener('submit', async (e) => { e.preventDefault(); const leaveId = document.getElementById('edit-leave-id').value, staffNo = parseInt(document.getElementById('edit-leave-staff').value, 10); if (!leaveId || !staffNo)
    return; const btn = document.getElementById('edit-leave-submit-btn'); btn.disabled = true; btn.textContent = 'Sedang mengemaskini...'; try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const payload = { user_id: user.id, staff_no: staffNo, leave_date: document.getElementById('edit-leave-date').value, leave_type: document.getElementById('edit-leave-type').value, notes: document.getElementById('edit-leave-notes').value.trim() };
    if (selectedEditLeaveFile) {
        btn.textContent = 'Memuat naik dokumen...';
        const up = await uploadFileToSupabase(selectedEditLeaveFile, 'leaves');
        payload.attachment_url = up.url;
        payload.attachment_name = up.name;
    }
    else if (shouldRemoveLeaveAttachment) {
        payload.attachment_url = null;
        payload.attachment_name = null;
    }
    const { error } = await supabaseClient.from('leave_records').update(payload).eq('id', leaveId);
    if (error)
        alert(error.code === '23505' ? 'Staf ini sudah mempunyai rekod cuti lain pada tarikh tersebut!' : 'Gagal kemaskini: ' + error.message);
    else {
        window.clearEditLeaveFile();
        closeEditLeaveModal();
        document.getElementById('dash-date').value = payload.leave_date;
        document.getElementById('attendance-date').value = payload.leave_date;
        await loadDayRecords();
        alert('Rekod cuti berjaya dikemaskini!');
    }
}
catch (err) {
    alert(err.message);
}
finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Perubahan';
} });
window.openEditLogModal = function (logId) { const rec = dayLogs.find(l => l.id === logId); if (!rec)
    return; document.getElementById('edit-log-id').value = rec.id; document.getElementById('edit-log-staff').value = rec.staff_no ? String(rec.staff_no) : ''; document.getElementById('edit-log-category').value = rec.category || 'Lain-lain'; document.getElementById('edit-log-notes').value = rec.notes || ''; shouldRemoveLogAttachment = false; window.clearEditLogFile(); const wrap = document.getElementById('edit-log-existing-wrap'); if (rec.attachment_url) {
    wrap.classList.remove('hidden');
    document.getElementById('edit-log-existing-name').textContent = rec.attachment_name || 'Lampiran Bukti';
    document.getElementById('edit-log-view-existing').onclick = () => openAttachmentModal(rec.attachment_url, rec.attachment_name || 'Lampiran Bukti');
}
else {
    wrap.classList.add('hidden');
} document.getElementById('edit-log-modal').classList.remove('hidden'); };
window.closeEditLogModal = function () { document.getElementById('edit-log-modal').classList.add('hidden'); };
window.removeExistingLogAttachment = function () { shouldRemoveLogAttachment = true; document.getElementById('edit-log-existing-wrap').classList.add('hidden'); };
document.getElementById('edit-log-form').addEventListener('submit', async (e) => { e.preventDefault(); const logId = document.getElementById('edit-log-id').value; if (!logId)
    return; const btn = document.getElementById('edit-log-submit-btn'); btn.disabled = true; btn.textContent = 'Sedang mengemaskini...'; try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const sv = document.getElementById('edit-log-staff').value, payload = { user_id: user.id, staff_no: sv ? parseInt(sv, 10) : null, category: document.getElementById('edit-log-category').value, notes: document.getElementById('edit-log-notes').value.trim() };
    if (selectedEditLogFile) {
        btn.textContent = 'Memuat naik lampiran...';
        const up = await uploadFileToSupabase(selectedEditLogFile, 'logs');
        payload.attachment_url = up.url;
        payload.attachment_name = up.name;
    }
    else if (shouldRemoveLogAttachment) {
        payload.attachment_url = null;
        payload.attachment_name = null;
    }
    const { error } = await supabaseClient.from('supervisor_logs').update(payload).eq('id', logId);
    if (error)
        alert('Gagal kemaskini catatan: ' + error.message);
    else {
        window.clearEditLogFile();
        closeEditLogModal();
        await loadDayRecords();
        alert('Catatan SV berjaya dikemaskini!');
    }
}
catch (err) {
    alert(err.message);
}
finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Perubahan';
} });
const MONTHS_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const DEPT_ORDER_PRIORITY = ['LEADER', 'SUPERVISOR', 'TRAFFIC CONTROL', 'PROCESS CONTROL', 'SPS', 'SPS - FRONT LINE', 'SPS TRIM / SPS DOOR', 'SPS E22H', 'SPS - RECEIVING', 'SPS - N2', 'SPS - N5', 'LINE PETROL', 'TENT TF2', 'TENT TF1', 'DIRECT SUPPLY', 'RACK REPAIR', 'ORDERING ADMIN', 'ADMIN', 'FORKLIFT', 'RECEIVING'];
function formatReportDate(ymd) {
    if (!ymd)
        return '';

    const p = ymd.split('-').map(Number);
    if (p.length !== 3)
        return ymd;

    const date = new Date(p[0], p[1] - 1, p[2]);
    const weekdays = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    return `${p[2]} ${MONTHS_EN[p[1] - 1] || ''} ${p[0]} (${weekdays[date.getDay()]})`;
}
function generateWhatsAppReportText() {
    const selectedDate = document.getElementById('attendance-date')?.value
        || document.getElementById('dash-date')?.value;
    const mergeSps = document.getElementById('wa-merge-sps')?.checked;
    const teamCode = attendanceTeam;
    const shiftName = scheduledShift;
    const shiftStaff = getTeamStaff(teamCode);
    const leaveMap = new Map();

    dayLeaves.forEach((leave) => leaveMap.set(Number(leave.staff_no), leave));

    const leaveLabels = {
        MC: 'CS',
        AL: 'CT',
        EL: 'CK',
        UL: 'CTG'
    };

    const leaveCounts = { MC: 0, AL: 0, EL: 0, UL: 0 };
    dayLeaves.forEach((leave) => {
        const staff = allStaff.find((item) => Number(item.staff_no) === Number(leave.staff_no));
        if (staff && getBaseTeam(staff) === teamCode && leaveCounts[leave.leave_type] !== undefined)
            leaveCounts[leave.leave_type]++;
    });

    const plannedStaff = shiftName === 'NIGHT'
        ? shiftStaff.filter((staff) => !normalShiftSet.has(Number(staff.staff_no)))
        : shiftStaff;
    const planned = plannedStaff.length;
    const actualStaff = plannedStaff.filter((staff) => {
        const staffNo = Number(staff.staff_no);
        const isPresent = shiftName === 'DAY'
            ? (presentSet.has(staffNo) || normalShiftSet.has(staffNo))
            : presentSet.has(staffNo);
        return isPresent && !leaveMap.has(staffNo);
    });
    const actual = actualStaff.length;
    const attendanceRate = planned ? Math.round((actual / planned) * 100) : 0;

    const manpowerGap = Math.max(0, planned - actual);
    const lines = [
        '*GOODWILL SQUARE MALAYSIA (GSM)*',
        '',
        '*DAILY ATTENDANCE REPORT*',
        '',
        'PROJECT: PONSB TGM (TF2)',
        `DATE: ${formatReportDate(selectedDate)}`,
        `SHIFT: TEAM ${teamCode} — ${shiftName} SHIFT`,
        '',
        '*ATTENDANCE SUMMARY*',
        `• Planned HC: ${planned}`,
        `• Present HC: ${actual}`,
        `• Manpower Gap: ${manpowerGap}`,
        `• Attendance Rate: ${attendanceRate}%`
    ];

    Object.keys(leaveCounts).forEach((type) => {
        if (leaveCounts[type] > 0)
            lines.push(`• Leave ${leaveLabels[type]}: ${leaveCounts[type]}`);
    });

    lines.push('');

    const regularStaff = actualStaff;
    const normalStaff = shiftName === 'DAY'
        ? shiftStaff.filter((staff) => normalShiftSet.has(Number(staff.staff_no)))
        : [];

    function appendDepartmentSection(members, useScheduledShiftOnly = false) {
        const groups = new Map();

        members.forEach((staff) => {
            let department = (staff.department || 'LAIN-LAIN').trim().toUpperCase();
            if (mergeSps && department.startsWith('SPS'))
                department = 'SPS';
            if (!groups.has(department))
                groups.set(department, []);
            groups.get(department).push(staff);
        });

        const deptKeys = [...groups.keys()].sort((a, b) => {
            const iA = DEPT_ORDER_PRIORITY.indexOf(a), iB = DEPT_ORDER_PRIORITY.indexOf(b);
            if (iA !== -1 && iB !== -1)
                return iA - iB;
            if (iA !== -1)
                return -1;
            if (iB !== -1)
                return 1;
            return a.localeCompare(b);
        });

        deptKeys.forEach((department) => {
            const departmentMembers = sortStaffCustom(groups.get(department));
            const departmentPresent = departmentMembers.filter((staff) => {
                const staffNo = Number(staff.staff_no);
                return presentSet.has(staffNo) && !leaveMap.has(staffNo);
            }).length;

            lines.push(`*${department} (${departmentPresent}/${departmentMembers.length})*`);

            departmentMembers.forEach((staff) => {
                const leave = leaveMap.get(Number(staff.staff_no));
                if (leave)
                    lines.push(`• ${staff.name} ❌ ${leaveLabels[leave.leave_type] || 'CUTI'}`);
                else if (!presentSet.has(Number(staff.staff_no)))
                    lines.push(`• ${staff.name} ❌ ABSENT`);
                else
                    lines.push(`• ${staff.name} ✅`);
            });

            lines.push('');
        });
    }

    appendDepartmentSection(plannedStaff, true);

    if (shiftName === 'DAY' && normalStaff.length) {
        lines.push(`*NORMAL SHIFT (DAY) (${normalStaff.length}/${normalStaff.length})*`);
        normalStaff.forEach((staff) => lines.push(`• ${staff.name} ✅`));
        lines.push('');
    }

    lines.push(`*TOTAL MANPOWER: ${actual}/${planned}*`);

    return lines.join('\n');
}
window.sendAttendanceToWhatsApp = function () { window.location.href = 'https://wa.me/?text=' + encodeURIComponent(generateWhatsAppReportText()); };
window.openWhatsAppPreview = function () { document.getElementById('wa-preview-text').textContent = generateWhatsAppReportText(); document.getElementById('wa-preview-modal').classList.remove('hidden'); };
window.closeWhatsAppPreview = function () { document.getElementById('wa-preview-modal').classList.add('hidden'); };
window.copyWhatsAppText = async function () { try {
    await navigator.clipboard.writeText(generateWhatsAppReportText());
    alert('Teks laporan berjaya disalin!');
}
catch (e) {
    alert('Gagal salin automatik, sila salin dari kotak preview.');
} };
window.openSummaryModal = function (type) { const shiftStaff = getTeamStaff(attendanceTeam), nos = new Set(shiftStaff.map(s => s.staff_no)), fl = dayLeaves.filter(l => nos.has(l.staff_no)), absentNos = new Set(fl.map(l => l.staff_no)), titleEl = document.getElementById('modal-title'), bodyEl = document.getElementById('modal-body'); if (type === 'PRESENT') {
    const ps = shiftStaff.filter(s => !normalShiftSet.has(s.staff_no) && presentSet.has(s.staff_no) && !absentNos.has(s.staff_no));
    titleEl.textContent = `Hadir / Masuk Kerja (${ps.length})`;
    bodyEl.innerHTML = ps.map(s => `<div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-center gap-2"><div class="min-w-0 flex-1"><p class="text-sm font-medium text-white truncate">${escHtml(s.name)}</p><p class="text-[11px] text-slate-400 truncate">${escHtml(s.department)}</p></div><span class="shrink-0 text-[10px] text-emerald-400 font-semibold">HADIR</span></div>`).join('');
}
else {
    const items = fl.filter(l => l.leave_type === type), meta = LEAVE_LABELS[type];
    titleEl.textContent = `${meta.label} (${items.length})`;
    bodyEl.innerHTML = !items.length ? `<p class="text-xs text-slate-400 py-4 text-center">Tiada staf direkodkan dalam kategori ${type} pada tarikh ini.</p>` : items.map(l => `<div class="bg-slate-950 border border-slate-800 rounded-xl p-3 flex justify-between items-start gap-2.5"><div class="min-w-0 flex-1"><div class="flex items-center gap-2"><span class="text-[10px] font-bold px-2 py-0.5 rounded border ${meta.cls}">${escHtml(type)}</span><p class="text-sm font-medium text-white truncate">${escHtml(l.staff_masterlist?.name || '-')}</p></div><p class="text-[11px] text-slate-400 mt-1">${escHtml(l.staff_masterlist?.department || '-')}${l.notes ? ' • ' + escHtml(l.notes) : ''}</p>${renderAttachmentStatus(l.attachment_url, l.attachment_name, l.id, true)}</div><button type="button" onclick="openEditLeaveModal('${l.id}')" class="shrink-0 text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1.5 rounded-lg">Edit</button></div>`).join('');
} document.getElementById('detail-modal').classList.remove('hidden'); };
window.closeSummaryModal = function () { document.getElementById('detail-modal').classList.add('hidden'); };
const deptSelectEl = document.getElementById('new-staff-dept'), posSelectEl = document.getElementById('new-staff-pos');
deptSelectEl.addEventListener('change', () => { const n = deptSelectEl.value === '__NEW__'; document.getElementById('custom-dept-wrap').classList.toggle('hidden', !n); if (n)
    document.getElementById('custom-dept-input').focus(); });
posSelectEl.addEventListener('change', () => { const n = posSelectEl.value === '__NEW__'; document.getElementById('custom-pos-wrap').classList.toggle('hidden', !n); if (n)
    document.getElementById('custom-pos-input').focus(); });
window.triggerNewDeptOption = function () { deptSelectEl.value = '__NEW__'; document.getElementById('custom-dept-wrap').classList.remove('hidden'); document.getElementById('custom-dept-input').focus(); };
window.triggerNewPosOption = function () { posSelectEl.value = '__NEW__'; document.getElementById('custom-pos-wrap').classList.remove('hidden'); document.getElementById('custom-pos-input').focus(); };
window.openAddStaffModal = function () { document.getElementById('staff-modal-title').textContent = 'Tambah Staf Baru'; document.getElementById('edit-staff-no').value = ''; document.getElementById('add-staff-form').reset(); document.getElementById('custom-dept-wrap').classList.add('hidden'); document.getElementById('custom-pos-wrap').classList.add('hidden'); document.getElementById('btn-delete-staff').classList.add('hidden'); populateDeptAndPosDropdowns('SPS - FRONT LINE', 'OPERATOR'); document.getElementById('new-staff-team').value = attendanceTeam; document.getElementById('new-staff-shift').value = currentShift === 'B' ? 'B' : 'A'; document.getElementById('add-staff-modal').classList.remove('hidden'); };
window.openEditStaffModal = function (staffNo) { const s = allStaff.find(x => x.staff_no === staffNo); if (!s)
    return; document.getElementById('staff-modal-title').textContent = 'Kemaskini Maklumat Staf'; document.getElementById('edit-staff-no').value = String(s.staff_no); document.getElementById('new-staff-name').value = s.name || ''; document.getElementById('new-staff-gender').value = s.gender || 'M'; document.getElementById('new-staff-team').value = getBaseTeam(s); document.getElementById('new-staff-shift').value = s.shift || 'A'; document.getElementById('custom-dept-wrap').classList.add('hidden'); document.getElementById('custom-pos-wrap').classList.add('hidden'); document.getElementById('custom-dept-input').value = ''; document.getElementById('custom-pos-input').value = ''; populateDeptAndPosDropdowns(s.department, s.position); document.getElementById('btn-delete-staff').classList.remove('hidden'); document.getElementById('add-staff-modal').classList.remove('hidden'); };
window.closeAddStaffModal = function () { document.getElementById('add-staff-modal').classList.add('hidden'); };
window.deleteStaffFromModal = async function () { const editNo = parseInt(document.getElementById('edit-staff-no').value, 10); if (!editNo || !confirm('Padam staf ini daripada Masterlist?'))
    return; const { error } = await supabaseClient.from('staff_masterlist').delete().eq('staff_no', editNo); if (error)
    alert('Gagal padam staf: ' + error.message);
else {
    closeAddStaffModal();
    await refreshAllData();
} };
async function saveStaffMasterlistRecord(payload, staffNo = null) {
    const teamFields = ['team_code', 'team', 'base_team'];
    let teamFieldIndex = 0;
    let savePayload = { ...payload };

    while (true) {
        const query = supabaseClient.from('staff_masterlist');
        const result = staffNo
            ? await query.update(savePayload).eq('staff_no', staffNo)
            : await query.insert([savePayload]);

        if (!result.error)
            return result;

        const missingTeamField = teamFields.find((field) =>
            result.error.message?.includes(`'${field}'`) && /column.*(not found|does not exist)|schema cache/i.test(result.error.message)
        );
        if (!missingTeamField)
            return result;

        if (teamFieldIndex < teamFields.length) {
            delete savePayload[teamFields[teamFieldIndex]];
            teamFieldIndex++;
        }
        else {
            savePayload.shift = payload.team_code;
            return staffNo
                ? await supabaseClient.from('staff_masterlist').update(savePayload).eq('staff_no', staffNo)
                : await supabaseClient.from('staff_masterlist').insert([savePayload]);
        }

        savePayload[teamFields[teamFieldIndex]] = payload.team_code;
    }
}
document.getElementById('add-staff-form').addEventListener('submit', async (e) => { e.preventDefault(); let dept = deptSelectEl.value; if (dept === '__NEW__') {
    dept = document.getElementById('custom-dept-input').value.trim().toUpperCase();
    if (!dept) {
        alert('Sila taip nama Department baru.');
        return;
    }
} let pos = posSelectEl.value; if (pos === '__NEW__') {
    pos = document.getElementById('custom-pos-input').value.trim().toUpperCase();
    if (!pos) {
        alert('Sila taip nama Position baru.');
        return;
    }
} const editNoVal = document.getElementById('edit-staff-no').value, payload = { name: document.getElementById('new-staff-name').value.trim().toUpperCase(), gender: document.getElementById('new-staff-gender').value, shift: document.getElementById('new-staff-shift').value, team_code: document.getElementById('new-staff-team').value, department: dept, position: pos }; if (editNoVal) {
    const { error } = await saveStaffMasterlistRecord(payload, parseInt(editNoVal, 10));
    if (error) {
        alert('Gagal kemaskini staf: ' + error.message);
        return;
    }
    closeAddStaffModal();
    await refreshAllData();
    alert(`Maklumat ${payload.name} berjaya dikemaskini!`);
}
else {
    const maxNo = allStaff.reduce((m, s) => Math.max(m, s.staff_no || 0), 0), ns = { staff_no: maxNo + 1, ...payload };
    const { error } = await saveStaffMasterlistRecord(ns);
    if (error) {
        alert('Gagal tambah staf: ' + error.message);
        return;
    }
    document.getElementById('add-staff-form').reset();
    closeAddStaffModal();
    await refreshAllData();
    alert(`${ns.name} berjaya ditambah ke Masterlist!`);
} });
document.getElementById('leave-form').addEventListener('submit', async (e) => { e.preventDefault(); const btn = document.getElementById('leave-submit-btn'), staffNo = parseInt(document.getElementById('leave-staff').value, 10); if (!staffNo)
    return; btn.disabled = true; btn.textContent = 'Sedang menyimpan...'; try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const payload = { user_id: user.id, staff_no: staffNo, leave_date: document.getElementById('leave-date').value, leave_type: document.getElementById('leave-type').value, notes: document.getElementById('leave-notes').value.trim() };
    if (selectedLeaveFile) {
        btn.textContent = 'Memuat naik lampiran...';
        const up = await uploadFileToSupabase(selectedLeaveFile, 'leaves');
        payload.attachment_url = up.url;
        payload.attachment_name = up.name;
    }
    let result = await supabaseClient
        .from('leave_records')
        .select('id')
        .eq('staff_no', staffNo)
        .eq('leave_date', payload.leave_date)
        .maybeSingle();

    let error;
    if (result.data?.id) {
        ({ error } = await supabaseClient
            .from('leave_records')
            .update(payload)
            .eq('id', result.data.id));
    }
    else {
        ({ error } = await supabaseClient
            .from('leave_records')
            .insert([payload]));
    }
    if (error)
        alert(error.code === '23505' ? 'Staf ini sudah ada rekod cuti pada tarikh tersebut! Sila tekan butang Edit pada rekod sedia ada.' : 'Ralat: ' + error.message);
    else {
        document.getElementById('leave-notes').value = '';
        document.getElementById('leave-staff').value = '';
        window.clearLeaveFile();
        document.getElementById('dash-date').value = payload.leave_date;
        document.getElementById('attendance-date').value = payload.leave_date;
        await loadDayRecords();
        alert((currentLanguage === 'en' ? 'Leave record saved for ' : 'Rekod cuti berjaya disimpan untuk ') + formatReportDate(payload.leave_date) + '.');
    }
}
catch (err) {
    alert(err.message);
}
finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Rekod Cuti / MC';
} });
document.getElementById('log-form').addEventListener('submit', async (e) => { e.preventDefault(); const btn = document.getElementById('log-submit-btn'); btn.disabled = true; btn.textContent = 'Sedang menyimpan...'; try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const sv = document.getElementById('log-staff').value, payload = { user_id: user.id, staff_no: sv ? parseInt(sv, 10) : null, log_date: document.getElementById('dash-date').value, category: document.getElementById('log-category').value, notes: document.getElementById('log-notes').value.trim() };
    if (selectedLogFile) {
        btn.textContent = 'Memuat naik lampiran...';
        const up = await uploadFileToSupabase(selectedLogFile, 'logs');
        payload.attachment_url = up.url;
        payload.attachment_name = up.name;
    }
    const { error } = await supabaseClient.from('supervisor_logs').insert([payload]);
    if (error)
        alert('Ralat: ' + error.message);
    else {
        document.getElementById('log-notes').value = '';
        window.clearLogFile();
        await loadDayRecords();
        alert('Catatan SV disimpan!');
    }
}
catch (err) {
    alert(err.message);
}
finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Catatan SV';
} });
window.deleteLeave = async function (id) { if (!confirm('Padam rekod cuti ini?'))
    return; await supabaseClient.from('leave_records').delete().eq('id', id); await loadDayRecords(); };
window.deleteSvLog = async function (id) { if (!confirm('Padam catatan SV ini?'))
    return; await supabaseClient.from('supervisor_logs').delete().eq('id', id); await loadDayRecords(); };
document.getElementById('global-shift').addEventListener('change', (e) => {
    currentShift = e.target.value;
    attendanceTeam = e.target.value;

    const teamSelect = document.getElementById('team-filter');
    if (teamSelect)
        teamSelect.value = attendanceTeam;
    currentShift = attendanceTeam;

    document.getElementById('header-shift-label').textContent = `Team ${attendanceTeam}`;

    populateStaffDropdowns();
    renderStaffList();
    renderDashboard();
    renderRecentLeaves();
    renderRecentLogs();
    renderAttendanceBoard();
    loadDayRecords();
});
document.getElementById('dash-date').addEventListener('change', (e) => {
    document.getElementById('leave-date').value = e.target.value;
    document.getElementById('attendance-date').value = e.target.value;
    loadDayRecords();
});
document.getElementById('attendance-date').addEventListener('change', (e) => {
    document.getElementById('dash-date').value = e.target.value;
    document.getElementById('leave-date').value = e.target.value;
    loadDayRecords();
});

document.getElementById('leave-date').addEventListener('change', (e) => {
    document.getElementById('dash-date').value = e.target.value;
    document.getElementById('attendance-date').value = e.target.value;
    loadDayRecords();
});
document.getElementById('team-filter').addEventListener('change', (e) => {
    attendanceTeam = e.target.value;
    currentShift = attendanceTeam;

    const headerTeam = document.getElementById('global-shift');
    if (headerTeam)
        headerTeam.value = attendanceTeam;

    document.getElementById('header-shift-label').textContent = `Team ${attendanceTeam}`;

    const savedTeamRow = attendanceRows.find((row) => {
        const staff = allStaff.find((item) => Number(item.staff_no) === Number(row.staff_no));
        return staff && getBaseTeam(staff) === attendanceTeam
            && ['DAY', 'NIGHT'].includes(row.scheduled_shift);
    });

    if (savedTeamRow) {
        scheduledShift = savedTeamRow.scheduled_shift;
        document.getElementById('scheduled-shift').value = scheduledShift;
    }

    renderAttendanceBoard();
    renderDashboard();
    renderRecentLeaves();
    loadDayRecords();
});
document.getElementById('scheduled-shift').addEventListener('change', (e) => {
    scheduledShift = e.target.value;

    if (scheduledShift === 'NIGHT') {
        const leaveStaffNos = new Set(dayLeaves.map((leave) => Number(leave.staff_no)));

        getTeamStaff(attendanceTeam).forEach((staff) => {
            const staffNo = Number(staff.staff_no);
            const existingRow = attendanceRows.find((row) => Number(row.staff_no) === staffNo);

            if ((!existingRow || existingRow.status !== 'ABSENT') && !leaveStaffNos.has(staffNo)) {
                if (isNormalShiftPreset(staff)) {
                    normalShiftSet.add(staffNo);
                    presentSet.delete(staffNo);
                }
                else {
                    presentSet.add(staffNo);
                }
            }
        });
    }

    renderAttendanceBoard();
    renderDashboard();
    renderRecentLeaves();
    loadDayRecords();
});
document.getElementById('edit-attendance-btn')?.addEventListener('click', window.openAttendanceEditModal);
document.getElementById('save-attendance-btn')?.addEventListener('click', window.saveAttendanceBatch);
document.getElementById('lang-ms').addEventListener('click', () => window.setLanguage('ms'));
document.getElementById('lang-en').addEventListener('click', () => window.setLanguage('en'));
applyLanguage();
document.getElementById('staff-search').addEventListener('input', renderStaffList);
const nowLocal = new Date(), todayStr = new Date(nowLocal.getTime() - nowLocal.getTimezoneOffset() * 60000).toISOString().split('T')[0];
document.getElementById('dash-date').value = todayStr;
document.getElementById('leave-date').value = todayStr;
document.getElementById('attendance-date').value = todayStr;
checkSession();
