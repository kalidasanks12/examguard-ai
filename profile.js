/* =============================================
   ExamGuard AI — profile.js
   User profile, password change, account delete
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
    populateProfile(currentUser);
  } catch {
    window.location.href = 'index.html';
  }
}
guardPage();

_supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') window.location.href = 'index.html';
  if (event === 'SIGNED_IN' && session) currentUser = session.user;
});

// ─── Populate Profile Info ──────────────────────────────────────────────────────
function populateProfile(user) {
  const email  = user.email || '—';
  const initial = email.charAt(0).toUpperCase();

  document.getElementById('avatar-circle').textContent = initial;
  document.getElementById('avatar-email').textContent  = email;
  document.getElementById('info-email').textContent    = email;

  // Joined date
  const created = user.created_at ? new Date(user.created_at) : null;
  document.getElementById('info-joined').textContent = created
    ? created.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
    : '—';

  // Last sign in
  const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at) : null;
  document.getElementById('info-last-signin').textContent = lastSignIn
    ? lastSignIn.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';

  // Provider
  const provider = user.app_metadata?.provider || 'email';
  document.getElementById('info-provider').textContent =
    provider === 'email' ? 'Email / Password' : provider.charAt(0).toUpperCase() + provider.slice(1);
}

// ─── Password Strength ─────────────────────────────────────────────────────────
const newPwInput    = document.getElementById('new-pw');
const confirmPwInput= document.getElementById('confirm-pw');
const strengthFill  = document.getElementById('strength-fill');
const strengthLabel = document.getElementById('strength-label');
const matchHint     = document.getElementById('match-hint');

function getStrength(pw) {
  let score = 0;
  if (pw.length >= 8)  score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}

const strengthLevels = [
  { label: '',          color: '#525870', width: '0%'   },
  { label: 'Very Weak', color: '#f87171', width: '20%'  },
  { label: 'Weak',      color: '#fb923c', width: '40%'  },
  { label: 'Fair',      color: '#fbbf24', width: '60%'  },
  { label: 'Strong',    color: '#34d399', width: '80%'  },
  { label: 'Very Strong', color: '#2dd4a0', width: '100%' },
];

newPwInput.addEventListener('input', () => {
  const pw    = newPwInput.value;
  const score = pw.length === 0 ? 0 : Math.max(1, getStrength(pw));
  const lvl   = strengthLevels[score] || strengthLevels[0];
  strengthFill.style.width      = lvl.width;
  strengthFill.style.background = lvl.color;
  strengthLabel.textContent     = lvl.label;
  strengthLabel.style.color     = lvl.color;
  checkMatch();
});

confirmPwInput.addEventListener('input', checkMatch);

function checkMatch() {
  const pw  = newPwInput.value;
  const pw2 = confirmPwInput.value;
  if (!pw2) { matchHint.textContent = ''; return; }
  if (pw === pw2) {
    matchHint.textContent = '✓ Passwords match';
    matchHint.style.color = '#2dd4a0';
  } else {
    matchHint.textContent = '✗ Passwords do not match';
    matchHint.style.color = '#f87171';
  }
}

// ─── Toggle Password Visibility ─────────────────────────────────────────────────
function makeToggle(btnId, inputId) {
  const btn   = document.getElementById(btnId);
  const input = document.getElementById(inputId);
  btn.addEventListener('click', () => {
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.innerHTML = isHidden
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
  });
}
makeToggle('toggle-new-pw',     'new-pw');
makeToggle('toggle-confirm-pw', 'confirm-pw');

// ─── Change Password ─────────────────────────────────────────────────────────────
const pwAlert    = document.getElementById('pw-alert');
const changePwBtn= document.getElementById('change-pw-btn');
const pwBtnLabel = document.getElementById('pw-btn-label');
const pwBtnIcon  = document.getElementById('pw-btn-icon');
const pwSpinner  = document.getElementById('pw-spinner');

function showPwAlert(msg, type = 'error') {
  pwAlert.textContent   = msg;
  pwAlert.className     = `form-alert ${type}`;
  pwAlert.style.display = 'block';
}
function clearPwAlert() { pwAlert.style.display = 'none'; }

function setPwLoading(loading) {
  changePwBtn.disabled = loading;
  pwBtnIcon.classList.toggle('hidden', loading);
  pwSpinner.classList.toggle('hidden', !loading);
  pwBtnLabel.textContent = loading ? 'Updating…' : 'Update Password';
}

changePwBtn.addEventListener('click', async () => {
  clearPwAlert();
  const pw  = newPwInput.value;
  const pw2 = confirmPwInput.value;

  if (!pw)          { showPwAlert('Please enter a new password.'); return; }
  if (pw.length < 8){ showPwAlert('Password must be at least 8 characters.'); return; }
  if (pw !== pw2)   { showPwAlert('Passwords do not match.'); return; }
  if (getStrength(pw) < 2) { showPwAlert('Password is too weak. Add numbers or special characters.'); return; }

  setPwLoading(true);
  const { error } = await _supabase.auth.updateUser({ password: pw });
  setPwLoading(false);

  if (error) {
    showPwAlert(error.message);
  } else {
    showPwAlert('Password updated successfully! Please use your new password next time you log in.', 'success');
    newPwInput.value     = '';
    confirmPwInput.value = '';
    strengthFill.style.width = '0%';
    strengthLabel.textContent = '';
    matchHint.textContent = '';
  }
});

// ─── Delete Account ───────────────────────────────────────────────────────────
const deleteAccountBtn  = document.getElementById('delete-account-btn');
const confirmOverlay    = document.getElementById('confirm-overlay');
const deleteConfirmInput= document.getElementById('delete-confirm-input');
const cancelDeleteBtn   = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn  = document.getElementById('confirm-delete-btn');
const deleteSpinner     = document.getElementById('delete-spinner');
const deleteLabel       = document.getElementById('delete-label');

deleteAccountBtn.addEventListener('click', () => {
  deleteConfirmInput.value = '';
  confirmDeleteBtn.disabled = true;
  confirmOverlay.classList.add('visible');
  setTimeout(() => deleteConfirmInput.focus(), 250);
});

deleteConfirmInput.addEventListener('input', () => {
  confirmDeleteBtn.disabled = deleteConfirmInput.value.trim() !== 'DELETE';
});

cancelDeleteBtn.addEventListener('click', () => {
  confirmOverlay.classList.remove('visible');
});

confirmOverlay.addEventListener('click', (e) => {
  if (e.target === confirmOverlay) confirmOverlay.classList.remove('visible');
});

confirmDeleteBtn.addEventListener('click', async () => {
  if (deleteConfirmInput.value.trim() !== 'DELETE') return;

  confirmDeleteBtn.disabled   = true;
  confirmDeleteBtn.textContent = 'Deleting…';

  try {
    // Delete user's data first (cascades via RLS policies)
    await Promise.all([
      _supabase.from('student_groups').delete().eq('user_id', currentUser.id),
      _supabase.from('classrooms').delete().eq('user_id', currentUser.id),
    ]);

    // Sign out — full account deletion requires a server-side admin call,
    // so we sign out and show a message.
    await _supabase.auth.signOut();
    alert('Your data has been deleted and you have been signed out. Contact support to fully remove your account.');
    window.location.href = 'index.html';

  } catch (err) {
    confirmDeleteBtn.disabled    = false;
    confirmDeleteBtn.textContent = 'Delete Account';
    alert('Failed to delete data: ' + err.message);
  }
});

// ─── Keyboard shortcut: Enter to submit password ─────────────────────────────
[newPwInput, confirmPwInput].forEach(el => {
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') changePwBtn.click();
  });
});
