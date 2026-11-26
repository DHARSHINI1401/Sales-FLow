const settingsService = require('../services/settingsService');
const { sendSuccess } = require('../utils/response');

function getOptions(req, res, next) {
  try {
    const options = settingsService.getOptions();
    return sendSuccess(res, options);
  } catch (err) {
    return next(err);
  }
}

function getAdminSettings(req, res, next) {
  try {
    const data = settingsService.getAdminSettings();
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

function addLeadSource(req, res, next) {
  try {
    const source = settingsService.addLeadSource(req.body?.name, req.user.id);
    return sendSuccess(res, { source }, 201);
  } catch (err) {
    return next(err);
  }
}

function updateLeadSource(req, res, next) {
  try {
    const source = settingsService.updateLeadSource(
      req.params.id,
      req.body || {},
      req.user.id
    );
    return sendSuccess(res, { source });
  } catch (err) {
    return next(err);
  }
}

function updateConfig(req, res, next) {
  try {
    const settings = settingsService.updateConfig(req.body || {}, req.user.id);
    return sendSuccess(res, { settings });
  } catch (err) {
    return next(err);
  }
}

function listAuditLogs(req, res, next) {
  try {
    const result = settingsService.listAuditLogs(req.query);
    return sendSuccess(
      res,
      { audit_logs: result.items },
      200,
      {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      }
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOptions,
  getAdminSettings,
  addLeadSource,
  updateLeadSource,
  updateConfig,
  listAuditLogs,
};
