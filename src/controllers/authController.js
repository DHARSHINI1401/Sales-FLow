const authService = require('../services/authService');
const { ensureCsrfToken, rotateCsrfToken } = require('../middleware/csrf');
const { sendSuccess } = require('../utils/response');

function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = authService.login(email, password);

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      const csrfToken = rotateCsrfToken(req);
      return sendSuccess(res, { user, csrfToken });
    });
  } catch (err) {
    return next(err);
  }
}

function logout(req, res, next) {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('salesflow.sid');
    return sendSuccess(res, { message: 'Logged out successfully' });
  });
}

function me(req, res) {
  const csrfToken = ensureCsrfToken(req);
  return sendSuccess(res, { user: req.user, csrfToken });
}

module.exports = { login, logout, me };
