const express = require('express');
const companyController = require('../controllers/companyController');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const { validate } = require('../middleware/validation');
const { validateCompany } = require('../validators/companyValidator');

const router = express.Router();

router.use(requireAuth);

router.get('/', companyController.listCompanies);
router.get('/filters', companyController.getFilters);
router.get('/:id', companyController.getCompany);
router.post('/', validate(validateCompany), companyController.createCompany);
router.put('/:id', validate(validateCompany), companyController.updateCompany);
router.delete(
  '/:id',
  requireRole(ROLES.ADMIN, ROLES.MANAGER),
  companyController.archiveCompany
);

module.exports = router;
