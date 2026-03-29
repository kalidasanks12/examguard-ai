/* =============================================
   ExamGuard AI — students.js
   Student groups CRUD with Supabase persistence
   ============================================= */

// ─── Supabase Init ─────────────────────────────────────────────────────────────
const SUPABASE_URL      = 'https://lkehvgbfofnmpscdubst.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxrZWh2Z2Jmb2ZubXBzY2R1YnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2ODI5NTMsImV4cCI6MjA5MDI1ODk1M30.GwcyfFft2cLmMHFoGWHh_XKBOykXmReiU4fc9myZUEU';
const { createClient } = supabase;
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const TABLE = 'student_groups';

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
    loadGroups();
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
const deptInput       = document.getElementById('dept-input');
const rollFromInput   = document.getElementById('roll-from-input');
const rollToInput     = document.getElementById('roll-to-input');
const countHint       = document.getElementById('student-count-hint');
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
const groupCards      = document.getElementById('group-cards');
const searchInput     = document.getElementById('search-input');
const statGroups      = document.getElementById('stat-groups');
const statStudents    = document.getElementById('stat-students');
const clearAllBtn     = document.getElementById('clear-all-btn');

const confirmOverlay  = document.getElementById('confirm-overlay');
const confirmDesc     = document.getElementById('confirm-desc');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn= document.getElementById('confirm-delete-btn');

// ─── State ─────────────────────────────────────────────────────────────────────
let allGroups   = [];      // full list from DB
let editingId   = null;    // UUID of group being edited
let pendingDeleteId = null;// UUID pending delete confirmation

// ─── Alert Helpers ──────────────────────────────────────────────────────────────
function showAlert(msg, type = 'error') {
  formAlert.textContent = msg;
  formAlert.className   = `form-alert ${type}`;
  formAlert.style.display = 'block';
}
function clearAlert() { formAlert.style.display = 'none'; formAlert.textContent = ''; }

// ─── Loading State ──────────────────────────────────────────────────────────────
function setLoading(loading) {
  submitBtn.disabled = loading;
  submitSpinner.classList.toggle('hidden', !loading);
  submitIcon.classList.toggle('hidden', loading);
  submitLabel.textContent = loading
    ? (editingId ? 'Updating…' : 'Saving…')
    : (editingId ? 'Update Group' : 'Save Group');
}

// ─── Student Count Live Hint ────────────────────────────────────────────────────
function updateCountHint() {
  const from = parseInt(rollFromInput.value, 10);
  const to   = parseInt(rollToInput.value, 10);
  if (!isNaN(from) && !isNaN(to) && to >= from) {
    const count = to - from + 1;
    countHint.textContent = `${count} student${count !== 1 ? 's' : ''} in this group.`;
    countHint.style.color = '#3bcfcf';
  } else {
    countHint.textContent = 'Enter a range to see student count.';
    countHint.style.color = '';
  }
}
rollFromInput.addEventListener('input', updateCountHint);
rollToInput.addEventListener('input',   updateCountHint);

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
  const dept = deptInput.value.trim();
  const from = parseInt(rollFromInput.value, 10);
  const to   = parseInt(rollToInput.value, 10);

  if (!dept)              throw new Error('Please enter a department name.');
  if (isNaN(from) || from < 1) throw new Error('"Roll From" must be a positive number.');
  if (isNaN(to)   || to < 1)   throw new Error('"Roll To" must be a positive number.');
  if (to < from)          throw new Error('"Roll To" must be greater than or equal to "Roll From".');

  return { dept, from, to };
}

// ─── Form Reset ─────────────────────────────────────────────────────────────────
function resetForm() {
  deptInput.value      = '';
  rollFromInput.value  = '';
  rollToInput.value    = '';
  editingId            = null;
  formTitleText.textContent = 'New Student Group';
  submitLabel.textContent   = 'Save Group';
  cancelEditBtn.style.display = 'none';
  countHint.textContent = 'Enter a range to see student count.';
  countHint.style.color = '';
  clearAlert();
}

