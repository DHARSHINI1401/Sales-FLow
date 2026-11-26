const express = require('express');
const leadController = require('../controllers/leadController');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const { validate } = require('../middleware/validation');
const {
  validateLead,
  validateStageChange,
  validateOwnerChange,
} = require('../validators/leadValidator');

const router = express.Router();

router.use(requireAuth);

router.get('/', leadController.listLeads);
router.post(
  '/',
  validate((req) => validateLead(req, { isUpdate: false })),
  leadController.createLead
);
router.get('/:id', leadController.getLead);
router.put(
  '/:id',
  validate((req) => validateLead(req, { isUpdate: true })),
  leadController.updateLead
);
router.delete('/:id', leadController.archiveLead);
router.patch(
  '/:id/stage',
  validate(validateStageChange),
  leadController.changeStage
);
router.patch(
  '/:id/owner',
  requireRole(ROLES.ADMIN, ROLES.MANAGER),
  validate(validateOwnerChange),
  leadController.assignOwner
);
router.get('/:id/history', leadController.getLeadHistory);

module.exports = router;
