const { getDb } = require('../config/database');

const BASE_SELECT = `
  SELECT t.*,
    l.title AS lead_title,
    l.owner_id AS lead_owner_id,
    u.name AS assigned_to_name,
    cb.name AS created_by_name
  FROM tasks t
  LEFT JOIN leads l ON l.id = t.lead_id
  LEFT JOIN users u ON u.id = t.assigned_to
  LEFT JOIN users cb ON cb.id = t.created_by
`;

function findById(id) {
  return getDb().prepare(`${BASE_SELECT} WHERE t.id = ?`).get(id);
}

function list({
  lead_id,
  assigned_to,
  priority,
  status,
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
    where.push('(t.assigned_to = ? OR l.owner_id = ?)');
    params.push(Number(scopedUserId), Number(scopedUserId));
  } else if (assigned_to) {
    where.push('t.assigned_to = ?');
    params.push(Number(assigned_to));
  }

  if (lead_id) {
    where.push('t.lead_id = ?');
    params.push(Number(lead_id));
  }
  if (priority) {
    where.push('t.priority = ?');
    params.push(priority);
  }
  if (status) {
    where.push('t.status = ?');
    params.push(status);
  }
  if (bucket === 'overdue') {
    where.push("t.status = 'Pending' AND t.due_at IS NOT NULL AND t.due_at < ?");
    params.push(nowIso);
  } else if (bucket === 'upcoming') {
    where.push("t.status = 'Pending' AND (t.due_at IS NULL OR t.due_at >= ?)");
    params.push(nowIso);
  } else if (bucket === 'completed') {
    where.push("t.status = 'Completed'");
  }
  if (from) {
    where.push('t.due_at >= ?');
    params.push(from);
  }
  if (to) {
    const toEnd = to.length === 10 ? `${to}T23:59:59.999Z` : to;
    where.push('t.due_at <= ?');
    params.push(toEnd);
  }
  if (search) {
    where.push('(t.title LIKE ? OR t.description LIKE ? OR l.title LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM tasks t
       LEFT JOIN leads l ON l.id = t.lead_id
       ${whereClause}`
    )
    .get(...params);

  const offset = (page - 1) * limit;
  const items = db
    .prepare(
      `${BASE_SELECT}
       ${whereClause}
       ORDER BY CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END, t.due_at ASC, t.created_at DESC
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
      `INSERT INTO tasks (
        lead_id, assigned_to, created_by, title, description,
        due_at, priority, status, completed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      data.lead_id || null,
      data.assigned_to,
      data.created_by || null,
      data.title,
      data.description || null,
      data.due_at || null,
      data.priority || 'Medium',
      data.status || 'Pending',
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
      `UPDATE tasks SET
        lead_id = ?,
        assigned_to = ?,
        title = ?,
        description = ?,
        due_at = ?,
        priority = ?,
        status = ?,
        completed_at = ?,
        updated_at = ?
       WHERE id = ?`
    )
    .run(
      fields.lead_id !== undefined ? fields.lead_id : existing.lead_id,
      fields.assigned_to !== undefined ? fields.assigned_to : existing.assigned_to,
      fields.title ?? existing.title,
      fields.description !== undefined ? fields.description : existing.description,
      fields.due_at !== undefined ? fields.due_at : existing.due_at,
      fields.priority ?? existing.priority,
      nextStatus,
      completedAt,
      now,
      id
    );

  return findById(id);
}

function remove(id) {
  const info = getDb().prepare('DELETE FROM tasks WHERE id = ?').run(id);
  return info.changes > 0;
}

module.exports = {
  findById,
  list,
  create,
  update,
  remove,
};
