document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const errorBox = document.getElementById('login-error');
  const emailErr = document.getElementById('email-error');
  const passErr = document.getElementById('password-error');
  const submitBtn = document.getElementById('login-submit');

  document.querySelectorAll('[data-demo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [em, pw] = btn.getAttribute('data-demo').split('|');
      emailInput.value = em;
      passwordInput.value = pw;
      emailErr.textContent = '';
      passErr.textContent = '';
      emailInput.classList.remove('input-error');
      passwordInput.classList.remove('input-error');
      errorBox.classList.add('hidden');
    });
  });

  emailInput.addEventListener('input', () => {
    emailErr.textContent = '';
    emailInput.classList.remove('input-error');
  });
  passwordInput.addEventListener('input', () => {
    passErr.textContent = '';
    passwordInput.classList.remove('input-error');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('hidden');
    emailErr.textContent = '';
    passErr.textContent = '';
    emailInput.classList.remove('input-error');
    passwordInput.classList.remove('input-error');

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    let valid = true;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      emailErr.textContent = 'Please enter a valid email address.';
      emailInput.classList.add('input-error');
      valid = false;
    }
    if (!password) {
      passErr.textContent = 'Password is required.';
      passwordInput.classList.add('input-error');
      valid = false;
    }
    if (!valid) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      const res = await window.SalesFlow.request('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      window.SalesFlow.setCsrfToken(res.data.csrfToken);
      window.location.href = '/dashboard';
    } catch (err) {
      errorBox.textContent = err.message || 'Sign in failed.';
      errorBox.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }
  });
});
