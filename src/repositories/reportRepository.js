const { getDb } = require('../config/database');
const { PIPELINE_STAGES } = require('../config/constants');

function getKpiCondition(kpi) {
  switch (kpi) {
    case 'open':
      return "l.status IN ('Open', 'Qualified') AND l.stage NOT IN ('Won', 'Lost')";
    case 'qualified':
      return "(l.status = 'Qualified' OR l.stage = 'Qualified')";
    case 'won':
      return "(l.stage = 'Won' OR l.status = 'Converted')";
    case 'lost':
      return "(l.stage = 'Lost' OR l.status = 'Lost')";
    default:
      return null;
  }
}

function buildLeadFilter({ from, to, owner_id, source, status, kpi, scopedOwnerId }) {
  const where = ["l.status != 'Archived'"];
  const params = [];

  if (scopedOwnerId) {
    where.push('l.owner_id = ?');
    params.push(Number(scopedOwnerId));
  } else if (owner_id) {
    where.push('l.owner_id = ?');
    params.push(Number(owner_id));
  }

  if (source) {
    where.push('l.source = ?');
    params.push(source);
  }
  if (status) {
    where.push('l.status = ?');
    params.push(status);
  }

  const kpiClause = getKpiCondition(kpi);
  if (kpiClause) {
    where.push(kpiClause);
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

  return {
    whereClause: `WHERE ${where.join(' AND ')}`,
    params,
  };
}

function appendDateRange(where, params, column, from, to) {
  if (from) {
    where.push(`${column} >= ?`);
    params.push(from);
  }
  if (to) {
    const toEnd = to.length === 10 ? `${to}T23:59:59.999Z` : to;
    where.push(`${column} <= ?`);
    params.push(toEnd);
  }
}

function getDashboardSummary({
  from,
  to,
  owner_id,
  source,
  kpi,
  scopedOwnerId,
  trendGranularity = 'month',
}) {
  const db = getDb();
  const nowIso = new Date().toISOString();

  // Base filter (without KPI slice) keeps top KPI summary cards comparable
  const baseFilter = buildLeadFilter({
    from,
    to,
    owner_id,
    source,
    scopedOwnerId,
  });

  // Active slice filter (applies selected KPI card filter to charts & recent leads)
  const activeFilter = buildLeadFilter({
    from,
    to,
    owner_id,
    source,
    kpi: kpi && kpi !== 'overdue' ? kpi : '',
    scopedOwnerId,
  });

  const kpis = db
    .prepare(
      `SELECT
        COUNT(*) AS total_leads,
        SUM(CASE WHEN l.status IN ('Open', 'Qualified') AND l.stage NOT IN ('Won', 'Lost') THEN 1 ELSE 0 END) AS open_opportunities,
        SUM(CASE WHEN l.status = 'Qualified' OR l.stage = 'Qualified' THEN 1 ELSE 0 END) AS qualified_leads,
        SUM(CASE WHEN l.stage = 'Won' OR l.status = 'Converted' THEN 1 ELSE 0 END) AS won_deals,
        SUM(CASE WHEN l.stage = 'Lost' OR l.status = 'Lost' THEN 1 ELSE 0 END) AS lost_deals,
        COALESCE(SUM(CASE WHEN l.stage NOT IN ('Won', 'Lost') THEN l.estimated_value ELSE 0 END), 0) AS open_pipeline_value,
        COALESCE(SUM(CASE WHEN l.stage = 'Won' OR l.status = 'Converted' THEN l.estimated_value ELSE 0 END), 0) AS won_value
       FROM leads l
       ${baseFilter.whereClause}`
    )
    .get(...baseFilter.params);

  // Overdue follow-ups (activities)
  const actWhere = ["a.status = 'Pending'", 'a.due_at IS NOT NULL', 'a.due_at < ?'];
  const actParams = [nowIso];
  if (scopedOwnerId) {
    actWhere.push('(a.user_id = ? OR l.owner_id = ?)');
    actParams.push(Number(scopedOwnerId), Number(scopedOwnerId));
  } else if (owner_id) {
    actWhere.push('(a.user_id = ? OR l.owner_id = ?)');
    actParams.push(Number(owner_id), Number(owner_id));
  }
  if (source) {
    actWhere.push('l.source = ?');
    actParams.push(source);
  }
  appendDateRange(actWhere, actParams, 'a.due_at', from, to);

  const overdueFollowupsRow = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM activities a
       LEFT JOIN leads l ON l.id = a.lead_id
       WHERE ${actWhere.join(' AND ')}`
    )
    .get(...actParams);

  // Overdue tasks count
  const taskWhere = ["t.status = 'Pending'", 't.due_at IS NOT NULL', 't.due_at < ?'];
  const taskParams = [nowIso];
  if (scopedOwnerId) {
    taskWhere.push('(t.assigned_to = ? OR l.owner_id = ?)');
    taskParams.push(Number(scopedOwnerId), Number(scopedOwnerId));
  } else if (owner_id) {
    taskWhere.push('(t.assigned_to = ? OR l.owner_id = ?)');
    taskParams.push(Number(owner_id), Number(owner_id));
  }
  if (source) {
    taskWhere.push('l.source = ?');
    taskParams.push(source);
  }
  appendDateRange(taskWhere, taskParams, 't.due_at', from, to);

  const overdueTasksRow = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM tasks t
       LEFT JOIN leads l ON l.id = t.lead_id
       WHERE ${taskWhere.join(' AND ')}`
    )
    .get(...taskParams);

  // Lead trend by week or month
  const periodExpr =
    trendGranularity === 'week'
      ? "strftime('%Y-W%W', l.created_at)"
      : "strftime('%Y-%m', l.created_at)";
  const leadTrend = db
    .prepare(
      `SELECT ${periodExpr} AS period, COUNT(*) AS count
       FROM leads l
       ${activeFilter.whereClause}
       GROUP BY period
       ORDER BY period ASC`
    )
    .all(...activeFilter.params);

  // Source distribution
  const bySource = db
    .prepare(
      `SELECT l.source, COUNT(*) AS count, COALESCE(SUM(l.estimated_value), 0) AS total_value
       FROM leads l
       ${activeFilter.whereClause}
       GROUP BY l.source
       ORDER BY count DESC`
    )
    .all(...activeFilter.params);

  // Stage distribution
  const stageRows = db
    .prepare(
      `SELECT l.stage, COUNT(*) AS count, COALESCE(SUM(l.estimated_value), 0) AS total_value
       FROM leads l
       ${activeFilter.whereClause}
       GROUP BY l.stage`
    )
    .all(...activeFilter.params);
  const stageMap = new Map(stageRows.map((r) => [r.stage, r]));
  const byStage = PIPELINE_STAGES.map((stage) => ({
    stage,
    count: stageMap.get(stage)?.count || 0,
    total_value: stageMap.get(stage)?.total_value || 0,
  }));

  // Upcoming & overdue follow-ups list (top 6; filtered to overdue if kpi === 'overdue')
  const upActWhere = ["a.status = 'Pending'"];
  const upActParams = [];
  if (kpi === 'overdue') {
    upActWhere.push('a.due_at IS NOT NULL', 'a.due_at < ?');
    upActParams.push(nowIso);
  }
  if (scopedOwnerId) {
    upActWhere.push('(a.user_id = ? OR l.owner_id = ?)');
    upActParams.push(Number(scopedOwnerId), Number(scopedOwnerId));
  } else if (owner_id) {
    upActWhere.push('(a.user_id = ? OR l.owner_id = ?)');
    upActParams.push(Number(owner_id), Number(owner_id));
  }
  if (source) {
    upActWhere.push('l.source = ?');
    upActParams.push(source);
  }
  appendDateRange(upActWhere, upActParams, 'a.due_at', from, to);

  const upcomingFollowups = db
    .prepare(
      `SELECT a.*, l.title AS lead_title, u.name AS user_name
       FROM activities a
       LEFT JOIN leads l ON l.id = a.lead_id
       LEFT JOIN users u ON u.id = a.user_id
       WHERE ${upActWhere.join(' AND ')}
       ORDER BY CASE WHEN a.due_at IS NULL THEN 1 ELSE 0 END, a.due_at ASC
       LIMIT 6`
    )
    .all(...upActParams);

  // Upcoming & overdue tasks list (top 6; filtered to overdue if kpi === 'overdue')
  const upTaskWhere = ["t.status = 'Pending'"];
  const upTaskParams = [];
  if (kpi === 'overdue') {
    upTaskWhere.push('t.due_at IS NOT NULL', 't.due_at < ?');
    upTaskParams.push(nowIso);
  }
  if (scopedOwnerId) {
    upTaskWhere.push('(t.assigned_to = ? OR l.owner_id = ?)');
    upTaskParams.push(Number(scopedOwnerId), Number(scopedOwnerId));
  } else if (owner_id) {
    upTaskWhere.push('(t.assigned_to = ? OR l.owner_id = ?)');
    upTaskParams.push(Number(owner_id), Number(owner_id));
  }
  if (source) {
    upTaskWhere.push('l.source = ?');
    upTaskParams.push(source);
  }
  appendDateRange(upTaskWhere, upTaskParams, 't.due_at', from, to);

  const upcomingTasks = db
    .prepare(
      `SELECT t.*, l.title AS lead_title, u.name AS assigned_to_name
       FROM tasks t
       LEFT JOIN leads l ON l.id = t.lead_id
       LEFT JOIN users u ON u.id = t.assigned_to
       WHERE ${upTaskWhere.join(' AND ')}
       ORDER BY CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END, t.due_at ASC
       LIMIT 6`
    )
    .all(...upTaskParams);

  // Recently updated leads
  const recentLeads = db
    .prepare(
      `SELECT l.id, l.title, l.status, l.stage, l.estimated_value, l.updated_at,
         c.name AS company_name, u.name AS owner_name
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN users u ON u.id = l.owner_id
       ${activeFilter.whereClause}
       ORDER BY l.updated_at DESC
       LIMIT 6`
    )
    .all(...activeFilter.params);

  const totalLeads = kpis.total_leads || 0;
  const wonDeals = kpis.won_deals || 0;
  const conversionRate =
    totalLeads > 0 ? Number(((wonDeals / totalLeads) * 100).toFixed(1)) : 0;

  return {
    kpis: {
      total_leads: totalLeads,
      open_opportunities: kpis.open_opportunities || 0,
      qualified_leads: kpis.qualified_leads || 0,
      won_deals: wonDeals,
      lost_deals: kpis.lost_deals || 0,
      overdue_followups: overdueFollowupsRow.count || 0,
      overdue_tasks: overdueTasksRow.count || 0,
      open_pipeline_value: kpis.open_pipeline_value || 0,
      won_value: kpis.won_value || 0,
      conversion_rate: conversionRate,
    },
    active_kpi: kpi || '',
    lead_trend: leadTrend,
    by_source: bySource,
    by_stage: byStage,
    upcoming_followups: upcomingFollowups,
    upcoming_tasks: upcomingTasks,
    recent_leads: recentLeads,
  };
}

