const activityService = require('../services/activityService');
const { sendSuccess } = require('../utils/response');

function listActivities(req, res, next) {
  try {
    const result = activityService.listActivities(req.query, req.user);
    return sendSuccess(
      res,
      { activities: result.items },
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

function createActivity(req, res, next) {
  try {
    const activity = activityService.createActivity(req.body, req.user);
    return sendSuccess(res, { activity }, 201);
  } catch (err) {
    return next(err);
  }
}

function updateActivity(req, res, next) {
  try {
    const activity = activityService.updateActivity(
      req.params.id,
      req.body,
      req.user
    );
    return sendSuccess(res, { activity });
  } catch (err) {
    return next(err);
  }
}

function deleteActivity(req, res, next) {
  try {
    activityService.deleteActivity(req.params.id, req.user);
    return sendSuccess(res, { message: 'Activity deleted' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listActivities,
  createActivity,
  updateActivity,
  deleteActivity,
};
