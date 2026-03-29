/* =============================================
   ExamGuard AI — dashboard.js
   Session protection, logout, and live stats.
   ============================================= */

// ─── Supabase Initialization ──────────────────────────────────────────────────
const SUPABASE_URL      = 'https://lkehvgbfofnmpscdubst.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxrZWh2Z2Jmb2ZubXBzY2R1YnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2ODI5NTMsImV4cCI6MjA5MDI1ODk1M30.GwcyfFft2cLmMHFoGWHh_XKBOykXmReiU4fc9myZUEU';

// CDN exposes `supabase` global with { createClient }; use alias to avoid name conflict
const { createClient } = supabase;
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
console.log('%c[ExamGuard Dashboard] Supabase client ready ✓', 'color: #3bcfcf; font-weight: 600;');

// ─── DOM References ───────────────────────────────────────────────────────────
const pageGuard       = document.getElementById('page-guard');
const dashContent     = document.getElementById('dashboard-content');
const userEmailEl     = document.getElementById('user-email');
const userAvatarEl    = document.getElementById('user-avatar');
const logoutBtn       = document.getElementById('logout-btn');
const logoutLabel     = document.getElementById('logout-label');
const logoutSpinner   = document.getElementById('logout-spinner');
const logoutIcon      = document.getElementById('logout-icon');
const dashStatus      = document.getElementById('dash-status');

// ─── Helpers ──────────────────────────────────────────────────────────────────
/** Redirect to login page */
function goToLogin() {
  window.location.href = 'index.html';
}

/** Reveal dashboard content and remove the guard overlay */
function revealDashboard(user) {
  // Populate user info
  const email = user?.email ?? 'Unknown user';
  userEmailEl.textContent = email;
  userAvatarEl.textContent = email.charAt(0).toUpperCase();

  // Show content, fade out guard
  dashContent.style.display = 'flex';
  pageGuard.classList.add('fade-out');

  // Remove guard from DOM after transition
  setTimeout(() => pageGuard.remove(), 350);

  console.log(`%c[ExamGuard Dashboard] Session verified ✓ (${email})`, 'color: #3bcfcf; font-weight: 600;');

  // Load live stats after revealing dashboard
  loadStats();
}


/** Set the logout button into loading state */
function setLogoutLoading(loading) {
  logoutBtn.disabled = loading;
  logoutIcon.classList.toggle('hidden', loading);
  logoutSpinner.classList.toggle('hidden', !loading);
  logoutLabel.textContent = loading ? 'Signing out…' : 'Logout';
}

/** Show an error message near the logout button */
function showDashError(message) {
  dashStatus.textContent = message;
  dashStatus.classList.add('visible');
  setTimeout(() => dashStatus.classList.remove('visible'), 4000);
}

// ─── Session Guard ────────────────────────────────────────────────────────────
/**
 * Verify session on page load.
 * If no session → redirect to login immediately.
 * If session exists → reveal dashboard and populate user info.
 */
async function guardPage() {
  try {
    const { data: { session }, error } = await _supabase.auth.getSession();

    if (error) {
      console.error('[ExamGuard Dashboard] getSession error:', error.message);
      goToLogin();
      return;
    }

    if (!session) {
      console.warn('[ExamGuard Dashboard] No session found. Redirecting to login.');
      goToLogin();
      return;
    }

    revealDashboard(session.user);

  } catch (err) {
    console.error('[ExamGuard Dashboard] Unexpected error during session check:', err);
    goToLogin();
  }
}

// Run guard immediately
guardPage();

// ─── Auth State Listener ──────────────────────────────────────────────────────
/**
 * If the session is revoked externally (e.g. token expired, signed out from
 * another tab), redirect to login without requiring user action.
 */
_supabase.auth.onAuthStateChange((event, session) => {
  console.log(`[ExamGuard Dashboard] Auth event: ${event}`);
  if (event === 'SIGNED_OUT') {
    goToLogin();
  }
});

// ─── Logout ───────────────────────────────────────────────────────────────────
logoutBtn.addEventListener('click', async () => {
  setLogoutLoading(true);

  try {
    const { error } = await _supabase.auth.signOut();

    if (error) {
      console.error('[ExamGuard Dashboard] Sign out error:', error.message);
      showDashError(error.message);
      setLogoutLoading(false);
      return;
    }

    console.log('[ExamGuard Dashboard] Signed out successfully.');
    // onAuthStateChange will fire SIGNED_OUT and call goToLogin(),
    // but we redirect explicitly here too as a direct guarantee.
    goToLogin();

  } catch (err) {
    console.error('[ExamGuard Dashboard] Unexpected logout error:', err);
    showDashError('Logout failed. Please try again.');
    setLogoutLoading(false);
  }
});

// ─── Live Dashboard Stats ─────────────────────────────────────────────────────
/**
 * Fetch student_groups and classrooms from Supabase in parallel,
 * calculate summary stats, then animate numbers in with a count-up effect.
 */
async function loadStats() {
  const statStudents   = document.getElementById('stat-students');
  const statClassrooms = document.getElementById('stat-classrooms');
  const statInvigilators = document.getElementById('stat-invigilators');
  const statGroups       = document.getElementById('stat-groups');

  try {
    const [groupsRes, roomsRes, invigRes] = await Promise.all([
      _supabase.from('student_groups').select('roll_from, roll_to'),
      _supabase.from('classrooms').select('id'),
      _supabase.from('invigilators').select('id')
    ]);

    // Calculate totals (gracefully ignore errors — tables may not exist yet)
    const groups = groupsRes.data  || [];
    const rooms  = roomsRes.data   || [];
    const invig  = invigRes.data   || [];

    const totalStudents = groups.reduce((s, g) => s + (g.roll_to - g.roll_from + 1), 0);
    const totalRooms    = rooms.length;
    const totalInvig    = invig.length;
    const totalGroups   = groups.length;

    // Animate each stat in
    animateCount(statStudents,     totalStudents);
    animateCount(statClassrooms,   totalRooms);
    animateCount(statInvigilators, totalInvig);
    animateCount(statGroups,       totalGroups);

  } catch (err) {
    // If Supabase tables don't exist yet, show 0 gracefully
    console.warn('[ExamGuard Dashboard] Stats load failed (tables may not exist yet):', err.message);
    [statStudents, statClassrooms, statInvigilators, statGroups].forEach(el => {
      if (el) {
        el.classList.remove('stat-loading');
        el.textContent = '0';
      }
    });
  }
}

/**
 * Animates a number element from 0 to `target` over ~600ms.
 * Removes the shimmer skeleton class when done.
 */
function animateCount(el, target) {
  if (!el) return;
  el.classList.remove('stat-loading');

  if (target === 0) {
    el.textContent = '0';
    return;
  }

  const duration = 600;
  const start    = performance.now();

  function step(now) {
    const elapsed  = now - start;
    const progress = Math.min(elapsed / duration, 1);
    // Ease-out quad
    const eased    = 1 - (1 - progress) * (1 - progress);
    el.textContent = Math.round(eased * target).toLocaleString();
    if (progress < 1) requestAnimationFrame(step);
  }

  requestAnimationFrame(step);
}

