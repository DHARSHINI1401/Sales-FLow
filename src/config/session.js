const session = require('express-session');

function createSessionMiddleware() {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAge = Number(process.env.SESSION_MAX_AGE_MS) || 24 * 60 * 60 * 1000;

  return session({
    name: 'salesflow.sid',
    secret: process.env.SESSION_SECRET || 'salesflow-dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      maxAge,
    },
  });
}

module.exports = { createSessionMiddleware };
