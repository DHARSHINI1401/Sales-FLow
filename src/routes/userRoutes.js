const express = require('express');
const userController = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { ROLES } = require('../config/constants');
const { validate } = require('../middleware/validation');
const {
  validateCreateUser,
  validateUpdateUser,
  validateResetPassword,
} = require('../validators/userValidator');

const router = express.Router();

router.use(requireAuth, requireRole(ROLES.ADMIN));

router.get('/', userController.listUsers);
router.post('/', validate(validateCreateUser), userController.createUser);
router.put('/:id', validate(validateUpdateUser), userController.updateUser);
router.patch(
  '/:id/password',
  validate(validateResetPassword),
  userController.resetPassword
);

module.exports = router;