function getLeadsReport({ from, to, owner_id, source, status, scopedOwnerId, granularity = 'month' }) {
  const db = getDb();
  const { whereClause, params } = buildLeadFilter({
    from,
    to,
    owner_id,
    source,
    status,
    scopedOwnerId,
  });

  const bySource = db
    .prepare(
      `SELECT l.source, COUNT(*) AS count, COALESCE(SUM(l.estimated_value), 0) AS total_value
       FROM leads l ${whereClause}
       GROUP BY l.source ORDER BY count DESC`
    )
    .all(...params);

  const byStatus = db
    .prepare(
      `SELECT l.status, COUNT(*) AS count, COALESCE(SUM(l.estimated_value), 0) AS total_value
       FROM leads l ${whereClause}
       GROUP BY l.status ORDER BY count DESC`
    )
    .all(...params);

  const byOwner = db
    .prepare(
      `SELECT COALESCE(u.name, 'Unassigned') AS owner_name, l.owner_id,
         COUNT(*) AS count, COALESCE(SUM(l.estimated_value), 0) AS total_value
       FROM leads l
       LEFT JOIN users u ON u.id = l.owner_id
       ${whereClause}
       GROUP BY l.owner_id, owner_name ORDER BY count DESC`
    )
    .all(...params);

  const periodExpr =
    granularity === 'week'
      ? "strftime('%Y-W%W', l.created_at)"
      : "strftime('%Y-%m', l.created_at)";
  const byPeriod = db
    .prepare(
      `SELECT ${periodExpr} AS period, COUNT(*) AS count
       FROM leads l ${whereClause}
       GROUP BY period ORDER BY period ASC`
    )
    .all(...params);

  return { by_source: bySource, by_status: byStatus, by_owner: byOwner, by_period: byPeriod };
}

