const { getDb } = require('../config/database');
const { STAGE_DEFAULT_PROBABILITY } = require('../config/constants');

const SORT_COLUMNS = {
  id: 'l.id',
  title: 'l.title',
  company: 'c.name',
  contact: 'ct.name',
  source: 'l.source',
  status: 'l.status',
  stage: 'l.stage',
  priority: 'l.priority',
  estimated_value: 'l.estimated_value',
  expected_close_date: 'l.expected_close_date',
  created_at: 'l.created_at',
  updated_at: 'l.updated_at',
};

const BASE_SELECT = `
  SELECT l.*,
    c.name AS company_name,
    ct.name AS contact_name,
    ct.email AS contact_email,
    ct.phone AS contact_phone,
    u.name AS owner_name,
    u.email AS owner_email
  FROM leads l
  LEFT JOIN companies c ON c.id = l.company_id
  LEFT JOIN contacts ct ON ct.id = l.contact_id
  LEFT JOIN users u ON u.id = l.owner_id
`;

function findById(id) {
  return getDb().prepare(`${BASE_SELECT} WHERE l.id = ?`).get(id);
}

function findPotentialDuplicates({ company_id, contact_id, excludeLeadId = null }) {
  const db = getDb();
  const matches = [];

  if (contact_id) {
    const contact = db
      .prepare('SELECT email FROM contacts WHERE id = ?')
      .get(contact_id);
    if (contact && contact.email) {
      const sql = excludeLeadId
        ? `SELECT l.id, l.title, l.status, l.stage, ct.email AS contact_email
           FROM leads l
           JOIN contacts ct ON ct.id = l.contact_id
           WHERE LOWER(ct.email) = LOWER(?) AND l.status != 'Archived' AND l.id != ?`
        : `SELECT l.id, l.title, l.status, l.stage, ct.email AS contact_email
           FROM leads l
           JOIN contacts ct ON ct.id = l.contact_id
           WHERE LOWER(ct.email) = LOWER(?) AND l.status != 'Archived'`;
      const rows = excludeLeadId
        ? db.prepare(sql).all(contact.email, excludeLeadId)
        : db.prepare(sql).all(contact.email);
      for (const r of rows) {
        matches.push({ reason: 'email', ...r });
      }
    }
  }

  if (company_id) {
    const sql = excludeLeadId
      ? `SELECT l.id, l.title, l.status, l.stage, c.name AS company_name
         FROM leads l
         JOIN companies c ON c.id = l.company_id
         WHERE l.company_id = ? AND l.status IN ('Open', 'Qualified') AND l.id != ?`
      : `SELECT l.id, l.title, l.status, l.stage, c.name AS company_name
         FROM leads l
         JOIN companies c ON c.id = l.company_id
         WHERE l.company_id = ? AND l.status IN ('Open', 'Qualified')`;
    const rows = excludeLeadId
      ? db.prepare(sql).all(company_id, excludeLeadId)
      : db.prepare(sql).all(company_id);
    for (const r of rows) {
      if (!matches.some((m) => m.id === r.id)) {
        matches.push({ reason: 'company', ...r });
      }
    }
  }

  return matches;
}

