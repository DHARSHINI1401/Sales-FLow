const { AppError } = require('../utils/httpErrors');

function validate(validatorFn) {
  return (req, res, next) => {
    const result = validatorFn(req);
    if (result && result.errors && Object.keys(result.errors).length > 0) {
      return next(new AppError(400, 'Validation failed', result.errors));
    }
    if (result && result.sanitizedBody) {
      req.body = result.sanitizedBody;
    }
    return next();
  };
}

module.exports = { validate };
