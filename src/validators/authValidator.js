const { cleanString, normalizeEmail, isValidEmail } = require('./commonValidator');

function validateLogin(req) {
  const errors = {};
  const email = normalizeEmail(req.body?.email || req.body?.username);
  const password = req.body?.password;

  if (!email) {
    errors.email = 'Email is required';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address';
  }

  if (!password || typeof password !== 'string' || password.length === 0) {
    errors.password = 'Password is required';
  }

  return {
    errors,
    sanitizedBody: { email, password: cleanString(password) || '' },
  };
}

module.exports = { validateLogin };
