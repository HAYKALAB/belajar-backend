// Frontend Catatan: register, login, dan CRUD notes lewat REST API.
// Kontrak API ada di API.md.

const $ = (sel) => document.querySelector(sel);

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch {}
  },
};

const state = {
  baseUrl: store.get('baseUrl', 'http://localhost:3000'),
  demo: store.get('demo', false),
  token: store.get('token', null),
  user: store.get('user', null),
  notes: [],
  editingId: null,
};

// ---------- API ----------

async function api(method, path, body) {
  if (state.demo) return mockApi(method, path, body);

  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  let res;
  try {
    res = await fetch(state.baseUrl.replace(/\/+$/, '') + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Gagal konek ke backend di ${state.baseUrl}. Server udah jalan? CORS udah diaktifin?`);
  }

  if (res.status === 204) return null;

  let data = null;
  try { data = await res.json(); } catch {}

  if (!res.ok) {
    if (res.status === 401 && state.token) {
      logout();
      throw new Error('Sesi habis, silakan masuk lagi.');
    }
    throw new Error((data && data.message) || `Error ${res.status}`);
  }
  return data;
}

// Backend palsu di localStorage, supaya frontend bisa dicoba sebelum backend jadi.
async function mockApi(method, path, body = {}) {
  await new Promise((r) => setTimeout(r, 150));
  const db = store.get('mockDb', { users: [], notes: [], nextId: 1 });
  const save = () => store.set('mockDb', db);
  const fail = (msg) => { throw new Error(msg); };
  const currentUser = () => {
    const u = db.users.find((u) => `mock-${u.id}` === state.token);
    if (!u) { logout(); fail('Sesi habis, silakan masuk lagi.'); }
    return u;
  };
  const noteMatch = path.match(/^\/notes\/(\d+)$/);

  if (method === 'POST' && path === '/register') {
    if (!body.name || !body.email || !body.password) fail('Nama, email, dan password wajib diisi');
    if (db.users.some((u) => u.email === body.email)) fail('Email sudah terdaftar');
    db.users.push({ id: db.nextId++, name: body.name, email: body.email, password: body.password });
    save();
    return { message: 'Registrasi berhasil' };
  }
  if (method === 'POST' && path === '/login') {
    const u = db.users.find((u) => u.email === body.email && u.password === body.password);
    if (!u) fail('Email atau password salah');
    return { token: `mock-${u.id}`, user: { id: u.id, name: u.name, email: u.email } };
  }
  if (method === 'GET' && path === '/notes') {
    const u = currentUser();
    return db.notes.filter((n) => n.user_id === u.id).sort((a, b) => b.id - a.id);
  }
  if (method === 'POST' && path === '/notes') {
    const u = currentUser();
    if (!body.title) fail('Judul wajib diisi');
    const note = { id: db.nextId++, user_id: u.id, title: body.title, content: body.content || '', created_at: new Date().toISOString() };
    db.notes.push(note);
    save();
    return note;
  }
  if (noteMatch && (method === 'PUT' || method === 'DELETE')) {
    const u = currentUser();
    const note = db.notes.find((n) => n.id === Number(noteMatch[1]) && n.user_id === u.id);
    if (!note) fail('Catatan tidak ditemukan');
    if (method === 'DELETE') {
      db.notes = db.notes.filter((n) => n !== note);
      save();
      return null;
    }
    if (!body.title) fail('Judul wajib diisi');
    note.title = body.title;
    note.content = body.content || '';
    save();
    return note;
  }
  fail(`Endpoint ${method} ${path} tidak ada`);
}

// ---------- UI helpers ----------

let alertTimer;
function showAlert(msg, ok = false) {
  const el = $('#alert');
  el.textContent = msg;
  el.classList.toggle('ok', ok);
  el.hidden = false;
  clearTimeout(alertTimer);
  alertTimer = setTimeout(() => { el.hidden = true; }, 5000);
}
function hideAlert() { $('#alert').hidden = true; }

async function withBusy(form, fn) {
  const btns = form.querySelectorAll('button');
  btns.forEach((b) => { b.disabled = true; });
  try { await fn(); }
  catch (e) { showAlert(e.message); }
  finally { btns.forEach((b) => { b.disabled = false; }); }
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

// ---------- Views ----------

function render() {
  const loggedIn = Boolean(state.token);
  $('#authView').hidden = loggedIn;
  $('#notesView').hidden = !loggedIn;
  $('#logoutBtn').hidden = !loggedIn;
  $('#userName').hidden = !loggedIn;
  $('#userName').textContent = state.user ? state.user.name : '';
}

function renderNotes() {
  const list = $('#notesList');
  list.replaceChildren();
  $('#emptyState').hidden = state.notes.length > 0;
  const tpl = $('#noteTpl');
  for (const note of state.notes) {
    const li = tpl.content.firstElementChild.cloneNode(true);
    li.querySelector('.note-title').textContent = note.title;
    const content = li.querySelector('.note-content');
    content.textContent = note.content || '';
    content.hidden = !note.content;
    li.querySelector('.note-date').textContent = formatDate(note.created_at);
    li.querySelector('[data-action="edit"]').addEventListener('click', () => startEdit(note));
    li.querySelector('[data-action="delete"]').addEventListener('click', () => deleteNote(note));
    list.appendChild(li);
  }
}

async function loadNotes() {
  $('#loadingState').hidden = false;
  $('#emptyState').hidden = true;
  try {
    const data = await api('GET', '/notes');
    state.notes = Array.isArray(data) ? data : (data && data.data) || [];
    renderNotes();
  } catch (e) {
    showAlert(e.message);
  } finally {
    $('#loadingState').hidden = true;
  }
}

function startEdit(note) {
  state.editingId = note.id;
  $('#noteFormTitle').textContent = 'Edit catatan';
  $('#noteTitle').value = note.title;
  $('#noteContent').value = note.content || '';
  $('#cancelEdit').hidden = false;
  $('#noteTitle').focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetNoteForm() {
  state.editingId = null;
  $('#noteForm').reset();
  $('#noteFormTitle').textContent = 'Catatan baru';
  $('#cancelEdit').hidden = true;
}

async function deleteNote(note) {
  if (!confirm(`Hapus catatan "${note.title}"?`)) return;
  try {
    await api('DELETE', `/notes/${note.id}`);
    if (state.editingId === note.id) resetNoteForm();
    await loadNotes();
    showAlert('Catatan dihapus', true);
  } catch (e) {
    showAlert(e.message);
  }
}

function setSession(token, user) {
  state.token = token;
  state.user = user;
  store.set('token', token);
  store.set('user', user);
}

function logout() {
  state.token = null;
  state.user = null;
  state.notes = [];
  store.remove('token');
  store.remove('user');
  resetNoteForm();
  render();
}

function switchTab(which) {
  const login = which === 'login';
  $('#loginForm').hidden = !login;
  $('#registerForm').hidden = login;
  $('#tabLogin').classList.toggle('active', login);
  $('#tabRegister').classList.toggle('active', !login);
  $('#tabLogin').setAttribute('aria-selected', String(login));
  $('#tabRegister').setAttribute('aria-selected', String(!login));
  hideAlert();
}

// ---------- Events ----------

$('#tabLogin').addEventListener('click', () => switchTab('login'));
$('#tabRegister').addEventListener('click', () => switchTab('register'));

$('#loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  withBusy(e.target, async () => {
    const data = await api('POST', '/login', {
      email: $('#loginEmail').value.trim(),
      password: $('#loginPassword').value,
    });
    if (!data || !data.token) throw new Error('Respons login harus berisi "token"');
    setSession(data.token, data.user || { name: $('#loginEmail').value.trim() });
    e.target.reset();
    hideAlert();
    render();
    await loadNotes();
  });
});

$('#registerForm').addEventListener('submit', (e) => {
  e.preventDefault();
  withBusy(e.target, async () => {
    const email = $('#regEmail').value.trim();
    await api('POST', '/register', {
      name: $('#regName').value.trim(),
      email,
      password: $('#regPassword').value,
    });
    e.target.reset();
    switchTab('login');
    $('#loginEmail').value = email;
    $('#loginPassword').focus();
    showAlert('Registrasi berhasil, silakan masuk.', true);
  });
});

$('#noteForm').addEventListener('submit', (e) => {
  e.preventDefault();
  withBusy(e.target, async () => {
    const body = { title: $('#noteTitle').value.trim(), content: $('#noteContent').value.trim() };
    if (!body.title) throw new Error('Judul wajib diisi');
    const editing = state.editingId !== null;
    if (editing) await api('PUT', `/notes/${state.editingId}`, body);
    else await api('POST', '/notes', body);
    resetNoteForm();
    await loadNotes();
    showAlert(editing ? 'Catatan diperbarui' : 'Catatan disimpan', true);
  });
});

$('#cancelEdit').addEventListener('click', resetNoteForm);
$('#logoutBtn').addEventListener('click', logout);

$('#settingsBtn').addEventListener('click', () => {
  const panel = $('#settings');
  panel.hidden = !panel.hidden;
  $('#settingsBtn').setAttribute('aria-expanded', String(!panel.hidden));
  $('#baseUrl').value = state.baseUrl;
  $('#demoMode').checked = state.demo;
});

$('#settingsForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const newUrl = $('#baseUrl').value.trim();
  const newDemo = $('#demoMode').checked;
  const changed = newUrl !== state.baseUrl || newDemo !== state.demo;
  state.baseUrl = newUrl;
  state.demo = newDemo;
  store.set('baseUrl', newUrl);
  store.set('demo', newDemo);
  $('#settings').hidden = true;
  $('#settingsBtn').setAttribute('aria-expanded', 'false');
  if (changed) logout(); // token dari backend lama tidak berlaku di backend baru
  showAlert(newDemo ? 'Mode demo aktif' : `Backend: ${newUrl}`, true);
});

// ---------- Start ----------

render();
if (state.token) loadNotes();
