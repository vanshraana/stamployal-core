const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');
const shopAuth = require('../middleware/shopAuth');

// @route   GET /api/customers
// @desc    Get all customers for the shop with optional search
// @access  Private (Shop)
router.get('/', shopAuth, async (req, res) => {
  const { q } = req.query;
  const shopId = req.shopId;

  try {
    let query = supabase
      .from('customers')
      .select('*')
      .eq('shop_id', shopId)
      .order('last_visit', { ascending: false });

    if (q) {
      const cleanQ = q.trim();
      const cleanPhone = cleanQ.replace(/\s+/g, '');
      // If the query contains digits, filter on phone OR name
      if (/\d/.test(cleanQ)) {
        query = query.or(`phone.ilike.%${cleanPhone}%,name.ilike.%${cleanQ}%`);
      } else {
        query = query.ilike('name', `%${cleanQ}%`);
      }
    }

    const { data: customers, error } = await query;

    if (error) {
      console.error('Fetch customers error:', error.message);
      return res.status(500).json({ message: 'Database error loading customers.' });
    }

    res.json(customers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading customers.' });
  }
});

// @route   GET /api/customers/:id/logs
// @desc    Get transaction logs for a single customer
// @access  Private (Shop)
router.get('/:id/logs', shopAuth, async (req, res) => {
  const { id } = req.params;
  const shopId = req.shopId;

  try {
    // 1. Verify customer belongs to the shop
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('id')
      .eq('id', id)
      .eq('shop_id', shopId)
      .maybeSingle();

    if (customerError || !customer) {
      return res.status(404).json({ message: 'Customer not found or access denied.' });
    }

    // 2. Fetch logs
    const { data: logs, error: logsError } = await supabase
      .from('stamp_logs')
      .select('*')
      .eq('customer_id', id)
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false });

    if (logsError) {
      console.error('Fetch customer logs error:', logsError.message);
      return res.status(500).json({ message: 'Database error loading logs.' });
    }

    res.json(logs);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading customer logs.' });
  }
});

module.exports = router;
