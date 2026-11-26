const { getDb } = require('../config/database');

function listLeadSources({ activeOnly = false } = {}) {
  const sql = activeOnly
    ? 'SELECT * FROM lead_sources WHERE is_active = 1 ORDER BY name ASC'
    : 'SELECT * FROM lead_sources ORDER BY name ASC';
  return getDb().prepare(sql).all();
}

function createLeadSource(name) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare('INSERT INTO lead_sources (name, is_active, created_at) VALUES (?, 1, ?)')
    .run(name, now);
  return getDb().prepare('SELECT * FROM lead_sources WHERE id = ?').get(info.lastInsertRowid);
}

function updateLeadSource(id, { name, is_active }) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM lead_sources WHERE id = ?').get(id);
  if (!existing) return null;

  db.prepare('UPDATE lead_sources SET name = ?, is_active = ? WHERE id = ?').run(
    name ?? existing.name,
    is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
    id
  );
  return db.prepare('SELECT * FROM lead_sources WHERE id = ?').get(id);
}

function getAllSettings() {
  const rows = getDb().prepare('SELECT key, value, updated_at FROM app_settings').all();
  const settings = {};
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return settings;
}

function upsertSetting(key, value) {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .run(key, String(value), now);
}

module.exports = {
  listLeadSources,
  createLeadSource,
  updateLeadSource,
  getAllSettings,
  upsertSetting,
};
