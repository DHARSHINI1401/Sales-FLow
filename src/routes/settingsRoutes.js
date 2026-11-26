const express = require('express');
const settingsController = require('../controllers/settingsController');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(requireAuth);

// Options endpoint accessible to all logged-in users for form dropdowns
router.get('/meta/options', settingsController.getOptions);

// Admin-only configuration & audit endpoints
router.get('/settings', requireRole(ROLES.ADMIN), settingsController.getAdminSettings);
router.post(
  '/settings/sources',
  requireRole(ROLES.ADMIN),
  settingsController.addLeadSource
);
router.put(
  '/settings/sources/:id',
  requireRole(ROLES.ADMIN),
  settingsController.updateLeadSource
);
router.put(
  '/settings/config',
  requireRole(ROLES.ADMIN),
  settingsController.updateConfig
);
router.get('/audit-logs', requireRole(ROLES.ADMIN), settingsController.listAuditLogs);

module.exports = router;
