const { AppError } = require('../utils/httpErrors');
const { sendError } = require('../utils/response');

function notFoundHandler(req, res) {
  if (req.originalUrl.startsWith('/api')) {
    return sendError(res, 404, 'API endpoint not found');
  }
  return res.status(404).send('Page not found');
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.message, err.errors);
  }

  if (err && err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'Malformed JSON request body');
  }

  if (err && typeof err.code === 'string' && err.code.startsWith('SQLITE_CONSTRAINT')) {
    if (err.message && err.message.includes('UNIQUE')) {
      return sendError(res, 400, 'A record with that unique value already exists');
    }
    if (err.message && err.message.includes('FOREIGN KEY')) {
      return sendError(res, 400, 'Invalid or referenced record cannot be deleted');
    }
    return sendError(res, 400, 'Database constraint violation');
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[Error]', err);
  }
  return sendError(res, 500, 'An unexpected server error occurred');
}

module.exports = { notFoundHandler, errorHandler };
