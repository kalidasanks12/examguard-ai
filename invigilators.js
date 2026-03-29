/* =============================================
   ExamGuard AI — invigilators.js
   Invigilators CRUD with Supabase persistence
   ============================================= */

// ─── Supabase Init ─────────────────────────────────────────────────────────────
const SUPABASE_URL      = 'https://lkehvgbfofnmpscdubst.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxrZWh2Z2Jmb2ZubXBzY2R1YnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2ODI5NTMsImV4cCI6MjA5MDI1ODk1M30.GwcyfFft2cLmMHFoGWHh_XKBOykXmReiU4fc9myZUEU';
const { createClient } = supabase;
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const TABLE = 'invigilators';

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
    loadInvigilators();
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
const nameInput       = document.getElementById('name-input');
const deptInput       = document.getElementById('dept-input');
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
const groupCards      = document.getElementById('group-cards'); // We will reuse the list ID
const searchInput     = document.getElementById('search-input');
const statGroups      = document.getElementById('stat-groups');
const clearAllBtn     = document.getElementById('clear-all-btn');

const confirmOverlay  = document.getElementById('confirm-overlay');
const confirmDesc     = document.getElementById('confirm-desc');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn= document.getElementById('confirm-delete-btn');

// ─── State ─────────────────────────────────────────────────────────────────────
let allInvigilators = [];      // full list from DB
let editingId       = null;    // UUID
let pendingDeleteId = null;    // UUID

// ─── Alert Helpers ──────────────────────────────────────────────────────────────
function showAlert(msg, type = 'error') {
  formAlert.textContent = msg;
  formAlert.className   = `form-alert ${type}`;
  formAlert.style.display = 'block';
}
function clearAlert() { formAlert.style.display = 'none'; formAlert.textContent = ''; }

function setLoading(loading) {
  submitBtn.disabled = loading;
  submitSpinner.classList.toggle('hidden', !loading);
  submitIcon.classList.toggle('hidden', loading);
  submitLabel.textContent = loading
    ? (editingId ? 'Updating…' : 'Saving…')
    : (editingId ? 'Update Invigilator' : 'Save Invigilator');
}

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
  const name = nameInput.value.trim();
  const dept = deptInput.value.trim();

  if (!name) throw new Error('Please enter the invigilator\'s name.');
  if (!dept) throw new Error('Please select a department.');

  return { name, dept };
}

// ─── Form Reset ─────────────────────────────────────────────────────────────────
function resetForm() {
  nameInput.value      = '';
  deptInput.value      = '';
  editingId            = null;
  formTitleText.textContent = 'New Invigilator';
  submitLabel.textContent   = 'Save Invigilator';
  cancelEditBtn.style.display = 'none';
  clearAlert();
}

// ─── Load from Supabase ─────────────────────────────────────────────────────────
async function loadInvigilators() {
  skeletonList.style.display = 'flex';
  listEmpty.style.display    = 'none';
  groupCards.style.display   = 'none';

  const { data, error } = await _supabase
    .from(TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  skeletonList.style.display = 'none';

  if (error) {
    if (error.code === '42P01' || error.message.includes('does not exist') || error.message.includes('relation')) {
      setupCard.classList.add('visible');
    }
    console.error('Load error:', error.message);
    listEmpty.style.display = 'flex';
    return;
  }

  allInvigilators = data || [];
  renderCards(allInvigilators);
  updateStats(allInvigilators);
}

// ─── Render Cards ───────────────────────────────────────────────────────────────
function renderCards(invig) {
  if (invig.length === 0) {
    listEmpty.style.display  = 'flex';
    groupCards.style.display = 'none';
    clearAllBtn.style.display = 'none';
    return;
  }
  listEmpty.style.display  = 'none';
  groupCards.style.display = 'flex';
  clearAllBtn.style.display = 'block';

  groupCards.innerHTML = '';
  invig.forEach((inv, idx) => {
    const card  = document.createElement('div');
    card.className = 'group-card';
    card.style.animationDelay = `${idx * 0.04}s`;
    card.dataset.id = inv.id;
    card.innerHTML = `
      <div class="group-card-icon" style="background: rgba(59,207,207,0.12); color: #3bcfcf;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      </div>
      <div class="group-card-info">
        <div class="group-card-dept">${escHtml(inv.name)}</div>
        <div class="group-card-meta">Department: <strong>${escHtml(inv.department)}</strong></div>
      </div>
      <div class="group-card-actions">
        <button type="button" class="btn-action edit" data-edit="${inv.id}" aria-label="Edit">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button type="button" class="btn-action delete" data-delete="${inv.id}" aria-label="Delete">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      </div>
    `;
    groupCards.appendChild(card);
  });
}

// ─── Stats ──────────────────────────────────────────────────────────────────────
function updateStats(invig) {
  statGroups.textContent = `${invig.length} invigilator${invig.length !== 1 ? 's' : ''}`;
}

// ─── Search ─────────────────────────────────────────────────────────────────────
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = q
    ? allInvigilators.filter(g => g.name.toLowerCase().includes(q) || g.department.toLowerCase().includes(q))
    : allInvigilators;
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
      .update({ name: parsed.name, department: parsed.dept })
      .eq('id', editingId)
      .eq('user_id', currentUser.id);

    setLoading(false);
    if (error) { showAlert(error.message); return; }
    showAlert('Invigilator updated successfully!', 'success');

  } else {
    const { error } = await _supabase
      .from(TABLE)
      .insert({ name: parsed.name, department: parsed.dept, user_id: currentUser.id });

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
    showAlert('Invigilator saved successfully!', 'success');
  }

  resetForm();
  await loadInvigilators();
});

