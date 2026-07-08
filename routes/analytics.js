const express = require('express');
const router = express.Router();
const shopAuth = require('../middleware/shopAuth');
const { getMerchantAnalytics } = require('../controllers/analyticsController');

// @route   GET /api/analytics/:merchant_id
// @desc    Get aggregated merchant stamp metrics and customer rates
// @access  Private (Shop/Merchant)
router.get('/:merchant_id', shopAuth, getMerchantAnalytics);

module.exports = router;
