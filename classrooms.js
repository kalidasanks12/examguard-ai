/* =============================================
   ExamGuard AI — classrooms.js
   Classroom CRUD with Supabase persistence
   ============================================= */

// ─── Supabase Init ─────────────────────────────────────────────────────────────
const SUPABASE_URL      = 'https://lkehvgbfofnmpscdubst.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxrZWh2Z2Jmb2ZubXBzY2R1YnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2ODI5NTMsImV4cCI6MjA5MDI1ODk1M30.GwcyfFft2cLmMHFoGWHh_XKBOykXmReiU4fc9myZUEU';
const { createClient } = supabase;
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const TABLE = 'classrooms';

// ─── Session Guard ─────────────────────────────────────────────────────────────
const pageGuard   = document.getElementById('page-guard');
const pageContent = document.getElementById('page-content');
let currentUser = null;

async function guardPage() {
  try {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) { window.location.href = 'index.html'; return; }
    currentUser = session.user;
    pageContent.style.display = 'flex';
    pageGuard.classList.add('fade-out');
    setTimeout(() => pageGuard.remove(), 350);
    loadRooms();
  } catch {
    window.location.href = 'index.html';
  }
}
guardPage();

_supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') window.location.href = 'index.html';
  if (event === 'SIGNED_IN' && session) currentUser = session.user;
});

// ─── DOM References ─────────────────────────────────────────────────────────────
const roomNameInput   = document.getElementById('room-name-input');
const blockInput      = document.getElementById('block-input');
const benchesInput    = document.getElementById('rows-input'); // We keep old variables for diff safety or rename
const rowsInput       = document.getElementById('rows-input');
const colsInput       = document.getElementById('cols-input');
const capVal          = document.getElementById('cap-val');
const effCapVal       = document.getElementById('eff-cap-val');
const formAlert       = document.getElementById('form-alert');
const submitBtn       = document.getElementById('submit-btn');
const submitLabel     = document.getElementById('submit-label');
const submitSpinner   = document.getElementById('submit-spinner');
const submitIcon      = document.getElementById('submit-icon');
const cancelEditBtn   = document.getElementById('cancel-edit-btn');
const formTitleText   = document.getElementById('form-title-text');

const setupCard       = document.getElementById('setup-card');
const copySqlBtn      = document.getElementById('copy-sql-btn');
const sqlBlock        = document.getElementById('sql-block');

const skeletonList    = document.getElementById('skeleton-list');
const listEmpty       = document.getElementById('list-empty');
const roomCards       = document.getElementById('room-cards');
const searchInput     = document.getElementById('search-input');
const statRooms       = document.getElementById('stat-rooms');
const statSeats       = document.getElementById('stat-seats');
const capacityBarWrap = document.getElementById('capacity-bar-wrap');
const capacityLabelVal= document.getElementById('capacity-label-val');
const capacityBarFill = document.getElementById('capacity-bar-fill');
const clearAllBtn     = document.getElementById('clear-all-btn');

const confirmOverlay  = document.getElementById('confirm-overlay');
const confirmDesc     = document.getElementById('confirm-desc');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn= document.getElementById('confirm-delete-btn');

// ─── State ─────────────────────────────────────────────────────────────────────
let allRooms        = [];
let editingId       = null;
let pendingDeleteId = null;
const MAX_PREVIEW   = 60; // Max bench dots shown

// ─── Alert Helpers ──────────────────────────────────────────────────────────────
function showAlert(msg, type = 'error') {
  formAlert.textContent   = msg;
  formAlert.className     = `form-alert ${type}`;
  formAlert.style.display = 'block';
}
function clearAlert() { formAlert.style.display = 'none'; formAlert.textContent = ''; }

// ─── Loading ────────────────────────────────────────────────────────────────────
function setLoading(loading) {
  submitBtn.disabled = loading;
  submitSpinner.classList.toggle('hidden', !loading);
  submitIcon.classList.toggle('hidden', loading);
  submitLabel.textContent = loading
    ? (editingId ? 'Updating…' : 'Saving…')
    : (editingId ? 'Update Classroom' : 'Save Classroom');
}

// ─── Bench Preview ──────────────────────────────────────────────────────────────
// ─── Capacity Preview ──────────────────────────────────────────────────────────────
function updateCapacityPreview() {
  const r = parseInt(rowsInput.value, 10);
  const c = parseInt(colsInput.value, 10);
  
  if (!isNaN(r) && !isNaN(c) && r > 0 && c > 0) {
    const cap = r * c;
    const eff = Math.floor(cap * 0.9);
    capVal.textContent = cap;
    effCapVal.textContent = eff;
  } else {
    capVal.textContent = '0';
    effCapVal.textContent = '0';
  }
}
rowsInput.addEventListener('input', updateCapacityPreview);
colsInput.addEventListener('input', updateCapacityPreview);

