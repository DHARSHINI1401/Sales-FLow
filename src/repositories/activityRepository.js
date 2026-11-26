const { getDb } = require('../config/database');

const BASE_SELECT = `
  SELECT a.*,
    l.title AS lead_title,
    l.owner_id AS lead_owner_id,
    c.name AS company_name,
    ct.name AS contact_name,
    u.name AS user_name
  FROM activities a
  LEFT JOIN leads l ON l.id = a.lead_id
  LEFT JOIN companies c ON c.id = l.company_id
  LEFT JOIN contacts ct ON ct.id = COALESCE(a.contact_id, l.contact_id)
  LEFT JOIN users u ON u.id = a.user_id
`;

function findById(id) {
  return getDb().prepare(`${BASE_SELECT} WHERE a.id = ?`).get(id);
}

function list({
  lead_id,
  contact_id,
  user_id,
  status,
  type,
  bucket,
  from,
  to,
  search,
  scopedUserId,
  page = 1,
  limit = 50,
}) {
  const db = getDb();
  const where = [];
  const params = [];
  const nowIso = new Date().toISOString();

  if (scopedUserId) {
    where.push('(a.user_id = ? OR l.owner_id = ?)');
    params.push(Number(scopedUserId), Number(scopedUserId));
  } else if (user_id) {
    where.push('a.user_id = ?');
    params.push(Number(user_id));
  }

  if (lead_id) {
    where.push('a.lead_id = ?');
    params.push(Number(lead_id));
  }
  if (contact_id) {
    where.push('a.contact_id = ?');
    params.push(Number(contact_id));
  }
  if (status) {
    where.push('a.status = ?');
    params.push(status);
  }
  if (type) {
    where.push('a.type = ?');
    params.push(type);
  }
  if (bucket === 'overdue') {
    where.push("a.status = 'Pending' AND a.due_at IS NOT NULL AND a.due_at < ?");
    params.push(nowIso);
  } else if (bucket === 'upcoming') {
    where.push("a.status = 'Pending' AND (a.due_at IS NULL OR a.due_at >= ?)");
    params.push(nowIso);
  } else if (bucket === 'completed') {
    where.push("a.status = 'Completed'");
  }
  if (from) {
    where.push('a.due_at >= ?');
    params.push(from);
  }
  if (to) {
    const toEnd = to.length === 10 ? `${to}T23:59:59.999Z` : to;
    where.push('a.due_at <= ?');
    params.push(toEnd);
  }
  if (search) {
    where.push('(a.subject LIKE ? OR a.description LIKE ? OR l.title LIKE ? OR ct.name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM activities a
       LEFT JOIN leads l ON l.id = a.lead_id
       LEFT JOIN contacts ct ON ct.id = COALESCE(a.contact_id, l.contact_id)
       ${whereClause}`
    )
    .get(...params);

  const offset = (page - 1) * limit;
  const items = db
    .prepare(
      `${BASE_SELECT}
       ${whereClause}
       ORDER BY CASE WHEN a.due_at IS NULL THEN 1 ELSE 0 END, a.due_at ASC, a.created_at DESC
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

function create(data) {
  const now = new Date().toISOString();
  const completedAt = data.status === 'Completed' ? now : null;
  const info = getDb()
    .prepare(
      `INSERT INTO activities (
        lead_id, contact_id, user_id, type, subject, description,
        due_at, status, outcome, completed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      data.lead_id || null,
      data.contact_id || null,
      data.user_id,
      data.type || 'Call',
      data.subject,
      data.description || null,
      data.due_at || null,
      data.status || 'Pending',
      data.outcome || null,
      completedAt,
      now,
      now
    );
  return findById(info.lastInsertRowid);
}

function update(id, fields) {
  const existing = findById(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const nextStatus = fields.status ?? existing.status;
  let completedAt = existing.completed_at;
  if (nextStatus === 'Completed' && !completedAt) {
    completedAt = now;
  } else if (nextStatus !== 'Completed') {
    completedAt = null;
  }

  getDb()
    .prepare(
      `UPDATE activities SET
        lead_id = ?,
        contact_id = ?,
        user_id = ?,
        type = ?,
        subject = ?,
        description = ?,
        due_at = ?,
        status = ?,
        outcome = ?,
        completed_at = ?,
        updated_at = ?
       WHERE id = ?`
    )
    .run(
      fields.lead_id !== undefined ? fields.lead_id : existing.lead_id,
      fields.contact_id !== undefined ? fields.contact_id : existing.contact_id,
      fields.user_id !== undefined ? fields.user_id : existing.user_id,
      fields.type ?? existing.type,
      fields.subject ?? existing.subject,
      fields.description !== undefined ? fields.description : existing.description,
      fields.due_at !== undefined ? fields.due_at : existing.due_at,
      nextStatus,
      fields.outcome !== undefined ? fields.outcome : existing.outcome,
      completedAt,
      now,
      id
    );

  return findById(id);
}

function remove(id) {
  const info = getDb().prepare('DELETE FROM activities WHERE id = ?').run(id);
  return info.changes > 0;
}

module.exports = {
  findById,
  list,
  create,
  update,
  remove,
};
