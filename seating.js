/* =============================================
   ExamGuard AI — seating.js
   Session guard + seating arrangement algorithm (Grid-Based)
   ============================================= */

// ─── Supabase Init ─────────────────────────────────────────────────────────────
const SUPABASE_URL      = 'https://lkehvgbfofnmpscdubst.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxrZWh2Z2Jmb2ZubXBzY2R1YnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2ODI5NTMsImV4cCI6MjA5MDI1ODk1M30.GwcyfFft2cLmMHFoGWHh_XKBOykXmReiU4fc9myZUEU';
const { createClient } = supabase;
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ─── Session Guard ─────────────────────────────────────────────────────────────
const pageGuard   = document.getElementById('page-guard');
const pageContent = document.getElementById('page-content');
let currentUser   = null;

async function guardPage() {
  try {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) { window.location.href = 'index.html'; return; }
    currentUser = session.user;
    pageContent.style.display = 'flex';
    pageGuard.classList.add('fade-out');
    setTimeout(() => pageGuard.remove(), 350);
  } catch {
    window.location.href = 'index.html';
  }
}
guardPage();

_supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') window.location.href = 'index.html';
  if (event === 'SIGNED_IN' && session) currentUser = session.user;
});

// ─── Load from Database ─────────────────────────────────────────────────────────
const loadDbBtn      = document.getElementById('load-db-btn');
const loadDbLabel    = document.getElementById('load-db-label');
const loadDbSpinner  = document.getElementById('load-db-spinner');
const loadDbIcon     = document.getElementById('load-db-icon');
const toastEl        = document.getElementById('toast');
const toastMsg       = document.getElementById('toast-msg');
const toastDot       = document.getElementById('toast-dot');
let toastTimer       = null;

function showToast(message, type = 'info') {
  toastMsg.textContent = message;
  toastDot.className = `toast-dot ${type}`;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 3500);
}

async function loadFromDatabase() {
  loadDbBtn.disabled    = true;
  loadDbIcon.classList.add('hidden');
  loadDbSpinner.classList.remove('hidden');
  loadDbLabel.textContent = 'Loading…';

  try {
    const [groupsRes, roomsRes, invigRes] = await Promise.all([
      _supabase.from('student_groups').select('department, roll_from, roll_to').order('department', { ascending: true }),
      _supabase.from('classrooms').select('name, rows, columns').order('name', { ascending: true }),
      _supabase.from('invigilators').select('name, department').order('name', { ascending: true })
    ]);

    const groups = groupsRes.data || [];
    const rooms  = roomsRes.data  || [];
    const invigs = invigRes.data  || [];

    if ((groupsRes.error && groupsRes.error.code === '42P01') ||
        (roomsRes.error  && roomsRes.error.code  === '42P01')) {
      showToast('Database tables not set up yet. Use Add Students and Manage Classrooms first.', 'error');
      return;
    }

    // ── Repopulate student group rows ──
    groupList.innerHTML = '';
    groupCounter = 0;
    if (groups.length > 0) {
      groups.forEach(g => createGroupRow(g.department, g.roll_from, g.roll_to));
    } else {
      createGroupRow();
    }

    // ── Repopulate classroom rows ──
    classroomList.innerHTML = '';
    classroomCounter = 0;
    if (rooms.length > 0) {
      rooms.forEach(r => createClassroomRow(r.name, r.rows, r.columns));
    } else {
      createClassroomRow();
    }

    // ── Repopulate invigilator rows ──
    invigilatorList.innerHTML = '';
    invigilatorCounter = 0;
    if (invigs.length > 0) {
      invigs.forEach(i => createInvigRow(i.name, i.department));
    } else {
      createInvigRow();
    }

    showToast(`Loaded ${groups.length} groups, ${rooms.length} rooms, and ${invigs.length} invigilators ✓`, 'success');
    clearAlert();

  } catch (err) {
    console.error('[ExamGuard Seating] Load error:', err);
    showToast('Failed to load data. Check your connection.', 'error');
  } finally {
    loadDbBtn.disabled   = false;
    loadDbIcon.classList.remove('hidden');
    loadDbSpinner.classList.add('hidden');
    loadDbLabel.textContent = 'Load from Database';
  }
}

