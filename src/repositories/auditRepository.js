const { getDb } = require('../config/database');

function log({ userId, action, entityType, entityId = null, details = null }) {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId || null,
      action,
      entityType,
      entityId,
      details ? JSON.stringify(details) : null,
      now
    );
}

function list({ page = 1, limit = 50, entityType = '', action = '' } = {}) {
  const db = getDb();
  const where = [];
  const params = [];

  if (entityType) {
    where.push('a.entity_type = ?');
    params.push(entityType);
  }
  if (action) {
    where.push('a.action = ?');
    params.push(action);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM audit_logs a ${whereClause}`)
    .get(...params);

  const offset = (page - 1) * limit;
  const items = db
    .prepare(
      `SELECT a.*, u.name AS actor_name, u.email AS actor_email
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ${whereClause}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  return {
    items,
    total: totalRow.total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
  };
}

module.exports = { log, list };
