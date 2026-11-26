const { getDb } = require('../config/database');
const { AppError } = require('../utils/httpErrors');

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, 'Authentication required'));
  }

  const db = getDb();
  const user = db
    .prepare(
      'SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?'
    )
    .get(req.session.userId);

  if (!user || !user.is_active) {
    req.session.destroy(() => {});
    return next(new AppError(401, 'Session invalid or user deactivated'));
  }

  req.user = user;
  return next();
}

module.exports = { requireAuth };