function escVal(str) {
  return String(str || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

loadDbBtn.addEventListener('click', loadFromDatabase);

// ─── DOM References ─────────────────────────────────────────────────────────────
const groupList       = document.getElementById('group-list');
const addGroupBtn     = document.getElementById('add-group-btn');
const classroomList   = document.getElementById('classroom-list');
const addClassroomBtn = document.getElementById('add-classroom-btn');
const invigilatorList = document.getElementById('invigilator-list');
const addInvigilatorBtn = document.getElementById('add-invigilator-btn');

const generateBtn     = document.getElementById('generate-btn');
const genBtnLabel     = document.getElementById('gen-btn-label');
const genSpinner      = document.getElementById('gen-spinner');
const inputAlert      = document.getElementById('input-alert');
const resultsEmpty    = document.getElementById('results-empty');
const resultsContainer= document.getElementById('results-container');
const resultsHeader   = document.getElementById('results-header');
const resultsMeta     = document.getElementById('results-meta');

const pdfImportBtn      = document.getElementById('upload-pdf-btn');
const pdfImportInput    = document.getElementById('pdf-upload-input');
const pdfImportSpinner  = document.getElementById('upload-pdf-spinner');
const pdfImportLabel    = document.getElementById('upload-pdf-label');

let groupCounter       = 0;
let classroomCounter   = 0;
let invigilatorCounter = 0;

// ─── Student Group Rows ─────────────────────────────────────────────────────────
function createGroupRow(dept = '', from = '', to = '') {
  groupCounter++;
  const id = groupCounter;
  const row = document.createElement('div');
  row.className = 'group-row';
  row.dataset.id = id;
  row.innerHTML = `
    <input type="text"    id="dept-${id}"  value="${escVal(dept)}" placeholder="e.g. CSE"  aria-label="Department name" />
    <input type="number"  id="from-${id}"  value="${from}" placeholder="1"   min="1" aria-label="Roll number from" />
    <input type="number"  id="to-${id}"    value="${to}" placeholder="60"  min="1" aria-label="Roll number to" />
    <button type="button" class="btn-icon" data-remove-group="${id}" aria-label="Remove group">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    </button>
  `;
  groupList.appendChild(row);
  if (!dept) row.querySelector(`#dept-${id}`).focus();
}

function removeGroupRow(id) {
  const row = groupList.querySelector(`[data-id="${id}"]`);
  if (row) { row.remove(); }
}

addGroupBtn.addEventListener('click', () => createGroupRow());

groupList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-group]');
  if (btn) removeGroupRow(btn.dataset.removeGroup);
});

// ─── Classroom Rows ─────────────────────────────────────────────────────────────
function createClassroomRow(name = '', rCount = '', cCount = '') {
  classroomCounter++;
  const id = classroomCounter;
  const row = document.createElement('div');
  row.className = 'classroom-row';
  row.dataset.id = id;
  row.innerHTML = `
    <input type="text"   id="room-${id}"   value="${escVal(name)}" placeholder="e.g. Hall A" aria-label="Room name" />
    <input type="number" id="rows-${id}" value="${rCount}" placeholder="Rows" min="1"  aria-label="Number of rows" />
    <input type="number" id="cols-${id}" value="${cCount}" placeholder="Cols" min="1"  aria-label="Number of columns" />
    <button type="button" class="btn-icon" data-remove-classroom="${id}" aria-label="Remove classroom">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    </button>
  `;
  classroomList.appendChild(row);
  if (!name) row.querySelector(`#room-${id}`).focus();
}

function removeClassroomRow(id) {
  const row = classroomList.querySelector(`[data-id="${id}"]`);
  if (row) { row.remove(); }
}

addClassroomBtn.addEventListener('click', () => createClassroomRow());

