const crypto = require('node:crypto');
const { AppError } = require('../utils/httpErrors');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function ensureCsrfToken(req) {
  if (!req.session) return null;
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function rotateCsrfToken(req) {
  if (!req.session) return null;
  req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

function verifyCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // Login creates a new session; logout/authenticated endpoints validate CSRF token
  if (req.path === '/auth/login' || req.originalUrl === '/api/auth/login') {
    return next();
  }

  const sessionToken = req.session && req.session.csrfToken;
  const providedToken =
    req.get('X-CSRF-Token') ||
    req.get('x-csrf-token') ||
    (req.body && req.body._csrf);

  if (!sessionToken || typeof providedToken !== 'string') {
    return next(new AppError(403, 'Invalid or missing CSRF token'));
  }

  const expectedBuf = Buffer.from(sessionToken, 'utf8');
  const providedBuf = Buffer.from(providedToken, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return next(new AppError(403, 'Invalid or missing CSRF token'));
  }

  return next();
}

module.exports = {
  ensureCsrfToken,
  rotateCsrfToken,
  verifyCsrf,
};
