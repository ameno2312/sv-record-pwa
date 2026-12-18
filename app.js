// === MASUKKAN KUNCI SUPABASE KAMU DI SINI ===
const SUPABASE_URL = 'https://vxyzqbafhvvvkifrowgq.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_4mv9LhfeVQCvUYnUtFNh7Q_WnfAg-Ps';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Elemen UI
const authSection = document.getElementById('auth-section');
const appSection = document.getElementById('app-section');
const userEmailSpan = document.getElementById('user-email');
const logsContainer = document.getElementById('logs-container');
const authMsg = document.getElementById('auth-msg');

// 1. Semak status login bila app dibuka
async function checkSession() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    authSection.classList.add('hidden');
    appSection.classList.remove('hidden');
    userEmailSpan.textContent = session.user.email;
    fetchLogs();
  } else {
    authSection.classList.remove('hidden');
    appSection.classList.add('hidden');
  }
}

// 2. Fungsi Sign In
document.getElementById('btn-login').addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  authMsg.textContent = 'Sedang log masuk...';
  
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    authMsg.textContent = 'Ralat: ' + error.message;
  } else {
    authMsg.textContent = '';
    checkSession();
  }
});

// 3. Fungsi Logout
document.getElementById('btn-logout').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
  checkSession();
});

// 4. Tambah Rekod Baru ke Supabase
document.getElementById('log-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;

  const newLog = {
    user_id: user.id,
    log_date: document.getElementById('log-date').value,
    category: document.getElementById('log-category').value,
    staff_name: document.getElementById('staff-name').value.trim(),
    department: document.getElementById('department').value,
    notes: document.getElementById('notes').value.trim()
  };

  const { error } = await supabaseClient.from('supervisor_logs').insert([newLog]);
  if (error) {
    alert('Gagal simpan: ' + error.message);
  } else {
    document.getElementById('log-form').reset();
    document.getElementById('log-date').valueAsDate = new Date();
    fetchLogs();
  }
});

// 5. Tarik & Papar Senarai Rekod
async function fetchLogs() {
  logsContainer.innerHTML = '<p class="text-sm text-slate-400">Memuatkan rekod...</p>';
  const { data, error } = await supabaseClient
    .from('supervisor_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    logsContainer.innerHTML = `<p class="text-sm text-red-400">Ralat: ${error.message}</p>`;
    return;
  }

  if (!data || data.length === 0) {
    logsContainer.innerHTML = '<p class="text-sm text-slate-400">Belum ada rekod disimpan.</p>';
    return;
  }

  logsContainer.innerHTML = data.map(log => `
    <div class="bg-slate-800 border border-slate-700 rounded-xl p-3 flex justify-between items-start gap-2">
      <div>
        <div class="flex items-center gap-2 mb-1">
          <span class="text-xs font-semibold px-2 py-0.5 rounded bg-blue-600/30 text-blue-300">${log.category}</span>
          <span class="text-xs text-slate-400">${log.log_date}</span>
        </div>
        <p class="font-semibold text-white text-sm">${log.staff_name} <span class="text-slate-400 font-normal">(${log.department || '-'})</span></p>
        ${log.notes ? `<p class="text-xs text-slate-300 mt-1">${log.notes}</p>` : ''}
      </div>
      <button onclick="deleteLog('${log.id}')" class="text-xs text-red-400 hover:text-red-300 px-2 py-1">Padam</button>
    </div>
  `).join('');
}

// 6. Padam Rekod
window.deleteLog = async function(id) {
  if (!confirm('Padam rekod ini?')) return;
  await supabaseClient.from('supervisor_logs').delete().eq('id', id);
  fetchLogs();
};

// Mula
document.getElementById('log-date').valueAsDate = new Date();
checkSession();