function buildWhereClause({
  search,
  status,
  stage,
  source,
  owner_id,
  priority,
  company_id,
  contact_id,
  kpi,
  from,
  to,
  includeArchived,
  scopedOwnerId,
}) {
  const where = [];
  const params = [];

  if (scopedOwnerId) {
    where.push('l.owner_id = ?');
    params.push(Number(scopedOwnerId));
  } else if (owner_id) {
    where.push('l.owner_id = ?');
    params.push(Number(owner_id));
  }

  if (!includeArchived && status !== 'Archived') {
    where.push("l.status != 'Archived'");
  }
  if (status) {
    where.push('l.status = ?');
    params.push(status);
  }
  if (stage) {
    where.push('l.stage = ?');
    params.push(stage);
  }
  if (kpi === 'open') {
    where.push("l.status IN ('Open', 'Qualified') AND l.stage NOT IN ('Won', 'Lost')");
  } else if (kpi === 'qualified') {
    where.push("(l.status = 'Qualified' OR l.stage = 'Qualified')");
  } else if (kpi === 'won') {
    where.push("(l.stage = 'Won' OR l.status = 'Converted')");
  } else if (kpi === 'lost') {
    where.push("(l.stage = 'Lost' OR l.status = 'Lost')");
  }
  if (source) {
    where.push('l.source = ?');
    params.push(source);
  }
  if (priority) {
    where.push('l.priority = ?');
    params.push(priority);
  }
  if (company_id) {
    where.push('l.company_id = ?');
    params.push(Number(company_id));
  }
  if (contact_id) {
    where.push('l.contact_id = ?');
    params.push(Number(contact_id));
  }
  if (from) {
    where.push('l.created_at >= ?');
    params.push(from);
  }
  if (to) {
    const toEnd = to.length === 10 ? `${to}T23:59:59.999Z` : to;
    where.push('l.created_at <= ?');
    params.push(toEnd);
  }
  if (search) {
    where.push(
      '(l.title LIKE ? OR c.name LIKE ? OR ct.name LIKE ? OR ct.email LIKE ? OR ct.phone LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  return {
    whereClause: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params,
  };
}

function list(filters = {}) {
  const db = getDb();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(filters.limit) || 20));
  const sortCol = SORT_COLUMNS[filters.sortBy] || SORT_COLUMNS.created_at;
  const sortDir = String(filters.sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const { whereClause, params } = buildWhereClause(filters);

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN contacts ct ON ct.id = l.contact_id
       ${whereClause}`
    )
    .get(...params);

  const offset = (page - 1) * limit;
  const items = db
    .prepare(
      `${BASE_SELECT}
       ${whereClause}
       ORDER BY ${sortCol} ${sortDir}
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

function createWithHistory(data, actorUserId) {
  const db = getDb();
  const now = new Date().toISOString();
  const stage = data.stage || 'New';
  let status = data.status || 'Open';
  if (stage === 'Won') status = 'Converted';
  else if (stage === 'Lost') status = 'Lost';
  else if (stage === 'Qualified' && status === 'Open') status = 'Qualified';

  const probability =
    data.probability !== undefined
      ? data.probability
      : STAGE_DEFAULT_PROBABILITY[stage] ?? 10;
  const convertedAt = status === 'Converted' ? now : null;

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO leads (
          title, company_id, contact_id, source, status, stage, owner_id,
          priority, estimated_value, probability, expected_close_date,
          loss_reason, converted_at, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.title,
        data.company_id || null,
        data.contact_id || null,
        data.source || 'Website',
        status,
        stage,
        data.owner_id || null,
        data.priority || 'Medium',
        data.estimated_value ?? 0,
        probability,
        data.expected_close_date || null,
        data.loss_reason || null,
        convertedAt,
        data.notes || null,
        now,
        now
      );

    const leadId = info.lastInsertRowid;

    db.prepare(
      `INSERT INTO lead_stage_history (lead_id, old_stage, new_stage, changed_by, notes, changed_at)
       VALUES (?, NULL, ?, ?, ?, ?)`
    ).run(leadId, stage, actorUserId, 'Lead created', now);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      actorUserId,
      'LEAD_CREATED',
      'lead',
      leadId,
      JSON.stringify({ title: data.title, stage, status }),
      now
    );

    return leadId;
  });

  const leadId = tx();
  return findById(leadId);
}

