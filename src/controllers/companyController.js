const companyService = require('../services/companyService');
const { sendSuccess } = require('../utils/response');

function listCompanies(req, res, next) {
  try {
    const result = companyService.listCompanies(req.query);
    return sendSuccess(
      res,
      { companies: result.items },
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

function getFilters(req, res, next) {
  try {
    const filters = companyService.getFilters();
    return sendSuccess(res, filters);
  } catch (err) {
    return next(err);
  }
}

function getCompany(req, res, next) {
  try {
    const details = companyService.getCompanyDetails(req.params.id, req.user);
    return sendSuccess(res, details);
  } catch (err) {
    return next(err);
  }
}

function createCompany(req, res, next) {
  try {
    const company = companyService.createCompany(req.body, req.user.id);
    return sendSuccess(res, { company }, 201);
  } catch (err) {
    return next(err);
  }
}

function updateCompany(req, res, next) {
  try {
    const company = companyService.updateCompany(
      req.params.id,
      req.body,
      req.user.id
    );
    return sendSuccess(res, { company });
  } catch (err) {
    return next(err);
  }
}

function archiveCompany(req, res, next) {
  try {
    companyService.archiveCompany(req.params.id, req.user.id);
    return sendSuccess(res, { message: 'Company archived' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCompanies,
  getFilters,
  getCompany,
  createCompany,
  updateCompany,
  archiveCompany,
};
