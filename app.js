/* =============================================
   ExamGuard AI — app.js
   Supabase authentication: Login + Sign Up live.
   ============================================= */

// ─── Supabase Initialization ──────────────────────────────────────────────────
const SUPABASE_URL = 'https://lkehvgbfofnmpscdubst.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxrZWh2Z2Jmb2ZubXBzY2R1YnN0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2ODI5NTMsImV4cCI6MjA5MDI1ODk1M30.GwcyfFft2cLmMHFoGWHh_XKBOykXmReiU4fc9myZUEU';

// The CDN exposes a global `supabase` object with { createClient }.
// We destructure before const assignment to avoid variable self-reference.
const { createClient } = supabase; // `supabase` here is the CDN global
const _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
console.log('%c[ExamGuard] Supabase client ready ✓', 'color: #6c63ff; font-weight: 600;');

// ─── DOM References ───────────────────────────────────────────────────────────
const authForm = document.getElementById('auth-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const confirmInput = document.getElementById('confirm-password');
const nameInput = document.getElementById('full-name');
const nameGroup = document.getElementById('name-group');
const confirmGroup = document.getElementById('confirm-group');

const submitBtn = document.getElementById('submit-btn');
const btnLabel = document.getElementById('btn-label');
const btnSpinner = document.getElementById('btn-spinner');
const switchBtn = document.getElementById('switch-btn');
const forgotPwLink = document.getElementById('forgot-pw-link');
const forgotPwWrap = document.getElementById('forgot-pw-wrap');
const backToLoginBtn = document.getElementById('back-to-login-btn');
const passwordGroup = document.getElementById('password').closest('.form-group');

const formTitle = document.getElementById('form-title');
const formSubtitle = document.getElementById('form-subtitle');
const statusMsg = document.getElementById('status-msg');

const togglePwBtn = document.getElementById('toggle-pw');
const eyeOpen = document.getElementById('eye-open');
const eyeClosed = document.getElementById('eye-closed');

const yearSpan = document.getElementById('year');

// ─── State ────────────────────────────────────────────────────────────────────
let isSignUpMode = false;
let isForgotPasswordMode = false;

// ─── Initialize ───────────────────────────────────────────────────────────────
yearSpan.textContent = new Date().getFullYear();

// ─── Session Handling ─────────────────────────────────────────────────────────
/**
 * Check for an existing Supabase session on page load.
 * If the user is already authenticated, redirect immediately to the dashboard.
 * This covers hard refreshes — Supabase restores the session from its own
 * internal storage (not localStorage managed by us).
 */
async function checkSession() {
  const { data: { session }, error } = await _supabase.auth.getSession();

  if (error) {
    console.warn('[ExamGuard] Session check error:', error.message);
    return;
  }

  if (session) {
    console.log('[ExamGuard] Active session found, redirecting to dashboard…', session.user.email);
    window.location.href = 'dashboard.html';
  } else {
    console.log('[ExamGuard] No active session. Showing login page.');
  }
}

// Run session check immediately on load
checkSession();

/**
 * Subscribe to auth state changes.
 * Catches the SIGNED_IN event that fires after a successful login/signup,
 * ensuring the redirect happens even if signInWithPassword resolves before
 * the session is fully propagated.
 */
_supabase.auth.onAuthStateChange((event, session) => {
  console.log(`[ExamGuard] Auth event: ${event}`);
  if (event === 'SIGNED_IN' && session) {
    window.location.href = 'dashboard.html';
  } else if (event === 'PASSWORD_RECOVERY') {
    window.location.href = 'profile.html';
  }
});

// ─── Mode Toggle ──────────────────────────────────────────────────────────────
/**
 * Switch between Login and Sign Up modes.
 */
function setMode(signUp) {
  isSignUpMode = signUp;
  isForgotPasswordMode = false;
  clearStatus();

  passwordGroup.style.display = 'block';
  forgotPwWrap.style.display = 'block';
  switchBtn.classList.remove('hidden');
  backToLoginBtn.classList.add('hidden');

  if (isSignUpMode) {
    formTitle.textContent = 'Create account';
    formSubtitle.textContent = 'Register as an ExamGuard administrator';
    btnLabel.textContent = 'Create Account';
    switchBtn.textContent = 'Switch to Login';

    nameGroup.classList.remove('hidden');
    confirmGroup.classList.remove('hidden');

    nameGroup.style.maxHeight = nameGroup.scrollHeight + 80 + 'px';
    confirmGroup.style.maxHeight = confirmGroup.scrollHeight + 80 + 'px';
    passwordInput.setAttribute('autocomplete', 'new-password');
  } else {
    formTitle.textContent = 'Welcome back';
    formSubtitle.textContent = 'Sign in to your administrator account';
    btnLabel.textContent = 'Sign In';
    switchBtn.textContent = 'Switch to Sign Up';

    nameGroup.classList.add('hidden');
    confirmGroup.classList.add('hidden');

    nameGroup.style.maxHeight = '';
    confirmGroup.style.maxHeight = '';
    passwordInput.setAttribute('autocomplete', 'current-password');
  }

  authForm.reset();
}

function setForgotPasswordMode() {
  isForgotPasswordMode = true;
  isSignUpMode = false;
  clearStatus();

  formTitle.textContent = 'Reset Password';
  formSubtitle.textContent = 'Enter your email to receive a reset link';
  btnLabel.textContent = 'Send Reset Link';
  
  nameGroup.classList.add('hidden');
  confirmGroup.classList.add('hidden');
  passwordGroup.style.display = 'none';
  forgotPwWrap.style.display = 'none';
  
  switchBtn.classList.add('hidden');
  backToLoginBtn.classList.remove('hidden');
  
  authForm.reset();
}

switchBtn.addEventListener('click', () => {
  setMode(!isSignUpMode);
});

forgotPwLink.addEventListener('click', (e) => {
  e.preventDefault();
  setForgotPasswordMode();
});

backToLoginBtn.addEventListener('click', () => {
  setMode(false);
});

// ─── Password Visibility Toggle ───────────────────────────────────────────────
togglePwBtn.addEventListener('click', () => {
  const isPw = passwordInput.type === 'password';
  passwordInput.type = isPw ? 'text' : 'password';
  eyeOpen.classList.toggle('hidden', isPw);
  eyeClosed.classList.toggle('hidden', !isPw);
});

// ─── Status Message Helpers ───────────────────────────────────────────────────
/**
 * Display a status message.
 * @param {string} message - The text to display.
 * @param {'success'|'error'|'info'} type - Visual style.
 */
function showStatus(message, type = 'info') {
  statusMsg.textContent = message;
  statusMsg.className = `status-msg visible ${type}`;
}

/** Hide and clear the status message. */
function clearStatus() {
  statusMsg.className = 'status-msg';
  statusMsg.textContent = '';
}

// ─── Loading State Helpers ────────────────────────────────────────────────────
function setLoading(loading) {
  submitBtn.disabled = loading;
  btnSpinner.classList.toggle('hidden', !loading);
  btnLabel.style.opacity = loading ? '0.6' : '1';
}

// ─── Form Submission (UI only — no auth logic yet) ───────────────────────────
authForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  // ── Basic client-side validation ──
  if (!email) {
    showStatus('Please enter your email address.', 'error');
    emailInput.focus();
    return;
  }

  if (!isValidEmail(email)) {
    showStatus('Please enter a valid email address.', 'error');
    emailInput.focus();
    return;
  }

  if (!isForgotPasswordMode && !password) {
    showStatus('Please enter your password.', 'error');
    passwordInput.focus();
    return;
  }

  if (isSignUpMode) {
    const name = nameInput.value.trim();
    const confirm = confirmInput.value;

    if (!name) {
      showStatus('Please enter your full name.', 'error');
      nameInput.focus();
      return;
    }

    if (password.length < 6) {
      showStatus('Password must be at least 6 characters.', 'error');
      passwordInput.focus();
      return;
    }

    if (password !== confirm) {
      showStatus('Passwords do not match.', 'error');
      confirmInput.focus();
      return;
    }
  }

  setLoading(true);
  clearStatus();

  if (isForgotPasswordMode) {
    // ── Forgot Password ───────────────────────────────────────────────────────
    const { data, error } = await _supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname.replace('index.html', '') + 'profile.html'
    });

    setLoading(false);

    if (error) {
      showStatus(error.message, 'error');
      console.error('[ExamGuard] Reset password error:', error);
    } else {
      showStatus('Password reset link sent to your email!', 'success');
      setTimeout(() => setMode(false), 3000);
    }

  } else if (isSignUpMode) {
    // ── Sign Up ──────────────────────────────────────────────────────────────
    const { data, error } = await _supabase.auth.signUp({ email, password });

    setLoading(false);

    if (error) {
      showStatus(error.message, 'error');
      console.error('[ExamGuard] Sign up error:', error);
    } else {
      console.log('[ExamGuard] Sign up success:', data);
      showStatus('Signup successful, please login.', 'success');
      // Switch back to login mode so the user can sign in immediately
      setMode(false);
    }

  } else {
    // ── Login ─────────────────────────────────────────────────────────────────
    const { data, error } = await _supabase.auth.signInWithPassword({ email, password });

    setLoading(false);

    if (error) {
      showStatus(error.message, 'error');
      console.error('[ExamGuard] Login error:', error);
    } else {
      console.log('[ExamGuard] Login success:', data);
      showStatus('Login successful! Redirecting…', 'success');
      window.location.href = 'dashboard.html';
    }
  }
});

// ─── Utility ──────────────────────────────────────────────────────────────────
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ─── Input: clear status on typing ───────────────────────────────────────────
[emailInput, passwordInput, confirmInput, nameInput].forEach((el) => {
  el.addEventListener('input', clearStatus);
});
