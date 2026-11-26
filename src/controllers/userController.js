const userService = require('../services/userService');
const { sendSuccess } = require('../utils/response');

function listUsers(req, res, next) {
  try {
    const users = userService.listUsers({
      activeOnly: req.query.activeOnly === 'true',
    });
    return sendSuccess(res, { users });
  } catch (err) {
    return next(err);
  }
}

function createUser(req, res, next) {
  try {
    const user = userService.createUser(req.body, req.user.id);
    return sendSuccess(res, { user }, 201);
  } catch (err) {
    return next(err);
  }
}

function updateUser(req, res, next) {
  try {
    const user = userService.updateUser(req.params.id, req.body, req.user.id);
    return sendSuccess(res, { user });
  } catch (err) {
    return next(err);
  }
}

function resetPassword(req, res, next) {
  try {
    userService.resetPassword(req.params.id, req.body.password, req.user.id);
    return sendSuccess(res, { message: 'Password updated successfully' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listUsers, createUser, updateUser, resetPassword };
