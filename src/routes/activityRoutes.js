const express = require('express');
const activityController = require('../controllers/activityController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { validateActivity } = require('../validators/activityValidator');

const router = express.Router();

router.use(requireAuth);

router.get('/', activityController.listActivities);
router.post(
  '/',
  validate((req) => validateActivity(req, { isUpdate: false })),
  activityController.createActivity
);
router.put(
  '/:id',
  validate((req) => validateActivity(req, { isUpdate: true })),
  activityController.updateActivity
);
router.patch(
  '/:id',
  validate((req) => validateActivity(req, { isUpdate: true })),
  activityController.updateActivity
);
router.delete('/:id', activityController.deleteActivity);

module.exports = router;