// ─── Load Groups from Supabase ──────────────────────────────────────────────────
async function loadGroups() {
  skeletonList.style.display = 'flex';
  listEmpty.style.display    = 'none';
  groupCards.style.display   = 'none';

  const { data, error } = await _supabase
    .from(TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  skeletonList.style.display = 'none';

  if (error) {
    // Table probably doesn't exist yet
    if (error.code === '42P01' || error.message.includes('does not exist') || error.message.includes('relation')) {
      setupCard.classList.add('visible');
    }
    console.error('[ExamGuard Students] Load error:', error.message);
    listEmpty.style.display = 'flex';
    return;
  }

  allGroups = data || [];
  renderCards(allGroups);
  updateStats(allGroups);
}

// ─── Render Cards ───────────────────────────────────────────────────────────────
function renderCards(groups) {
  if (groups.length === 0) {
    listEmpty.style.display  = 'flex';
    groupCards.style.display = 'none';
    clearAllBtn.style.display = 'none';
    return;
  }
  listEmpty.style.display  = 'none';
  groupCards.style.display = 'flex';
  clearAllBtn.style.display = 'block';

  groupCards.innerHTML = '';
  groups.forEach((g, idx) => {
    const count = g.roll_to - g.roll_from + 1;
    const card  = document.createElement('div');
    card.className = 'group-card';
    card.style.animationDelay = `${idx * 0.04}s`;
    card.dataset.id = g.id;
    card.innerHTML = `
      <div class="group-card-icon">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      </div>
      <div class="group-card-info">
        <div class="group-card-dept">${escHtml(g.department)}</div>
        <div class="group-card-meta">Roll&nbsp;<strong>${g.roll_from}</strong>&nbsp;→&nbsp;<strong>${g.roll_to}</strong></div>
      </div>
      <div style="text-align:right; flex-shrink:0; min-width:52px;">
        <div class="group-card-count">${count}</div>
        <div class="group-card-count-label">students</div>
      </div>
      <div class="group-card-actions">
        <button type="button" class="btn-action edit" data-edit="${g.id}" aria-label="Edit ${escHtml(g.department)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button type="button" class="btn-action delete" data-delete="${g.id}" aria-label="Delete ${escHtml(g.department)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      </div>
    `;
    groupCards.appendChild(card);
  });
}

// ─── Stats ──────────────────────────────────────────────────────────────────────
function updateStats(groups) {
  const total = groups.reduce((s, g) => s + (g.roll_to - g.roll_from + 1), 0);
  statGroups.textContent   = `${groups.length} group${groups.length !== 1 ? 's' : ''}`;
  statStudents.textContent = `${total} student${total !== 1 ? 's' : ''}`;
}

// ─── Search ─────────────────────────────────────────────────────────────────────
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = q
    ? allGroups.filter(g => g.department.toLowerCase().includes(q))
    : allGroups;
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
    // ── UPDATE ──
    const { error } = await _supabase
      .from(TABLE)
      .update({ department: parsed.dept, roll_from: parsed.from, roll_to: parsed.to })
      .eq('id', editingId)
      .eq('user_id', currentUser.id);

    setLoading(false);
    if (error) { showAlert(error.message); return; }
    showAlert('Group updated successfully!', 'success');

  } else {
    // ── INSERT ──
    const { error } = await _supabase
      .from(TABLE)
      .insert({ department: parsed.dept, roll_from: parsed.from, roll_to: parsed.to, user_id: currentUser.id });

    setLoading(false);
    if (error) {
      // Show setup card if table missing
      if (error.code === '42P01' || error.message.includes('does not exist')) {
        setupCard.classList.add('visible');
        showAlert('Database table missing. See the setup instructions above.');
      } else {
        showAlert(error.message);
      }
      return;
    }
    showAlert('Group saved successfully!', 'success');
  }

  resetForm();
  await loadGroups();
});

// ─── Edit / Delete Delegation ────────────────────────────────────────────────────
groupCards.addEventListener('click', (e) => {
  const editBtn   = e.target.closest('[data-edit]');
  const deleteBtn = e.target.closest('[data-delete]');

  if (editBtn) startEdit(editBtn.dataset.edit);
  if (deleteBtn) openDeleteConfirm(deleteBtn.dataset.delete);
});

// ─── Start Edit ─────────────────────────────────────────────────────────────────
function startEdit(id) {
  const group = allGroups.find(g => g.id === id);
  if (!group) return;

  editingId = id;
  deptInput.value     = group.department;
  rollFromInput.value = group.roll_from;
  rollToInput.value   = group.roll_to;
  updateCountHint();

  formTitleText.textContent   = 'Edit Group';
  submitLabel.textContent     = 'Update Group';
  cancelEditBtn.style.display = 'block';
  clearAlert();

  // Scroll form into view
  deptInput.closest('.form-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  deptInput.focus();
}

cancelEditBtn.addEventListener('click', resetForm);

// ─── Delete Confirm Dialog ───────────────────────────────────────────────────────
function openDeleteConfirm(id) {
  const group = allGroups.find(g => g.id === id);
  pendingDeleteId = id;
  confirmDesc.textContent = `This will permanently delete the group "${group?.department ?? id}" (${group ? group.roll_to - group.roll_from + 1 : '?'} students). This cannot be undone.`;
  confirmOverlay.classList.add('visible');
}

clearAllBtn.addEventListener('click', () => {
  pendingDeleteId = 'ALL';
  confirmDesc.textContent = `Are you sure you want to permanently delete ALL student groups from the database? This cannot be undone.`;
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
    const res = await _supabase
      .from(TABLE)
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000') // Dummy filter, Supabase requires one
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

  confirmDeleteBtn.disabled = false;
  confirmDeleteBtn.textContent = 'Delete';
  confirmOverlay.classList.remove('visible');
  pendingDeleteId = null;

  if (error) { showAlert('Delete failed: ' + error.message); return; }

  await loadGroups();
  // If this was the item being edited, reset form
  if (editingId === pendingDeleteId) resetForm();
});

// Close overlay on background click
confirmOverlay.addEventListener('click', (e) => {
  if (e.target === confirmOverlay) {
    confirmOverlay.classList.remove('visible');
    pendingDeleteId = null;
  }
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
      const extracted = await window.extractStudentsFromPDF(file);
      const groups = extracted.groups || [];
      
      if (groups.length === 0) {
        alert('No recognizable student groups found in PDF. Make sure it contains text like "CSE 1 to 60".');
        return;
      }

      let successCount = 0;
      for (const g of groups) {
        const { error } = await _supabase.from('student_groups').insert({
          user_id: currentUser.id,
          department: g.dept,
          roll_from: g.from,
          roll_to: g.to
        });
        if (!error) successCount++;
      }
      
      alert(`PDF Scanned! Successfully saved ${successCount} groups.`);
      await loadGroups();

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

// ─── Utility ───────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
