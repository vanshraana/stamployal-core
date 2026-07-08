const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');
const shopAuth = require('../middleware/shopAuth');

// @route   GET /api/settings/stats
// @desc    Get dashboard metrics for settings cards
// @access  Private (Shop)
router.get('/stats', shopAuth, async (req, res) => {
  const shopId = req.shopId;
  const threshold = req.shop.reward_threshold || 5;

  try {
    // 1. Total Customers count
    const { count: customersCount, error: custErr } = await supabase
      .from('customers')
      .select('*', { count: 'exact', head: true })
      .eq('shop_id', shopId);

    // 2. Stamps Issued count
    const { count: stampsCount, error: stampErr } = await supabase
      .from('stamp_logs')
      .select('*', { count: 'exact', head: true })
      .eq('shop_id', shopId)
      .eq('action', 'stamp_added');

    // 3. Rewards Claimed count
    const { count: redemptionsCount, error: redeemErr } = await supabase
      .from('stamp_logs')
      .select('*', { count: 'exact', head: true })
      .eq('shop_id', shopId)
      .eq('action', 'reward_redeemed');

    // 4. Customers Ready to Redeem
    const { count: readyCount, error: readyErr } = await supabase
      .from('customers')
      .select('*', { count: 'exact', head: true })
      .eq('shop_id', shopId)
      .gte('stamp_count', threshold);

    if (custErr || stampErr || redeemErr || readyErr) {
      console.error('Stats error:', { custErr, stampErr, redeemErr, readyErr });
      return res.status(500).json({ message: 'Error loading dashboard metrics.' });
    }

    res.json({
      customersCount: customersCount || 0,
      stampsAddedCount: stampsCount || 0,
      redemptionsCount: redemptionsCount || 0,
      readyToRedeemCount: readyCount || 0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading stats.' });
  }
});

// @route   GET /api/settings/me
// @desc    Get shop settings profile
// @access  Private (Shop)
router.get('/me', shopAuth, async (req, res) => {
  const shopId = req.shopId;

  try {
    const { data: shop, error } = await supabase
      .from('shops')
      .select('id, name, email, reward_threshold, reward_description, whatsapp_phone_id, whatsapp_token, is_active, subscription_status, google_review_link, use_custom_whatsapp, custom_wa_phone_id, custom_wa_token')
      .eq('id', shopId)
      .single();

    if (error || !shop) {
      return res.status(404).json({ message: 'Shop details not found.' });
    }

    res.json(shop);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading shop profile.' });
  }
});

// @route   PUT /api/settings/me
// @desc    Update shop settings
// @access  Private (Shop)
router.put('/me', shopAuth, async (req, res) => {
  const shopId = req.shopId;
  const { 
    shop_name, 
    reward_threshold, 
    reward_description, 
    is_active, 
    whatsapp_phone_id, 
    whatsapp_token,
    google_review_link
  } = req.body;

  try {
    const updates = {};
    if (shop_name) updates.name = shop_name.trim();
    if (reward_threshold !== undefined) updates.reward_threshold = Number(reward_threshold);
    if (reward_description) updates.reward_description = reward_description.trim();
    if (is_active !== undefined) updates.is_active = !!is_active;
    
    // Allow saving empty strings or actual values for Meta integration
    if (whatsapp_phone_id !== undefined) updates.whatsapp_phone_id = whatsapp_phone_id.trim() || null;
    if (whatsapp_token !== undefined) updates.whatsapp_token = whatsapp_token.trim() || null;
    if (google_review_link !== undefined) updates.google_review_link = google_review_link.trim() || null;

    const { data: updatedShop, error } = await supabase
      .from('shops')
      .update(updates)
      .eq('id', shopId)
      .select('id, name, email, reward_threshold, reward_description, whatsapp_phone_id, whatsapp_token, is_active, subscription_status, google_review_link')
      .single();

    if (error) {
      console.error('Update settings error:', error.message);
      return res.status(500).json({ message: 'Database error updating settings.' });
    }

    res.json(updatedShop);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating settings.' });
  }
});

// @route   PUT /api/settings/whatsapp-settings
// @desc    Update merchant custom WhatsApp credentials
// @access  Private (Shop)
router.put('/whatsapp-settings', shopAuth, async (req, res) => {
  const shopId = req.shopId;
  const { use_custom_whatsapp, custom_wa_phone_id, custom_wa_token } = req.body;

  // Validate custom credentials if custom toggled is true
  if (use_custom_whatsapp === true) {
    if (!custom_wa_phone_id || !custom_wa_phone_id.trim()) {
      return res.status(400).json({ message: 'Custom Phone Number ID is required when enabling custom credentials.' });
    }
    if (!custom_wa_token || !custom_wa_token.trim()) {
      return res.status(400).json({ message: 'Custom Access Token is required when enabling custom credentials.' });
    }
  }

  try {
    const updates = {
      use_custom_whatsapp: !!use_custom_whatsapp,
      custom_wa_phone_id: custom_wa_phone_id ? custom_wa_phone_id.trim() : null,
      custom_wa_token: custom_wa_token ? custom_wa_token.trim() : null
    };

    const { data: updatedShop, error } = await supabase
      .from('shops')
      .update(updates)
      .eq('id', shopId)
      .select('id, use_custom_whatsapp, custom_wa_phone_id, custom_wa_token')
      .single();

    if (error) {
      console.error('Update WhatsApp credentials error:', error.message);
      return res.status(500).json({ message: 'Database error saving WhatsApp credentials.' });
    }

    res.json(updatedShop);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating WhatsApp credentials.' });
  }
});

module.exports = router;