classroomList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-classroom]');
  if (btn) removeClassroomRow(btn.dataset.removeClassroom);
});

// ─── Invigilator Rows ──────────────────────────────────────────────────────────
function createInvigRow(name = '', dept = '') {
  invigilatorCounter++;
  const id = invigilatorCounter;
  const row = document.createElement('div');
  row.className = 'invigilator-row';
  row.dataset.id = id;
  row.innerHTML = `
    <input type="text" id="invig-name-${id}" value="${escVal(name)}" placeholder="e.g. Dr. Brown" />
    <input type="text" id="invig-dept-${id}" value="${escVal(dept)}" placeholder="e.g. CSE" />
    <button type="button" class="btn-icon" data-remove-invig="${id}" aria-label="Remove invigilator">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    </button>
  `;
  invigilatorList.appendChild(row);
  if (!name) row.querySelector(`#invig-name-${id}`).focus();
}

function removeInvigRow(id) {
  invigilatorList.querySelector(`[data-id="${id}"]`)?.remove();
}

addInvigilatorBtn.addEventListener('click', () => createInvigRow());

invigilatorList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove-invig]');
  if (btn) removeInvigRow(btn.dataset.removeInvig);
});

// ─── PDF Import ───────────────────────────────────────────────────────────────
pdfImportBtn.addEventListener('click', () => pdfImportInput.click());

pdfImportInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  pdfImportBtn.disabled = true;
  pdfImportSpinner.classList.remove('hidden');
  pdfImportLabel.textContent = 'Analyzing…';

  try {
    const studentData = await window.extractStudentsFromPDF(file);
    const invigData   = await window.extractInvigilatorsFromPDF(file);

    const { groups, rooms } = studentData;
    const { invigilators }  = invigData;

    if (groups.length > 0) {
      groupList.innerHTML = '';
      groupCounter = 0;
      groups.forEach(g => createGroupRow(g.dept, g.from, g.to));
    }

    if (rooms.length > 0) {
      classroomList.innerHTML = '';
      classroomCounter = 0;
      rooms.forEach(r => {
        createClassroomRow(r.name, r.rows, r.cols);
      });
    }

    if (invigilators && invigilators.length > 0) {
      invigilatorList.innerHTML = '';
      invigilatorCounter = 0;
      invigilators.forEach(i => createInvigRow(i.name, i.dept));
    }

    showToast(`PDF Analyzed! Extracted ${groups.length} groups, ${rooms.length} rooms, and ${invigilators.length} invigilators ✓`, 'success');
    clearAlert();
  } catch (err) {
    console.error(err);
    showToast('Failed to parse PDF', 'error');
  } finally {
    pdfImportBtn.disabled = false;
    pdfImportSpinner.classList.add('hidden');
    pdfImportLabel.textContent = 'PDF Import';
    pdfImportInput.value = '';
  }
});

// ─── Default Rows on Load ───────────────────────────────────────────────────────
createGroupRow();
createClassroomRow();
createInvigRow();

