const reportRepository = require('../repositories/reportRepository');
const { ROLES } = require('../config/constants');

function getScopedOwner(user) {
  return user.role === ROLES.SALES ? user.id : null;
}

function getDashboardSummary(query, user) {
  return reportRepository.getDashboardSummary({
    from: query.from || '',
    to: query.to || '',
    owner_id: query.owner_id || '',
    source: query.source || '',
    kpi: query.kpi || '',
    scopedOwnerId: getScopedOwner(user),
    trendGranularity: query.granularity === 'week' ? 'week' : 'month',
  });
}

function getLeadsReport(query, user) {
  return reportRepository.getLeadsReport({
    from: query.from || '',
    to: query.to || '',
    owner_id: query.owner_id || '',
    source: query.source || '',
    status: query.status || '',
    scopedOwnerId: getScopedOwner(user),
    granularity: query.granularity === 'week' ? 'week' : 'month',
  });
}

function getPipelineReport(query, user) {
  return reportRepository.getPipelineReport({
    from: query.from || '',
    to: query.to || '',
    owner_id: query.owner_id || '',
    source: query.source || '',
    status: query.status || '',
    scopedOwnerId: getScopedOwner(user),
  });
}

function getConversionReport(query, user) {
  return reportRepository.getConversionReport({
    from: query.from || '',
    to: query.to || '',
    owner_id: query.owner_id || '',
    source: query.source || '',
    status: query.status || '',
    scopedOwnerId: getScopedOwner(user),
  });
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent CSV formula injection in spreadsheet tools
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function exportCsv(query, user) {
  const rows = reportRepository.getExportRows({
    from: query.from || '',
    to: query.to || '',
    owner_id: query.owner_id || '',
    source: query.source || '',
    status: query.status || '',
    scopedOwnerId: getScopedOwner(user),
  });

  const headers = [
    'ID',
    'Lead Title',
    'Company',
    'Contact',
    'Contact Email',
    'Source',
    'Status',
    'Stage',
    'Owner',
    'Priority',
    'Estimated Value',
    'Probability (%)',
    'Expected Close Date',
    'Converted At',
    'Created At',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.title,
        r.company_name,
        r.contact_name,
        r.contact_email,
        r.source,
        r.status,
        r.stage,
        r.owner_name,
        r.priority,
        r.estimated_value,
        r.probability,
        r.expected_close_date,
        r.converted_at,
        r.created_at,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

module.exports = {
  getDashboardSummary,
  getLeadsReport,
  getPipelineReport,
  getConversionReport,
  exportCsv,
};
