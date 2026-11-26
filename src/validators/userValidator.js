const { VALID_ROLES } = require('../config/constants');
const { cleanString, normalizeEmail, isValidEmail } = require('./commonValidator');

function validateCreateUser(req) {
  const errors = {};
  const name = cleanString(req.body?.name);
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const role = cleanString(req.body?.role) || 'Sales';
  const is_active = req.body?.is_active === undefined ? 1 : req.body.is_active ? 1 : 0;

  if (!name) errors.name = 'Name is required';
  if (!email) errors.email = 'Email is required';
  else if (!isValidEmail(email)) errors.email = 'Enter a valid email address';

  if (!password || typeof password !== 'string' || password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }

  if (!VALID_ROLES.includes(role)) {
    errors.role = `Role must be one of: ${VALID_ROLES.join(', ')}`;
  }

  return {
    errors,
    sanitizedBody: { name, email, password, role, is_active },
  };
}

function validateUpdateUser(req) {
  const errors = {};
  const name = cleanString(req.body?.name);
  const email = req.body?.email !== undefined ? normalizeEmail(req.body.email) : undefined;
  const role = req.body?.role !== undefined ? cleanString(req.body.role) : undefined;
  const is_active =
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : undefined;

  if (req.body?.name !== undefined && !name) {
    errors.name = 'Name cannot be empty';
  }
  if (email !== undefined && (!email || !isValidEmail(email))) {
    errors.email = 'Enter a valid email address';
  }
  if (role !== undefined && !VALID_ROLES.includes(role)) {
    errors.role = `Role must be one of: ${VALID_ROLES.join(', ')}`;
  }

  return {
    errors,
    sanitizedBody: { name, email, role, is_active },
  };
}

function validateResetPassword(req) {
  const errors = {};
  const password = req.body?.password;
  if (!password || typeof password !== 'string' || password.length < 6) {
    errors.password = 'New password must be at least 6 characters';
  }
  return { errors, sanitizedBody: { password } };
}

module.exports = {
  validateCreateUser,
  validateUpdateUser,
  validateResetPassword,
};
