const settingsRepository = require('../repositories/settingsRepository');
const userRepository = require('../repositories/userRepository');
const auditRepository = require('../repositories/auditRepository');
const {
  LEAD_STATUSES,
  PIPELINE_STAGES,
  PRIORITIES,
  ACTIVITY_TYPES,
  ACTIVITY_TASK_STATUSES,
  DEFAULT_CURRENCY,
} = require('../config/constants');
const { AppError } = require('../utils/httpErrors');

function getOptions() {
  const sources = settingsRepository.listLeadSources({ activeOnly: true });
  const users = userRepository.listAll({ activeOnly: true });
  const settings = settingsRepository.getAllSettings();
  return {
    lead_sources: sources,
    users,
    lead_statuses: LEAD_STATUSES,
    pipeline_stages: PIPELINE_STAGES,
    priorities: PRIORITIES,
    activity_types: ACTIVITY_TYPES,
    activity_task_statuses: ACTIVITY_TASK_STATUSES,
    currency: settings.currency || DEFAULT_CURRENCY,
    duplicate_warning_enabled: settings.duplicate_warning_enabled !== 'false',
  };
}

function getAdminSettings() {
  return {
    lead_sources: settingsRepository.listLeadSources({ activeOnly: false }),
    settings: settingsRepository.getAllSettings(),
  };
}

function addLeadSource(name, actorId) {
  const cleaned = String(name || '').trim();
  if (!cleaned) {
    throw new AppError(400, 'Validation failed', { name: 'Source name is required' });
  }
  const created = settingsRepository.createLeadSource(cleaned);
  auditRepository.log({
    userId: actorId,
    action: 'SOURCE_CREATED',
    entityType: 'lead_source',
    entityId: created.id,
    details: { name: created.name },
  });
  return created;
}

function updateLeadSource(id, payload, actorId) {
  const updated = settingsRepository.updateLeadSource(id, payload);
  if (!updated) {
    throw new AppError(404, 'Lead source not found');
  }
  auditRepository.log({
    userId: actorId,
    action: 'SOURCE_UPDATED',
    entityType: 'lead_source',
    entityId: Number(id),
    details: payload,
  });
  return updated;
}

function updateConfig(payload, actorId) {
  if (payload.duplicate_warning_enabled !== undefined) {
    settingsRepository.upsertSetting(
      'duplicate_warning_enabled',
      payload.duplicate_warning_enabled ? 'true' : 'false'
    );
  }
  if (payload.currency) {
    settingsRepository.upsertSetting('currency', String(payload.currency).trim().toUpperCase());
  }
  auditRepository.log({
    userId: actorId,
    action: 'SETTINGS_UPDATED',
    entityType: 'settings',
    details: payload,
  });
  return settingsRepository.getAllSettings();
}

function listAuditLogs(query) {
  return auditRepository.list({
    page: Math.max(1, Number(query.page) || 1),
    limit: Math.min(100, Math.max(1, Number(query.limit) || 50)),
    entityType: query.entity_type || '',
    action: query.action || '',
  });
}

module.exports = {
  getOptions,
  getAdminSettings,
  addLeadSource,
  updateLeadSource,
  updateConfig,
  listAuditLogs,
};
