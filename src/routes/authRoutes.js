const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimit');
const { validate } = require('../middleware/validation');
const { validateLogin } = require('../validators/authValidator');

const router = express.Router();

router.post('/login', loginLimiter, validate(validateLogin), authController.login);
router.post('/logout', requireAuth, authController.logout);
router.get('/me', requireAuth, authController.me);

module.exports = router;
