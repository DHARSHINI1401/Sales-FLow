const taskService = require('../services/taskService');
const { sendSuccess } = require('../utils/response');

function listTasks(req, res, next) {
  try {
    const result = taskService.listTasks(req.query, req.user);
    return sendSuccess(
      res,
      { tasks: result.items },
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

function createTask(req, res, next) {
  try {
    const task = taskService.createTask(req.body, req.user);
    return sendSuccess(res, { task }, 201);
  } catch (err) {
    return next(err);
  }
}

function updateTask(req, res, next) {
  try {
    const task = taskService.updateTask(req.params.id, req.body, req.user);
    return sendSuccess(res, { task });
  } catch (err) {
    return next(err);
  }
}

function deleteTask(req, res, next) {
  try {
    taskService.deleteTask(req.params.id, req.user);
    return sendSuccess(res, { message: 'Task deleted' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTasks,
  createTask,
  updateTask,
  deleteTask,
};
