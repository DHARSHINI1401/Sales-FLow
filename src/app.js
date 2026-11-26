const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { createSessionMiddleware } = require('./config/session');
const { getDb } = require('./config/database');
const { apiLimiter } = require('./middleware/rateLimit');
const { verifyCsrf } = require('./middleware/csrf');
const { notFoundHandler, errorHandler } = require('./middleware/errors');
const apiRoutes = require('./routes');

function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  const isProd = process.env.NODE_ENV === 'production';

  // Security headers (disable HTTPS-only directives on local HTTP dev servers)
  app.use(
    helmet({
      hsts: isProd ? undefined : false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          upgradeInsecureRequests: isProd ? [] : null,
        },
      },
    })
  );

  // Optional strict CORS when frontend is hosted separately
  const allowedOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, X-CSRF-Token'
      );
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS'
      );
      if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
      }
    }
    return next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(createSessionMiddleware());

  // API routes with rate limiting and CSRF protection
  app.use('/api', apiLimiter, verifyCsrf, apiRoutes);

  // Static public assets (css, js, assets)
  const publicDir = path.join(__dirname, '..', 'public');
  app.use('/css', express.static(path.join(publicDir, 'css')));
  app.use('/js', express.static(path.join(publicDir, 'js')));
  app.use('/assets', express.static(path.join(publicDir, 'assets')));

  // Page protection helper
  function getActiveSessionUser(req) {
    if (!req.session || !req.session.userId) return null;
    const user = getDb()
      .prepare('SELECT id, role, is_active FROM users WHERE id = ?')
      .get(req.session.userId);
    if (!user || !user.is_active) return null;
    return user;
  }

  function requirePageAuth(adminOnly = false) {
    return (req, res, next) => {
      const user = getActiveSessionUser(req);
      if (!user) {
        return res.redirect('/login');
      }
      if (adminOnly && user.role !== 'Admin') {
        return res.status(403).redirect('/dashboard');
      }
      return next();
    };
  }

  // Public login page
  app.get(['/', '/login', '/pages/login.html'], (req, res) => {
    const user = getActiveSessionUser(req);
    if (req.path === '/' && user) {
      return res.redirect('/dashboard');
    }
    if (req.path === '/') {
      return res.redirect('/login');
    }
    if (user) {
      return res.redirect('/dashboard');
    }
    return res.sendFile(path.join(publicDir, 'pages', 'login.html'));
  });

  // Protected application pages
  const protectedPages = [
    ['dashboard', false],
    ['leads', false],
    ['lead-details', false],
    ['companies', false],
    ['contacts', false],
    ['pipeline', false],
    ['activities', false],
    ['tasks', false],
    ['reports', false],
    ['settings', true],
  ];

  for (const [pageName, adminOnly] of protectedPages) {
    app.get(
      [`/${pageName}`, `/pages/${pageName}.html`],
      requirePageAuth(adminOnly),
      (req, res) => {
        res.sendFile(path.join(publicDir, 'pages', `${pageName}.html`));
      }
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