// ─── Copy SQL ──────────────────────────────────────────────────────────────────
copySqlBtn.addEventListener('click', () => {
  navigator.clipboard.writeText(sqlBlock.textContent.trim()).then(() => {
    copySqlBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
      Copied!`;
    setTimeout(() => {
      copySqlBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        Copy SQL`;
    }, 2500);
  });
});

// ─── Validation ─────────────────────────────────────────────────────────────────
function validateForm() {
  const name = roomNameInput.value.trim();
  const r    = parseInt(rowsInput.value, 10);
  const c    = parseInt(colsInput.value, 10);
  const block= blockInput.value.trim();

  if (!name) throw new Error('Please enter a room name.');
  if (isNaN(r) || r < 1) throw new Error('Rows must be at least 1.');
  if (isNaN(c) || c < 1) throw new Error('Columns must be at least 1.');
  if (r * c > 2000) throw new Error('Maximum 2000 capacity per room.');

  const capacity = r * c;
  const effective_capacity = Math.floor(capacity * 0.9);

  return { name, rows: r, columns: c, capacity, effective_capacity, block };
}

// ─── Form Reset ─────────────────────────────────────────────────────────────────
function resetForm() {
  roomNameInput.value = '';
  blockInput.value    = '';
  rowsInput.value     = '';
  colsInput.value     = '';
  editingId           = null;
  formTitleText.textContent   = 'New Classroom';
  submitLabel.textContent     = 'Save Classroom';
  cancelEditBtn.style.display = 'none';
  capVal.textContent = '0';
  effCapVal.textContent = '0';
  clearAlert();
}

// ─── Load Rooms ─────────────────────────────────────────────────────────────────
async function loadRooms() {
  skeletonList.style.display = 'flex';
  listEmpty.style.display    = 'none';
  roomCards.style.display    = 'none';

  const { data, error } = await _supabase
    .from(TABLE)
    .select('*')
    .order('created_at', { ascending: true });

  skeletonList.style.display = 'none';

  if (error) {
    if (error.code === '42P01' || error.message.includes('does not exist') || error.message.includes('relation')) {
      setupCard.classList.add('visible');
    }
    console.error('[ExamGuard Classrooms] Load error:', error.message);
    listEmpty.style.display = 'flex';
    return;
  }

  allRooms = data || [];
  renderCards(allRooms);
  updateStats(allRooms);
}

// ─── Render Cards ───────────────────────────────────────────────────────────────
function renderCards(rooms) {
  if (rooms.length === 0) {
    listEmpty.style.display = 'flex';
    roomCards.style.display = 'none';
    capacityBarWrap.style.display = 'none';
    clearAllBtn.style.display = 'none';
    return;
  }
  listEmpty.style.display = 'none';
  roomCards.style.display = 'flex';
  capacityBarWrap.style.display = 'block';
  clearAllBtn.style.display = 'block';

  // Max capacity for proportional mini bar
  const maxCap = Math.max(...rooms.map(r => r.capacity), 1);

  roomCards.innerHTML = '';
  rooms.forEach((r, idx) => {
    const card = document.createElement('div');
    card.className = 'room-card';
    card.style.animationDelay = `${idx * 0.04}s`;
    card.dataset.id = r.id;

    const barPct = Math.round((r.capacity / maxCap) * 100);
    const blockBadge = r.block
      ? `<span style="color:#3bcfcf; font-weight:600;">${escHtml(r.block)}</span> · `
      : '';

    card.innerHTML = `
      <div class="room-card-icon">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
      </div>
      <div class="room-card-info" style="flex:1;min-width:0;">
        <div class="room-card-name">${escHtml(r.name)}</div>
        <div class="room-card-meta">${blockBadge}${r.rows}x${r.columns} Grid</div>
        <div class="mini-bench-bar" title="${r.capacity} seats">
          <div class="mini-bench-fill" style="width:${barPct}%;"></div>
        </div>
      </div>
      <div class="room-bench-count">
        <div class="room-bench-num">${r.capacity}</div>
        <div class="room-bench-label">seats</div>
      </div>
      <div class="room-card-actions">
        <button type="button" class="btn-action edit"   data-edit="${r.id}"   aria-label="Edit ${escHtml(r.name)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button type="button" class="btn-action delete" data-delete="${r.id}" aria-label="Delete ${escHtml(r.name)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      </div>
    `;
    roomCards.appendChild(card);
  });
}

// ─── Stats & Capacity Bar ───────────────────────────────────────────────────────
function updateStats(rooms) {
  const totalSeats = rooms.reduce((s, r) => s + r.capacity, 0);
  statRooms.textContent   = `${rooms.length} room${rooms.length !== 1 ? 's' : ''}`;
  statSeats.textContent   = `${totalSeats} seat${totalSeats !== 1 ? 's' : ''}`;

  capacityLabelVal.textContent = `${totalSeats} seat${totalSeats !== 1 ? 's' : ''}`;

  // Animate bar: fill represents overall capacity vs a 1000-seat reference
  const pct = Math.min(Math.round((totalSeats / 1000) * 100), 100);
  capacityBarFill.style.width = pct + '%';
}

