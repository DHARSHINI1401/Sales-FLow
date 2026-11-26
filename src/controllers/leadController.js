const leadService = require('../services/leadService');
const { sendSuccess } = require('../utils/response');

function listLeads(req, res, next) {
  try {
    const result = leadService.listLeads(req.query, req.user);
    return sendSuccess(
      res,
      { leads: result.items },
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

function getLead(req, res, next) {
  try {
    const details = leadService.getLeadById(req.params.id, req.user);
    return sendSuccess(res, details);
  } catch (err) {
    return next(err);
  }
}

function createLead(req, res, next) {
  try {
    const lead = leadService.createLead(req.body, req.user);
    return sendSuccess(res, { lead }, 201);
  } catch (err) {
    return next(err);
  }
}

function updateLead(req, res, next) {
  try {
    const lead = leadService.updateLead(req.params.id, req.body, req.user);
    return sendSuccess(res, { lead });
  } catch (err) {
    return next(err);
  }
}

function changeStage(req, res, next) {
  try {
    const lead = leadService.changeStage(req.params.id, req.body, req.user);
    return sendSuccess(res, { lead });
  } catch (err) {
    return next(err);
  }
}

function assignOwner(req, res, next) {
  try {
    const lead = leadService.assignOwner(
      req.params.id,
      req.body.owner_id,
      req.user
    );
    return sendSuccess(res, { lead });
  } catch (err) {
    return next(err);
  }
}

function archiveLead(req, res, next) {
  try {
    leadService.archiveLead(req.params.id, req.user);
    return sendSuccess(res, { message: 'Lead archived' });
  } catch (err) {
    return next(err);
  }
}

function getLeadHistory(req, res, next) {
  try {
    const history = leadService.getLeadHistory(req.params.id, req.user);
    return sendSuccess(res, history);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listLeads,
  getLead,
  createLead,
  updateLead,
  changeStage,
  assignOwner,
  archiveLead,
  getLeadHistory,
};
