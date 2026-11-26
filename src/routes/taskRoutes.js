const express = require('express');
const taskController = require('../controllers/taskController');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { validateTask } = require('../validators/taskValidator');

const router = express.Router();

router.use(requireAuth);

router.get('/', taskController.listTasks);
router.post(
  '/',
  validate((req) => validateTask(req, { isUpdate: false })),
  taskController.createTask
);
router.put(
  '/:id',
  validate((req) => validateTask(req, { isUpdate: true })),
  taskController.updateTask
);
router.patch(
  '/:id',
  validate((req) => validateTask(req, { isUpdate: true })),
  taskController.updateTask
);
router.delete('/:id', taskController.deleteTask);

module.exports = router;
