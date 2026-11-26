const { getDb } = require('../config/database');

const SORT_COLUMNS = {
  name: 'ct.name',
  email: 'ct.email',
  company: 'c.name',
  created_at: 'ct.created_at',
};

function findById(id) {
  return getDb()
    .prepare(
      `SELECT ct.*, c.name AS company_name
       FROM contacts ct
       LEFT JOIN companies c ON c.id = ct.company_id
       WHERE ct.id = ?`
    )
    .get(id);
}

function findActiveById(id) {
  return getDb()
    .prepare('SELECT * FROM contacts WHERE id = ? AND is_archived = 0')
    .get(id);
}

function list({
  search = '',
  company_id = null,
  includeArchived = false,
  sortBy = 'created_at',
  sortDir = 'desc',
  page = 1,
  limit = 20,
}) {
  const db = getDb();
  const where = [];
  const params = [];

  if (!includeArchived) {
    where.push('ct.is_archived = 0');
  }
  if (company_id) {
    where.push('ct.company_id = ?');
    params.push(Number(company_id));
  }
  if (search) {
    where.push(
      '(ct.name LIKE ? OR ct.email LIKE ? OR ct.phone LIKE ? OR ct.job_title LIKE ? OR c.name LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderCol = SORT_COLUMNS[sortBy] || SORT_COLUMNS.created_at;
  const orderDir = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM contacts ct
       LEFT JOIN companies c ON c.id = ct.company_id
       ${whereClause}`
    )
    .get(...params);

  const offset = (page - 1) * limit;
  const items = db
    .prepare(
      `SELECT ct.*, c.name AS company_name
       FROM contacts ct
       LEFT JOIN companies c ON c.id = ct.company_id
       ${whereClause}
       ORDER BY ${orderCol} ${orderDir}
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

function create({ company_id, name, job_title, email, phone, notes }) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare(
      `INSERT INTO contacts (company_id, name, job_title, email, phone, notes, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(
      company_id || null,
      name,
      job_title || null,
      email || null,
      phone || null,
      notes || null,
      now,
      now
    );
  return findById(info.lastInsertRowid);
}

function update(id, fields) {
  const existing = findById(id);
  if (!existing) return null;
  const now = new Date().toISOString();

  getDb()
    .prepare(
      `UPDATE contacts
       SET company_id = ?, name = ?, job_title = ?, email = ?, phone = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      fields.company_id !== undefined ? fields.company_id : existing.company_id,
      fields.name ?? existing.name,
      fields.job_title !== undefined ? fields.job_title : existing.job_title,
      fields.email !== undefined ? fields.email : existing.email,
      fields.phone !== undefined ? fields.phone : existing.phone,
      fields.notes !== undefined ? fields.notes : existing.notes,
      now,
      id
    );

  return findById(id);
}

function archive(id) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare('UPDATE contacts SET is_archived = 1, updated_at = ? WHERE id = ?')
    .run(now, id);
  return info.changes > 0;
}

module.exports = {
  findById,
  findActiveById,
  list,
  create,
  update,
  archive,
};