function getPipelineReport({ from, to, owner_id, source, status, scopedOwnerId }) {
  const db = getDb();
  const { whereClause, params } = buildLeadFilter({
    from,
    to,
    owner_id,
    source,
    status,
    scopedOwnerId,
  });

  const stageRows = db
    .prepare(
      `SELECT l.stage, COUNT(*) AS count,
         COALESCE(SUM(l.estimated_value), 0) AS total_value,
         COALESCE(SUM(l.estimated_value * (l.probability / 100.0)), 0) AS weighted_value
       FROM leads l ${whereClause}
       GROUP BY l.stage`
    )
    .all(...params);
  const stageMap = new Map(stageRows.map((r) => [r.stage, r]));
  const byStage = PIPELINE_STAGES.map((stage) => ({
    stage,
    count: stageMap.get(stage)?.count || 0,
    total_value: stageMap.get(stage)?.total_value || 0,
    weighted_value: Number((stageMap.get(stage)?.weighted_value || 0).toFixed(2)),
  }));

  const byOwner = db
    .prepare(
      `SELECT COALESCE(u.name, 'Unassigned') AS owner_name, l.owner_id,
         COUNT(*) AS count,
         COALESCE(SUM(l.estimated_value), 0) AS total_value,
         COALESCE(SUM(CASE WHEN l.stage = 'Won' OR l.status = 'Converted' THEN l.estimated_value ELSE 0 END), 0) AS won_value
       FROM leads l
       LEFT JOIN users u ON u.id = l.owner_id
       ${whereClause}
       GROUP BY l.owner_id, owner_name
       ORDER BY total_value DESC`
    )
    .all(...params);

  return { by_stage: byStage, by_owner: byOwner };
}