// ─── Edit / Delete ────────────────────────────────────────────────────
groupCards.addEventListener('click', (e) => {
  const editBtn   = e.target.closest('[data-edit]');
  const deleteBtn = e.target.closest('[data-delete]');

  if (editBtn) startEdit(editBtn.dataset.edit);
  if (deleteBtn) openDeleteConfirm(deleteBtn.dataset.delete);
});

// ─── Start Edit ─────────────────────────────────────────────────────────────────
function startEdit(id) {
  const inv = allInvigilators.find(g => g.id === id);
  if (!inv) return;

  editingId = id;
  nameInput.value = inv.name;
  deptInput.value = inv.department;

  formTitleText.textContent   = 'Edit Invigilator';
  submitLabel.textContent     = 'Update Invigilator';
  cancelEditBtn.style.display = 'block';
  clearAlert();

  nameInput.closest('.form-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  nameInput.focus();
}

cancelEditBtn.addEventListener('click', resetForm);

// ─── Delete Confirm Dialog ───────────────────────────────────────────────────────
function openDeleteConfirm(id) {
  const inv = allInvigilators.find(g => g.id === id);
  pendingDeleteId = id;
  confirmDesc.textContent = `This will permanently delete the invigilator "${inv?.name ?? id}". This cannot be undone.`;
  confirmOverlay.classList.add('visible');
}

clearAllBtn.addEventListener('click', () => {
  pendingDeleteId = 'ALL';
  confirmDesc.textContent = `Are you sure you want to permanently delete ALL invigilators from the database? This cannot be undone.`;
  confirmOverlay.classList.add('visible');
});

cancelDeleteBtn.addEventListener('click', () => {
  confirmOverlay.classList.remove('visible');
  pendingDeleteId = null;
});

confirmDeleteBtn.addEventListener('click', async () => {
  if (!pendingDeleteId) return;
  confirmDeleteBtn.disabled = true;
  confirmDeleteBtn.textContent = 'Deleting…';

  let error;
  if (pendingDeleteId === 'ALL') {
    const res = await _supabase.from(TABLE).delete().neq('id', '00000000-0000-0000-0000-000000000000').eq('user_id', currentUser.id);
    error = res.error;
  } else {
    const res = await _supabase.from(TABLE).delete().eq('id', pendingDeleteId).eq('user_id', currentUser.id);
    error = res.error;
  }

  confirmDeleteBtn.disabled = false;
  confirmDeleteBtn.textContent = 'Delete';
  confirmOverlay.classList.remove('visible');
  pendingDeleteId = null;

  if (error) { showAlert('Delete failed: ' + error.message); return; }

  await loadInvigilators();
  if (editingId === pendingDeleteId) resetForm();
});

// ─── PDF Parser Integration ──────────────────────────────────────────
const uploadPdfBtn = document.getElementById('upload-pdf-btn');
const pdfUploadInput = document.getElementById('pdf-upload-input');

if (uploadPdfBtn && pdfUploadInput) {
  uploadPdfBtn.addEventListener('click', () => {
    pdfUploadInput.click();
  });

  pdfUploadInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    uploadPdfBtn.disabled = true;
    const origHtml = uploadPdfBtn.innerHTML;
    uploadPdfBtn.innerHTML = '<span style="display:inline-block; width:14px; height:14px; border:2px solid rgba(108,99,255,0.3); border-top-color:#6c63ff; border-radius:50%; animation:spin 0.8s linear infinite;"></span><span>Analyzing...</span>';

    try {
      const extracted = await window.extractInvigilatorsFromPDF(file);
      const invigilators = extracted.invigilators || [];
      
      if (invigilators.length === 0) {
        alert('No recognizable invigilators found. Make sure the PDF contains names and departments (e.g. "John Doe - CSE").');
        return;
      }

      let successCount = 0;
      for (const inv of invigilators) {
        const { error } = await _supabase.from(TABLE).insert({
          user_id: currentUser.id,
          name: inv.name,
          department: inv.dept
        });
        if (!error) successCount++;
      }
      
      alert(`PDF Scanned! Successfully saved ${successCount} invigilators.`);
      await loadInvigilators();

    } catch (error) {
      console.error(error);
      alert('Error extracting data from PDF.');
    } finally {
      uploadPdfBtn.disabled = false;
      uploadPdfBtn.innerHTML = origHtml;
      pdfUploadInput.value = '';
    }
  });
}

confirmOverlay.addEventListener('click', (e) => {
  if (e.target === confirmOverlay) {
    confirmOverlay.classList.remove('visible');
    pendingDeleteId = null;
  }
});

// ─── Utility ───────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
