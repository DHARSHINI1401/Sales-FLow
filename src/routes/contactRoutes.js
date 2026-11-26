const express = require('express');
const contactController = require('../controllers/contactController');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const { validate } = require('../middleware/validation');
const { validateContact } = require('../validators/contactValidator');

const router = express.Router();

router.use(requireAuth);

router.get('/', contactController.listContacts);
router.get('/:id', contactController.getContact);
router.post('/', validate(validateContact), contactController.createContact);
router.put('/:id', validate(validateContact), contactController.updateContact);
router.delete(
  '/:id',
  requireRole(ROLES.ADMIN, ROLES.MANAGER),
  contactController.archiveContact
);

module.exports = router;