function getConversionReport({ from, to, owner_id, source, status, scopedOwnerId }) {
  const db = getDb();
  const { whereClause, params } = buildLeadFilter({
    from,
    to,
    owner_id,
    source,
    status,
    scopedOwnerId,
  });

  const counts = db
    .prepare(
      `SELECT
        COUNT(*) AS total_leads,
        SUM(CASE WHEN l.stage = 'Won' OR l.status = 'Converted' THEN 1 ELSE 0 END) AS won_count,
        SUM(CASE WHEN l.stage = 'Lost' OR l.status = 'Lost' THEN 1 ELSE 0 END) AS lost_count,
        AVG(CASE
          WHEN (l.stage = 'Won' OR l.status = 'Converted') AND l.converted_at IS NOT NULL
          THEN (julianday(l.converted_at) - julianday(l.created_at))
          ELSE NULL
        END) AS avg_days_to_won,
        AVG(CASE
          WHEN (l.stage = 'Lost' OR l.status = 'Lost')
          THEN (julianday(l.updated_at) - julianday(l.created_at))
          ELSE NULL
        END) AS avg_days_to_lost
       FROM leads l ${whereClause}`
    )
    .get(...params);

  const totalLeads = counts.total_leads || 0;
  const wonCount = counts.won_count || 0;
  const lostCount = counts.lost_count || 0;
  const closedCount = wonCount + lostCount;

  // Documented division-by-zero rule: return 0 when no leads exist
  const conversionRate =
    totalLeads > 0 ? Number(((wonCount / totalLeads) * 100).toFixed(2)) : 0;
  const winRateClosed =
    closedCount > 0 ? Number(((wonCount / closedCount) * 100).toFixed(2)) : 0;

  return {
    total_leads: totalLeads,
    won_count: wonCount,
    lost_count: lostCount,
    conversion_rate: conversionRate,
    win_rate_of_closed: winRateClosed,
    avg_days_to_won:
      counts.avg_days_to_won !== null && counts.avg_days_to_won !== undefined
        ? Number(counts.avg_days_to_won.toFixed(1))
        : null,
    avg_days_to_lost:
      counts.avg_days_to_lost !== null && counts.avg_days_to_lost !== undefined
        ? Number(counts.avg_days_to_lost.toFixed(1))
        : null,
  };
}

function getExportRows({ from, to, owner_id, source, status, scopedOwnerId }) {
  const db = getDb();
  const { whereClause, params } = buildLeadFilter({
    from,
    to,
    owner_id,
    source,
    status,
    scopedOwnerId,
  });

  return db
    .prepare(
      `SELECT l.id, l.title, c.name AS company_name, ct.name AS contact_name,
         ct.email AS contact_email, l.source, l.status, l.stage,
         u.name AS owner_name, l.priority, l.estimated_value,
         l.probability, l.expected_close_date, l.converted_at, l.created_at
       FROM leads l
       LEFT JOIN companies c ON c.id = l.company_id
       LEFT JOIN contacts ct ON ct.id = l.contact_id
       LEFT JOIN users u ON u.id = l.owner_id
       ${whereClause}
       ORDER BY l.created_at DESC`
    )
    .all(...params);
}

module.exports = {
  getDashboardSummary,
  getLeadsReport,
  getPipelineReport,
  getConversionReport,
  getExportRows,
};
