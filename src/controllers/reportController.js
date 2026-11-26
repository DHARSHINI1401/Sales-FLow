const reportService = require('../services/reportService');
const { sendSuccess } = require('../utils/response');

function getDashboardSummary(req, res, next) {
  try {
    const summary = reportService.getDashboardSummary(req.query, req.user);
    return sendSuccess(res, summary);
  } catch (err) {
    return next(err);
  }
}

function getLeadsReport(req, res, next) {
  try {
    const report = reportService.getLeadsReport(req.query, req.user);
    return sendSuccess(res, report);
  } catch (err) {
    return next(err);
  }
}

function getPipelineReport(req, res, next) {
  try {
    const report = reportService.getPipelineReport(req.query, req.user);
    return sendSuccess(res, report);
  } catch (err) {
    return next(err);
  }
}

function getConversionReport(req, res, next) {
  try {
    const report = reportService.getConversionReport(req.query, req.user);
    return sendSuccess(res, report);
  } catch (err) {
    return next(err);
  }
}

function exportCsv(req, res, next) {
  try {
    const csv = reportService.exportCsv(req.query, req.user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="salesflow-report.csv"'
    );
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboardSummary,
  getLeadsReport,
  getPipelineReport,
  getConversionReport,
  exportCsv,
};
