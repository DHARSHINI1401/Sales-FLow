const rateLimit = require('express-rate-limit');

const isTest = () => process.env.NODE_ENV === 'test';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest() && process.env.ENABLE_RATE_LIMIT_TEST !== 'true',
  message: {
    success: false,
    message: 'Too many login attempts. Please try again later.',
  },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest(),
  message: {
    success: false,
    message: 'Too many requests. Please slow down.',
  },
});

module.exports = { loginLimiter, apiLimiter };