// ─── Search ─────────────────────────────────────────────────────────────────────
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = q ? allRooms.filter(r => r.name.toLowerCase().includes(q) || (r.block || '').toLowerCase().includes(q)) : allRooms;
  renderCards(filtered);
  updateStats(filtered);
});

// ─── Submit (Create / Update) ───────────────────────────────────────────────────
submitBtn.addEventListener('click', async () => {
  clearAlert();
  let parsed;
  try { parsed = validateForm(); } catch (e) { showAlert(e.message); return; }

  setLoading(true);

  if (editingId) {
    const { error } = await _supabase
      .from(TABLE)
      .update({ name: parsed.name, rows: parsed.rows, columns: parsed.columns, capacity: parsed.capacity, effective_capacity: parsed.effective_capacity, block: parsed.block })
      .eq('id', editingId)
      .eq('user_id', currentUser.id);

    setLoading(false);
    if (error) { showAlert(error.message); return; }
    showAlert('Classroom updated!', 'success');

  } else {
    const { error } = await _supabase
      .from(TABLE)
      .insert({ name: parsed.name, rows: parsed.rows, columns: parsed.columns, capacity: parsed.capacity, effective_capacity: parsed.effective_capacity, block: parsed.block, user_id: currentUser.id });

    setLoading(false);
    if (error) {
      if (error.code === '42P01' || error.message.includes('does not exist')) {
        setupCard.classList.add('visible');
        showAlert('Database table missing. See setup instructions above.');
      } else {
        showAlert(error.message);
      }
      return;
    }
    showAlert('Classroom saved!', 'success');
  }

  resetForm();
  await loadRooms();
});

// ─── Edit / Delete ───────────────────────────────────────────────────────────────
roomCards.addEventListener('click', (e) => {
  const editBtn   = e.target.closest('[data-edit]');
  const deleteBtn = e.target.closest('[data-delete]');
  if (editBtn)   startEdit(editBtn.dataset.edit);
  if (deleteBtn) openDeleteConfirm(deleteBtn.dataset.delete);
});

function startEdit(id) {
  const room = allRooms.find(r => r.id === id);
  if (!room) return;

  editingId           = id;
  roomNameInput.value = room.name;
  blockInput.value    = room.block || '';
  rowsInput.value     = room.rows || 1;
  colsInput.value     = room.columns || 1;
  updateCapacityPreview();

  formTitleText.textContent   = 'Edit Classroom';
  submitLabel.textContent     = 'Update Classroom';
  cancelEditBtn.style.display = 'block';
  clearAlert();

  roomNameInput.closest('.form-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  roomNameInput.focus();
}

cancelEditBtn.addEventListener('click', resetForm);

function openDeleteConfirm(id) {
  const room = allRooms.find(r => r.id === id);
  pendingDeleteId = id;
  confirmDesc.textContent = `This will permanently delete "${room?.name ?? id}" (${room?.capacity ?? '?'} seats). This cannot be undone.`;
  confirmOverlay.classList.add('visible');
}

clearAllBtn.addEventListener('click', () => {
  pendingDeleteId = 'ALL';
  confirmDesc.textContent = `Are you sure you want to permanently delete ALL classrooms from the database? This cannot be undone.`;
  confirmOverlay.classList.add('visible');
});

cancelDeleteBtn.addEventListener('click', () => {
  confirmOverlay.classList.remove('visible');
  pendingDeleteId = null;
});

confirmDeleteBtn.addEventListener('click', async () => {
  if (!pendingDeleteId) return;
  confirmDeleteBtn.disabled    = true;
  confirmDeleteBtn.textContent = 'Deleting…';

  let error;
  if (pendingDeleteId === 'ALL') {
    const res = await _supabase
      .from(TABLE)
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000') // Dummy filter
      .eq('user_id', currentUser.id);
    error = res.error;
  } else {
    const res = await _supabase
      .from(TABLE)
      .delete()
      .eq('id', pendingDeleteId)
      .eq('user_id', currentUser.id);
    error = res.error;
  }

  confirmDeleteBtn.disabled    = false;
  confirmDeleteBtn.textContent = 'Delete';
  confirmOverlay.classList.remove('visible');
  pendingDeleteId = null;

  if (error) { showAlert('Delete failed: ' + error.message); return; }

  if (editingId) resetForm();
  await loadRooms();
});

confirmOverlay.addEventListener('click', (e) => {
  if (e.target === confirmOverlay) {
    confirmOverlay.classList.remove('visible');
    pendingDeleteId = null;
  }
});

// ─── Utility ────────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
