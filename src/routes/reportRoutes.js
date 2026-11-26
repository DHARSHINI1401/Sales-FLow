const express = require('express');
const reportController = require('../controllers/reportController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/dashboard/summary', reportController.getDashboardSummary);
router.get('/reports/leads', reportController.getLeadsReport);
router.get('/reports/pipeline', reportController.getPipelineReport);
router.get('/reports/conversion', reportController.getConversionReport);
router.get('/reports/export.csv', reportController.exportCsv);

module.exports = router;
