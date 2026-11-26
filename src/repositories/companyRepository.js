const { getDb } = require('../config/database');

const SORT_COLUMNS = {
  name: 'c.name',
  industry: 'c.industry',
  location: 'c.location',
  created_at: 'c.created_at',
};

function findById(id) {
  return getDb()
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM contacts ct WHERE ct.company_id = c.id AND ct.is_archived = 0) AS contact_count,
        (SELECT COUNT(*) FROM leads l WHERE l.company_id = c.id AND l.status != 'Archived') AS lead_count
       FROM companies c
       WHERE c.id = ?`
    )
    .get(id);
}

function findActiveById(id) {
  return getDb()
    .prepare('SELECT * FROM companies WHERE id = ? AND is_archived = 0')
    .get(id);
}

function list({
  search = '',
  industry = '',
  location = '',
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
    where.push('c.is_archived = 0');
  }
  if (search) {
    where.push('(c.name LIKE ? OR c.website LIKE ? OR c.industry LIKE ? OR c.location LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (industry) {
    where.push('c.industry = ?');
    params.push(industry);
  }
  if (location) {
    where.push('c.location LIKE ?');
    params.push(`%${location}%`);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderCol = SORT_COLUMNS[sortBy] || SORT_COLUMNS.created_at;
  const orderDir = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS total FROM companies c ${whereClause}`)
    .get(...params);

  const offset = (page - 1) * limit;
  const items = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM contacts ct WHERE ct.company_id = c.id AND ct.is_archived = 0) AS contact_count,
        (SELECT COUNT(*) FROM leads l WHERE l.company_id = c.id AND l.status != 'Archived') AS lead_count
       FROM companies c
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

function create({ name, website, industry, location, notes }) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare(
      `INSERT INTO companies (name, website, industry, location, notes, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(name, website || null, industry || null, location || null, notes || null, now, now);
  return findById(info.lastInsertRowid);
}

function update(id, fields) {
  const existing = findById(id);
  if (!existing) return null;
  const now = new Date().toISOString();

  getDb()
    .prepare(
      `UPDATE companies
       SET name = ?, website = ?, industry = ?, location = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      fields.name ?? existing.name,
      fields.website !== undefined ? fields.website : existing.website,
      fields.industry !== undefined ? fields.industry : existing.industry,
      fields.location !== undefined ? fields.location : existing.location,
      fields.notes !== undefined ? fields.notes : existing.notes,
      now,
      id
    );

  return findById(id);
}

function archive(id) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare('UPDATE companies SET is_archived = 1, updated_at = ? WHERE id = ?')
    .run(now, id);
  return info.changes > 0;
}

function getDistinctFilters() {
  const db = getDb();
  const industries = db
    .prepare(
      "SELECT DISTINCT industry FROM companies WHERE is_archived = 0 AND industry IS NOT NULL AND industry != '' ORDER BY industry ASC"
    )
    .all()
    .map((r) => r.industry);
  const locations = db
    .prepare(
      "SELECT DISTINCT location FROM companies WHERE is_archived = 0 AND location IS NOT NULL AND location != '' ORDER BY location ASC"
    )
    .all()
    .map((r) => r.location);
  return { industries, locations };
}

module.exports = {
  findById,
  findActiveById,
  list,
  create,
  update,
  archive,
  getDistinctFilters,
};