function updateLead(id, fields, actorUserId) {
  const db = getDb();
  const existing = findById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextStage = fields.stage ?? existing.stage;
  let nextStatus = fields.status ?? existing.status;
  let convertedAt = existing.converted_at;

  if (nextStage === 'Won' && existing.stage !== 'Won') {
    nextStatus = 'Converted';
    convertedAt = convertedAt || now;
  } else if (nextStage === 'Lost' && existing.stage !== 'Lost') {
    nextStatus = 'Lost';
  } else if (nextStatus === 'Converted' && !convertedAt) {
    convertedAt = now;
  }

  const nextProbability =
    fields.probability !== undefined
      ? fields.probability
      : nextStage !== existing.stage
        ? STAGE_DEFAULT_PROBABILITY[nextStage] ?? existing.probability
        : existing.probability;

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE leads SET
        title = ?,
        company_id = ?,
        contact_id = ?,
        source = ?,
        status = ?,
        stage = ?,
        owner_id = ?,
        priority = ?,
        estimated_value = ?,
        probability = ?,
        expected_close_date = ?,
        loss_reason = ?,
        converted_at = ?,
        notes = ?,
        updated_at = ?
       WHERE id = ?`
    ).run(
      fields.title ?? existing.title,
      fields.company_id !== undefined ? fields.company_id : existing.company_id,
      fields.contact_id !== undefined ? fields.contact_id : existing.contact_id,
      fields.source ?? existing.source,
      nextStatus,
      nextStage,
      fields.owner_id !== undefined ? fields.owner_id : existing.owner_id,
      fields.priority ?? existing.priority,
      fields.estimated_value !== undefined
        ? fields.estimated_value
        : existing.estimated_value,
      nextProbability,
      fields.expected_close_date !== undefined
        ? fields.expected_close_date
        : existing.expected_close_date,
      fields.loss_reason !== undefined ? fields.loss_reason : existing.loss_reason,
      convertedAt,
      fields.notes !== undefined ? fields.notes : existing.notes,
      now,
      id
    );

    if (nextStage !== existing.stage) {
      db.prepare(
        `INSERT INTO lead_stage_history (lead_id, old_stage, new_stage, changed_by, notes, changed_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, existing.stage, nextStage, actorUserId, 'Updated via lead edit', now);
    }

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      actorUserId,
      'LEAD_UPDATED',
      'lead',
      id,
      JSON.stringify({ stage: nextStage, status: nextStatus }),
      now
    );
  });

  tx();
  return findById(id);
}

function changeStage(id, { stage, loss_reason, notes, probability }, actorUserId) {
  const db = getDb();
  const existing = findById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  let nextStatus = existing.status;
  let convertedAt = existing.converted_at;

  if (stage === 'Won') {
    nextStatus = 'Converted';
    convertedAt = convertedAt || now;
  } else if (stage === 'Lost') {
    nextStatus = 'Lost';
  } else if (stage === 'Qualified') {
    nextStatus = 'Qualified';
  } else if (existing.status === 'Converted' || existing.status === 'Lost') {
    nextStatus = 'Open';
  }

  const nextProbability =
    probability !== undefined
      ? probability
      : STAGE_DEFAULT_PROBABILITY[stage] ?? existing.probability;

  const nextLossReason =
    stage === 'Lost' ? loss_reason ?? existing.loss_reason : existing.loss_reason;

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE leads
       SET stage = ?, status = ?, probability = ?, loss_reason = ?, converted_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(stage, nextStatus, nextProbability, nextLossReason, convertedAt, now, id);

    db.prepare(
      `INSERT INTO lead_stage_history (lead_id, old_stage, new_stage, changed_by, notes, changed_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, existing.stage, stage, actorUserId, notes || null, now);

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      actorUserId,
      'LEAD_STAGE_CHANGED',
      'lead',
      id,
      JSON.stringify({ old_stage: existing.stage, new_stage: stage, status: nextStatus }),
      now
    );
  });

  tx();
  return findById(id);
}

function assignOwner(id, ownerId, actorUserId) {
  const db = getDb();
  const existing = findById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare('UPDATE leads SET owner_id = ?, updated_at = ? WHERE id = ?').run(
      ownerId,
      now,
      id
    );

    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      actorUserId,
      'LEAD_REASSIGNED',
      'lead',
      id,
      JSON.stringify({ old_owner_id: existing.owner_id, new_owner_id: ownerId }),
      now
    );
  });

  tx();
  return findById(id);
}

function archiveLead(id, actorUserId) {
  const db = getDb();
  const existing = findById(id);
  if (!existing) return false;

  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare("UPDATE leads SET status = 'Archived', updated_at = ? WHERE id = ?").run(
      now,
      id
    );
    db.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      actorUserId,
      'LEAD_ARCHIVED',
      'lead',
      id,
      JSON.stringify({ previous_status: existing.status, title: existing.title }),
      now
    );
  });
  tx();
  return true;
}

function getStageHistory(leadId) {
  return getDb()
    .prepare(
      `SELECT h.*, u.name AS changed_by_name
       FROM lead_stage_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.lead_id = ?
       ORDER BY h.changed_at DESC, h.id DESC`
    )
    .all(leadId);
}

module.exports = {
  findById,
  findPotentialDuplicates,
  list,
  createWithHistory,
  updateLead,
  changeStage,
  assignOwner,
  archiveLead,
  getStageHistory,
};
