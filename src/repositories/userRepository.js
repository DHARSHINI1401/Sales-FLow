const { getDb } = require('../config/database');

function findByEmail(email) {
  return getDb()
    .prepare(
      'SELECT id, name, email, password_hash, role, is_active, created_at FROM users WHERE email = ?'
    )
    .get(email);
}

function findById(id) {
  return getDb()
    .prepare(
      'SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?'
    )
    .get(id);
}

function findActiveById(id) {
  return getDb()
    .prepare(
      'SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ? AND is_active = 1'
    )
    .get(id);
}

function listAll({ activeOnly = false } = {}) {
  const db = getDb();
  if (activeOnly) {
    return db
      .prepare(
        'SELECT id, name, email, role, is_active, created_at FROM users WHERE is_active = 1 ORDER BY name ASC'
      )
      .all();
  }
  return db
    .prepare(
      'SELECT id, name, email, role, is_active, created_at FROM users ORDER BY created_at DESC'
    )
    .all();
}

function create({ name, email, password_hash, role, is_active }) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name, email, password_hash, role, is_active ? 1 : 0, now);
  return findById(info.lastInsertRowid);
}

function update(id, fields) {
  const existing = findById(id);
  if (!existing) return null;

  const nextName = fields.name ?? existing.name;
  const nextEmail = fields.email ?? existing.email;
  const nextRole = fields.role ?? existing.role;
  const nextActive =
    fields.is_active !== undefined ? (fields.is_active ? 1 : 0) : existing.is_active;

  getDb()
    .prepare(
      `UPDATE users SET name = ?, email = ?, role = ?, is_active = ? WHERE id = ?`
    )
    .run(nextName, nextEmail, nextRole, nextActive, id);

  return findById(id);
}

function updatePassword(id, passwordHash) {
  const info = getDb()
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(passwordHash, id);
  return info.changes > 0;
}

module.exports = {
  findByEmail,
  findById,
  findActiveById,
  listAll,
  create,
  update,
  updatePassword,
};
