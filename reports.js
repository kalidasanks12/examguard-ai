/* =============================================
   ExamGuard AI — reports.js
   Loads saved data from Supabase, runs grid
   seating algorithm, renders print-ready report.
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
    buildReport();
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
const loadingState      = document.getElementById('loading-state');
const reportContent     = document.getElementById('report-content');
const reportTimestamp   = document.getElementById('report-timestamp');
const summaryStats      = document.getElementById('summary-stats');
const summaryTableBody  = document.getElementById('summary-table-body');
const roomsSection      = document.getElementById('rooms-section');
const printBtn          = document.getElementById('print-btn');
const downloadPdfBtn    = document.getElementById('download-pdf-btn');

let fetchedGroups = [];
let fetchedRooms  = [];
let fetchedInvigs = [];

const capacityInput = document.getElementById('capacity-input');

capacityInput.addEventListener('change', () => {
  if (fetchedGroups.length && fetchedRooms.length) {
    try {
      const capacityPerBench = parseInt(capacityInput.value, 10);
      const result = generateGridSeating(fetchedGroups, fetchedRooms, fetchedInvigs, capacityPerBench);
      renderReport(result, fetchedGroups);
    } catch (err) {
      showInfoCard('Cannot generate seating', err.message, false);
    }
  }
});

printBtn.addEventListener('click', () => window.print());

downloadPdfBtn.addEventListener('click', () => {
  const element = document.getElementById('report-content');
  const opt = {
    margin:       10,
    filename:     `Seating_Plan_${new Date().toLocaleDateString().replace(/\//g, '-')}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2, useCORS: true, backgroundColor: '#0d0f1a' },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };

  downloadPdfBtn.disabled = true;
  downloadPdfBtn.innerHTML = '<span class="guard-spinner" style="width:14px;height:14px;border-width:2px;"></span> Generating...';

  html2pdf().set(opt).from(element).save().then(() => {
    downloadPdfBtn.disabled = false;
    downloadPdfBtn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      PDF
    `;
  });
});

// ─── Build Report ───────────────────────────────────────────────────────────────
async function buildReport() {
  loadingState.style.display = 'flex';
  reportContent.style.display = 'none';

  // Fetch student groups, classrooms, and invigilators
  const [groupsRes, roomsRes, invigRes] = await Promise.all([
    _supabase.from('student_groups').select('*').order('department', { ascending: true }),
    _supabase.from('classrooms').select('*').order('name', { ascending: true }),
    _supabase.from('invigilators').select('*').order('name', { ascending: true })
  ]);

  loadingState.style.display = 'none';

  // Handle missing tables / errors
  if (groupsRes.error || roomsRes.error) {
    const err = groupsRes.error || roomsRes.error;
    const isTableMissing = err.code === '42P01' || err.message.includes('does not exist');
    showInfoCard(
      isTableMissing ? 'Database not set up yet' : 'Failed to load data',
      isTableMissing
        ? 'The database tables haven\'t been created yet. Visit the Add Students and Manage Classrooms pages to set them up.'
        : `Error: ${err.message}`,
      isTableMissing
    );
    return;
  }

  fetchedGroups = groupsRes.data || [];
  fetchedRooms  = roomsRes.data  || [];
  fetchedInvigs = invigRes?.data || [];

  if (fetchedGroups.length === 0 && fetchedRooms.length === 0) {
    showInfoCard(
      'No data found',
      'Add student groups and classrooms first, then come back to generate a report.',
      false, true
    );
    return;
  }
  if (fetchedGroups.length === 0) {
    showInfoCard('No student groups', 'Add student groups from the Add Students page first.', false);
    return;
  }
  if (fetchedRooms.length === 0) {
    showInfoCard('No classrooms', 'Add classrooms from the Manage Classrooms page first.', false);
    return;
  }

  // ── Run algorithm ──
  let result;
  try {
    const capacityPerBench = parseInt(document.getElementById('capacity-input').value, 10);
    result = generateGridSeating(fetchedGroups, fetchedRooms, fetchedInvigs, capacityPerBench);
  } catch (err) {
    showInfoCard('Cannot generate seating', err.message, false);
    return;
  }

  // ── Render report ──
  renderReport(result, fetchedGroups);
}

// ─── Grid Seating Algorithm ──────────────────────────────────────────────────────
function generateGridSeating(groups, rooms, invigilators, capacityPerBench) {
  // 1. Gather queues per group
  const queues = groups.map(g => {
    const q = [];
    for (let r = g.roll_from; r <= g.roll_to; r++) {
      q.push({ dept: g.department, roll: r });
    }
    return q;
  });

  // 2. Interleave queues (round-robin)
  const students = [];
  let studentsLeft = true;
  while (studentsLeft) {
    studentsLeft = false;
    for (const q of queues) {
      if (q.length > 0) {
        students.push(q.shift());
        studentsLeft = true;
      }
    }
  }

  const totalSlots = rooms.reduce((s, r) => s + (r.capacity || (r.rows * r.columns)), 0);
  const totalCapacity = totalSlots * capacityPerBench;

  if (students.length === 0) throw new Error('No students found in saved groups.');
  if (totalCapacity === 0)   throw new Error('No capacity found in saved classrooms.');
  if (students.length > totalCapacity) {
    throw new Error(
      `Not enough space! ${students.length} students but only ${totalCapacity} actual slots (${totalSlots} benches × ${capacityPerBench}). Add more classrooms.`
    );
  }

  // Pre-initialize the plan structure for all rooms for balanced filling
  const plan = rooms.map((room, idx) => {
    const rRows = room.rows || 1;
    const rCols = room.columns || 1;
    const rCap  = room.capacity || (rRows * rCols);
    return { 
      room: room.name, 
      rows: rRows, 
      cols: rCols, 
      capacity: rCap,
      invigilator: (invigilators && invigilators[idx % invigilators.length]) || null,
      seats: [] 
    };
  });

  let studentIdx = 0;
  let absoluteSeatCounter = rooms.map(() => 1);

  // Distribute student chunks (1 bench-worth) across rooms in a cycle (Balanced Filling)
  while (studentIdx < students.length) {
    for (let i = 0; i < plan.length; i++) {
        const room = plan[i];
        if (room.seats.length < room.capacity) {
            const seatStudents = [];
            for (let j = 0; j < capacityPerBench; j++) {
                if (studentIdx < students.length) seatStudents.push(students[studentIdx++]);
            }
            if (seatStudents.length > 0) {
               const rNo = Math.floor(room.seats.length / room.cols) + 1;
               const cNo = (room.seats.length % room.cols) + 1;
               room.seats.push({
                 row_no: rNo,
                 column_no: cNo,
                 seat_no: absoluteSeatCounter[i]++,
                 students: seatStudents
               });
            }
        }
    }
    if (studentIdx >= students.length) break;
  }

  // Fill the remaining empty seats across all rooms to complete the report grid
  for (let i = 0; i < plan.length; i++) {
    const room = plan[i];
    while (room.seats.length < room.capacity) {
        const rNo = Math.floor(room.seats.length / room.cols) + 1;
        const cNo = (room.seats.length % room.cols) + 1;
        room.seats.push({
          row_no: rNo,
          column_no: cNo,
          seat_no: absoluteSeatCounter[i]++,
          students: []
        });
    }
  }

  return { plan, totalStudents: students.length, totalCapacity };
}

// ─── Render Report ──────────────────────────────────────────────────────────────
function renderReport({ plan, totalStudents, totalCapacity }, groups) {
  const emptySeats = totalCapacity - totalStudents;
  const now = new Date();
  
  reportTimestamp.innerHTML = `
    <strong>Generated on</strong>
    ${now.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}
    <br>at ${now.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' })}
  `;

  const utilizationPct = Math.round((totalStudents / totalCapacity) * 100);
  summaryStats.innerHTML = `
    <div class="stat-tile">
      <div class="stat-tile-label">Total Students</div>
      <div class="stat-tile-value purple">${totalStudents}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Total Rooms</div>
      <div class="stat-tile-value teal">${plan.length}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Total Seats</div>
      <div class="stat-tile-value teal">${totalCapacity}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Empty Seats</div>
      <div class="stat-tile-value amber">${emptySeats}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Utilization</div>
      <div class="stat-tile-value green">${utilizationPct}%</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Dept Groups</div>
      <div class="stat-tile-value purple">${groups.length}</div>
    </div>
  `;

  summaryTableBody.innerHTML = '';
  for (const r of plan) {
    let seated = 0;
    let empty = 0;
    r.seats.forEach(seat => {
      seated += seat.students.length;
      empty += (capacityPerBench - seat.students.length);
    });
    
    const util = Math.round((seated / (r.capacity * capacityPerBench)) * 100);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        ${escHtml(r.room)}
        ${r.invigilator ? `<br><span style="font-weight:400; color:#525870; font-size:0.75rem;">Invigilator: ${escHtml(r.invigilator.name)}</span>` : ''}
      </td>
      <td><span class="td-badge teal">${r.capacity * capacityPerBench} Slots (${r.capacity} Benches)</span></td>
      <td><span class="td-badge purple">${seated}</span></td>
      <td><span class="td-badge amber">${empty}</span></td>
      <td>
        <div style="display:flex; align-items:center; gap:8px;">
          <div class="util-bar-bg"><div class="util-bar-fill" style="width:${util}%;"></div></div>
          <span style="font-size:0.78rem; color:#8890b0;">${util}%</span>
        </div>
      </td>
    `;
    summaryTableBody.appendChild(tr);
  }

  roomsSection.innerHTML = '';
  const capacityPerBench = parseInt(document.getElementById('capacity-input').value, 10);

  plan.forEach((roomData, roomIdx) => {
    let seated = 0;
    let empty = 0;
    roomData.seats.forEach(seat => {
      seated += seat.students.length;
      empty += (capacityPerBench - seat.students.length);
    });
    const util = Math.round((seated / (roomData.capacity * capacityPerBench)) * 100);

    const block = document.createElement('div');
    block.className = 'classroom-block';
    block.style.animationDelay = `${roomIdx * 0.06}s`;

    const invigBadge = roomData.invigilator 
      ? `<span class="badge" style="background: rgba(251,191,36,0.12); color: #fbbf24; border-color: rgba(251,191,36,0.3);"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>${escHtml(roomData.invigilator.name)}</span>`
      : '';

    block.innerHTML = `
      <div class="classroom-block-header">
        <div class="classroom-block-name">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          ${escHtml(roomData.room)}
          <span style="font-weight:400;font-size:0.82rem;color:#525870;margin-left:6px;">(${roomData.rows}×${roomData.cols} Matrix)</span>
        </div>
        <div class="block-meta">
          ${invigBadge}
          <span class="badge badge-purple">${seated} seated</span>
          ${empty > 0 ? `<span class="badge badge-amber">${empty} empty slots</span>` : '<span class="badge badge-teal">Full</span>'}
          <div class="util-inline">
            <div class="util-inline-bar"><div class="util-inline-fill" style="width:${util}%;"></div></div>
            ${util}%
          </div>
        </div>
      </div>
      <div style="text-align: center; margin: 8px 0 18px 0; padding: 10px; background: rgba(59,207,207,0.06); border: 1px dashed rgba(59,207,207,0.3); border-radius: 8px; color: #3bcfcf; font-weight: 700; letter-spacing: 2px; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; gap: 8px;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
        FRONT DOOR / CHALKBOARD
      </div>
      <div style="display: grid; grid-template-columns: repeat(${roomData.cols}, 1fr); gap: 10px; padding: 16px 20px;">
        ${roomData.seats.map(seat => renderSeat(seat)).join('')}
      </div>
    `;
    roomsSection.appendChild(block);
  });

  reportContent.style.display = 'flex';
  printBtn.disabled = false;
  downloadPdfBtn.disabled = false;
}

function renderSeat(seat) {
  if (seat.students.length === 0) {
    return `
      <div class="bench-cell empty">
        <div class="bench-num">Seat ${seat.seat_no} <span style="font-weight:400; font-size:0.6rem; color:#525870; opacity:0.8;">(R${seat.row_no} C${seat.column_no})</span></div>
        <div class="bench-empty-text">—</div>
      </div>`;
  }

  const occupantsHtml = seat.students.map((s, idx) => {
    const borderTop = idx > 0 ? 'border-top: 1px dotted rgba(255,255,255,0.1); padding-top: 6px; margin-top: 6px;' : '';
    return `
      <div style="${borderTop}">
        <div class="bench-roll">${escHtml(s.dept)} – ${s.roll}</div>
        <div class="bench-dept">${escHtml(s.dept)}</div>
      </div>
    `;
  }).join('');

  return `
    <div class="bench-cell occupied">
      <div class="bench-num">Seat ${seat.seat_no} <span style="font-weight:400; font-size:0.6rem; color:#8890b0; opacity:0.8;">(R${seat.row_no} C${seat.column_no})</span></div>
      ${occupantsHtml}
    </div>`;
}

function showInfoCard(title, message, isSetup = false, showBothLinks = false) {
  const main = document.getElementById('page-main');

  let actionsHtml = '';
  if (isSetup || showBothLinks) {
    actionsHtml = `
      <div class="info-card-actions">
        <a href="students.html" class="btn-action-link primary">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
          Add Students
        </a>
        <a href="classrooms.html" class="btn-action-link secondary">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
          Manage Classrooms
        </a>
      </div>`;
  } else {
    actionsHtml = `
      <div class="info-card-actions">
        <a href="seating.html" class="btn-action-link primary">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
          Generate Seating First
        </a>  
        <a href="dashboard.html" class="btn-action-link secondary">← Dashboard</a>
      </div>`;
  }

  main.innerHTML = `
    <div class="info-card">
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
        <line x1="16" y1="13" x2="8" y2="13"/>
        <line x1="16" y1="17" x2="8" y2="17"/>
      </svg>
      <h3>${escHtml(title)}</h3>
      <p>${escHtml(message)}</p>
      ${actionsHtml}
    </div>
  `;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