// ─── Validation Helpers ─────────────────────────────────────────────────────────
function showAlert(message, type = 'error') {
  inputAlert.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
  inputAlert.style.display = 'block';
  inputAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function clearAlert() { inputAlert.style.display = 'none'; inputAlert.innerHTML = ''; }

// ─── Parse Inputs ───────────────────────────────────────────────────────────────
function parseGroups() {
  const rows = groupList.querySelectorAll('.group-row');
  const groups = [];
  for (const row of rows) {
    const id   = row.dataset.id;
    const dept = document.getElementById(`dept-${id}`)?.value.trim();
    const from = parseInt(document.getElementById(`from-${id}`)?.value, 10);
    const to   = parseInt(document.getElementById(`to-${id}`)?.value, 10);
    if (!dept) throw new Error('Each student group needs a department name.');
    if (isNaN(from) || from < 1) throw new Error(`"${dept}": "From" roll number must be a positive number.`);
    if (isNaN(to)   || to < 1)   throw new Error(`"${dept}": "To" roll number must be a positive number.`);
    if (to < from) throw new Error(`"${dept}": "To" must be ≥ "From".`);
    groups.push({ dept, from, to });
  }
  if (groups.length === 0) throw new Error('Add at least one student group.');
  return groups;
}

function parseClassrooms() {
  const rows = classroomList.querySelectorAll('.classroom-row');
  const rooms = [];
  for (const row of rows) {
    const id   = row.dataset.id;
    const name = document.getElementById(`room-${id}`)?.value.trim();
    const r    = parseInt(document.getElementById(`rows-${id}`)?.value, 10);
    const c    = parseInt(document.getElementById(`cols-${id}`)?.value, 10);
    if (!name) throw new Error('Each classroom needs a room name.');
    if (isNaN(r) || r < 1) throw new Error(`"${name}": rows must be positive.`);
    if (isNaN(c) || c < 1) throw new Error(`"${name}": cols must be positive.`);
    rooms.push({ name, rows: r, cols: c, capacity: r * c });
  }
  if (rooms.length === 0) throw new Error('Add at least one classroom.');
  return rooms;
}

function parseInvigilators() {
  const rows = invigilatorList.querySelectorAll('.invigilator-row');
  const invigs = [];
  for (const row of rows) {
    const id   = row.dataset.id;
    const name = document.getElementById(`invig-name-${id}`)?.value.trim();
    const dept = document.getElementById(`invig-dept-${id}`)?.value.trim();
    if (name) invigs.push({ name, department: dept });
  }
  return invigs;
}

// ─── Seating Algorithm ──────────────────────────────────────────────────────────
function generateSeating(groups, classrooms, invigilators, capacityPerBench) {
  const queues = groups.map(g => {
    const q = [];
    for (let r = g.from; r <= g.to; r++) { q.push({ dept: g.dept, roll: r }); }
    return q;
  });

  const students = [];
  let studentsLeft = true;
  while (studentsLeft) {
    studentsLeft = false;
    for (const q of queues) {
      if (q.length > 0) { students.push(q.shift()); studentsLeft = true; }
    }
  }

  const totalSlots = classrooms.reduce((s, r) => s + r.capacity, 0);
  const totalCapacity = totalSlots * capacityPerBench;

  if (students.length > totalCapacity) {
    throw new Error(`Not enough capacity! Students: ${students.length}, Capacity: ${totalCapacity}.`);
  }

  // Pre-initialize the plan structure for all rooms
  const plan = classrooms.map((room, idx) => ({
    room: room.name,
    rows: room.rows,
    cols: room.cols,
    capacity: room.capacity,
    invigilator: (invigilators && invigilators[idx % invigilators.length]) || null,
    seats: []
  }));

  let studentIdx = 0;
  let seatIdx = 0;
  let absoluteSeatCounter = classrooms.map(() => 1);

  // Distribute student chunks (1 bench-worth) across rooms in a cycle (Balanced Filling)
  while (studentIdx < students.length) {
    for (let i = 0; i < plan.length; i++) {
        const room = plan[i];
        if (room.seats.length < room.capacity) {
            const seatStudents = [];
            for (let j = 0; j < capacityPerBench; j++) {
                if (studentIdx < students.length) seatStudents.push(students[studentIdx++]);
            }
            // Only add the seat if it or any subsequent room still has students for it
            if (seatStudents.length > 0) {
               const rNo = Math.floor(room.seats.length / room.cols) + 1;
               const cNo = (room.seats.length % room.cols) + 1;
               room.seats.push({ row_no: rNo, column_no: cNo, seat_no: absoluteSeatCounter[i]++, students: seatStudents });
            }
        }
    }
    // Safety break
    if (studentIdx >= students.length) break;
  }

  // Fill the remaining empty seats across all rooms to complete the grid visualization
  for (let i = 0; i < plan.length; i++) {
    const room = plan[i];
    while (room.seats.length < room.capacity) {
        const rNo = Math.floor(room.seats.length / room.cols) + 1;
        const cNo = (room.seats.length % room.cols) + 1;
        room.seats.push({ row_no: rNo, column_no: cNo, seat_no: absoluteSeatCounter[i]++, students: [] });
    }
  }

  return { plan, totalStudents: students.length, totalCapacity };
}

// ─── Render Results ─────────────────────────────────────────────────────────────
function renderResults(plan, totalStudents, totalCapacity, capacityPerBench) {
  resultsMeta.innerHTML = `
    <span class="badge badge-purple">${totalStudents} Students</span>
    <span class="badge badge-teal">${plan.length} Room${plan.length !== 1 ? 's' : ''}</span>
  `;
  resultsContainer.innerHTML = '';

  for (const roomData of plan) {
    let seatedCount = 0;
    let emptyCount = 0;
    roomData.seats.forEach(seat => {
      seatedCount += seat.students.length;
      emptyCount += (capacityPerBench - seat.students.length);
    });

    const block = document.createElement('div');
    block.className = 'classroom-block';
    const invigBadge = roomData.invigilator 
      ? `<span class="badge" style="background: rgba(251,191,36,0.12); color: #fbbf24; border-color: rgba(251,191,36,0.3);"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>${escHtml(roomData.invigilator.name)}</span>`
      : '';

    block.innerHTML = `
      <div class="classroom-block-header">
        <div class="classroom-block-name">${escHtml(roomData.room)} <span style="font-size:0.75rem; color:#525870;">(${roomData.rows}×${roomData.cols})</span></div>
        <div class="classroom-block-meta">${invigBadge} <span class="badge badge-purple">${seatedCount} seated</span></div>
      </div>
      <div style="text-align: center; margin: 8px 20px 18px 20px; padding: 10px; background: rgba(59,207,207,0.06); border: 1px dashed rgba(59,207,207,0.3); border-radius: 8px; color: #3bcfcf; font-weight: 700; letter-spacing: 2px; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; gap: 8px;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
        FRONT DOOR / CHALKBOARD
      </div>
      <div style="display: grid; grid-template-columns: repeat(${roomData.cols}, 1fr); gap: 10px; padding: 16px 20px;">
        ${roomData.seats.map(seat => renderSeatCell(seat, capacityPerBench)).join('')}
      </div>
    `;
    resultsContainer.appendChild(block);
  }
  resultsEmpty.style.display = 'none';
  resultsContainer.style.display = 'flex';
  resultsHeader.style.display = 'flex';
}

function renderSeatCell(seat, capacityPerBench) {
  if (seat.students.length === 0) {
    return `<div class="bench-cell empty"><div class="bench-num">Seat ${seat.seat_no}</div><div class="bench-empty-label">—</div></div>`;
  }
  const occupantsHtml = seat.students.map((s, idx) => `
    <div style="${idx > 0 ? 'border-top:1px dotted rgba(255,255,255,0.1);padding-top:4px;' : ''}">
      <div class="bench-student">${escHtml(s.dept)} – ${s.roll}</div>
    </div>
  `).join('');
  return `<div class="bench-cell occupied"><div class="bench-num">Seat ${seat.seat_no}</div>${occupantsHtml}</div>`;
}

function escHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ─── Generate Button ────────────────────────────────────────────────────────────
generateBtn.addEventListener('click', async () => {
  clearAlert();
  generateBtn.disabled = true;
  genBtnLabel.textContent = 'Generating…';
  genSpinner.classList.remove('hidden');
  try {
    const capacityPerBench = parseInt(document.getElementById('capacity-input').value, 10);
    const groups       = parseGroups();
    const classrooms   = parseClassrooms();
    const invigilators = parseInvigilators();
    const { plan, totalStudents, totalCapacity } = generateSeating(groups, classrooms, invigilators, capacityPerBench);
    renderResults(plan, totalStudents, totalCapacity, capacityPerBench);
  } catch (err) {
    showAlert(err.message);
  } finally {
    generateBtn.disabled = false;
    genBtnLabel.textContent = 'Generate Seating';
    genSpinner.classList.add('hidden');
  }
});
