const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const supabase = require('../supabaseClient');
const adminAuth = require('../middleware/adminAuth');

const META_API_COST_PER_MESSAGE = 0.0115; // Specified in Step 5

// @route   GET /api/admin/shops
// @desc    Get all shops with computed metrics and platform-wide aggregates
// @access  Private (Admin)
router.get('/shops', adminAuth, async (req, res) => {
  try {
    // 1. Fetch all shops
    const { data: shops, error: fetchShopsErr } = await supabase
      .from('shops')
      .select('id, name, email, subscription_status, reward_threshold, reward_description, whatsapp_phone_id, messages_sent, mrr_fee, is_active, created_at')
      .order('created_at', { ascending: false });

    if (fetchShopsErr) {
      console.error('Fetch shops error:', fetchShopsErr.message);
      return res.status(500).json({ message: 'Database error loading shops.' });
    }

    // 2. Fetch customers count per shop in parallel
    const compiledShops = await Promise.all(
      shops.map(async (shop) => {
        const { count, error: countErr } = await supabase
          .from('customers')
          .select('*', { count: 'exact', head: true })
          .eq('shop_id', shop.id);

        if (countErr) {
          console.error(`Count customers error for shop ${shop.id}:`, countErr.message);
        }

        const customersCount = count || 0;
        const apiCost = (shop.messages_sent || 0) * META_API_COST_PER_MESSAGE;
        const mrrEarned = shop.subscription_status === 'active' ? Number(shop.mrr_fee || 0) : 0;
        const margin = mrrEarned - apiCost;

        return {
          ...shop,
          customersCount,
          apiCost,
          margin
        };
      })
    );

    // 3. Compute aggregated metrics
    let totalTenants = compiledShops.length;
    let activeTenants = 0;
    let totalMRR = 0;
    let totalAPICost = 0;

    compiledShops.forEach(s => {
      if (s.subscription_status === 'active') {
        activeTenants++;
        totalMRR += Number(s.mrr_fee || 0);
      }
      totalAPICost += s.apiCost;
    });

    const netMargin = totalMRR - totalAPICost;

    res.json({
      shops: compiledShops,
      stats: {
        totalTenants,
        activeTenants,
        totalMRR,
        totalAPICost,
        netMargin
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading admin dashboard.' });
  }
});

// @route   POST /api/admin/shops
// @desc    Create new shop manually via admin control
// @access  Private (Admin)
router.post('/shops', adminAuth, async (req, res) => {
  const { 
    name, 
    email, 
    password, 
    reward_threshold, 
    reward_description, 
    mrr_fee 
  } = req.body;

  try {
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Shop name, owner email and password are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();

    // Check if shop already exists
    const { data: existingShop, error: checkError } = await supabase
      .from('shops')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (checkError) {
      return res.status(500).json({ message: 'Database error checking shop.' });
    }

    if (existingShop) {
      return res.status(400).json({ message: 'Shop with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create the shop
    const { data: newShop, error: insertError } = await supabase
      .from('shops')
      .insert({
        name: name.trim(),
        email: cleanEmail,
        password_hash: passwordHash,
        reward_threshold: reward_threshold ? Number(reward_threshold) : 5,
        reward_description: reward_description ? reward_description.trim() : 'Free item on us!',
        mrr_fee: mrr_fee ? Number(mrr_fee) : 0.00,
        subscription_status: 'trial',
        is_active: true
      })
      .select('id, name, email, reward_threshold, reward_description, mrr_fee, subscription_status')
      .single();

    if (insertError) {
      console.error('Insert shop error:', insertError.message);
      return res.status(500).json({ message: 'Failed to create shop account.' });
    }

    res.status(201).json(newShop);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error creating shop.' });
  }
});

// @route   PUT /api/admin/shops/:id
// @desc    Edit a shop configurations & billing fee
// @access  Private (Admin)
router.put('/shops/:id', adminAuth, async (req, res) => {
  const { id } = req.params;
  const { name, subscription_status, reward_threshold, mrr_fee } = req.body;

  try {
    const updates = {};
    if (name) updates.name = name.trim();
    if (subscription_status) {
      if (!['trial', 'active', 'suspended'].includes(subscription_status)) {
        return res.status(400).json({ message: 'Invalid subscription status.' });
      }
      updates.subscription_status = subscription_status;
    }
    if (reward_threshold !== undefined) updates.reward_threshold = Number(reward_threshold);
    if (mrr_fee !== undefined) updates.mrr_fee = Number(mrr_fee);

    const { data: updatedShop, error } = await supabase
      .from('shops')
      .update(updates)
      .eq('id', id)
      .select('id, name, email, reward_threshold, reward_description, mrr_fee, subscription_status')
      .single();

    if (error) {
      console.error('Update shop config error:', error.message);
      return res.status(500).json({ message: 'Database error updating shop.' });
    }

    res.json(updatedShop);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error editing shop.' });
  }
});

// @route   POST /api/admin/shops/:id/toggle-suspend
// @desc    Suspend or unsuspend merchant account
// @access  Private (Admin)
router.post('/shops/:id/toggle-suspend', adminAuth, async (req, res) => {
  const { id } = req.params;

  try {
    // 1. Fetch current status
    const { data: shop, error: fetchErr } = await supabase
      .from('shops')
      .select('id, subscription_status')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !shop) {
      return res.status(404).json({ message: 'Shop account not found.' });
    }

    // Toggle suspension
    const nextStatus = shop.subscription_status === 'suspended' ? 'active' : 'suspended';

    const { data: updatedShop, error: updateErr } = await supabase
      .from('shops')
      .update({ subscription_status: nextStatus })
      .eq('id', id)
      .select('id, name, subscription_status')
      .single();

    if (updateErr) {
      console.error('Suspend toggle error:', updateErr.message);
      return res.status(500).json({ message: 'Database error toggling suspension.' });
    }

    res.json(updatedShop);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error toggling suspension.' });
  }
});

// @route   GET /api/admin/settings
// @desc    Get global system settings (WhatsApp credentials)
// @access  Private (Admin)
router.get('/settings', adminAuth, async (req, res) => {
  try {
    const { data: settings, error } = await supabase
      .from('system_settings')
      .select('whatsapp_phone_id, whatsapp_token')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      console.error('Fetch settings error:', error.message);
      return res.status(500).json({ message: 'Database error loading global settings.' });
    }

    res.json(settings || { whatsapp_phone_id: null, whatsapp_token: null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading global settings.' });
  }
});

// @route   PUT /api/admin/settings
// @desc    Update global system settings (WhatsApp credentials)
// @access  Private (Admin)
router.put('/settings', adminAuth, async (req, res) => {
  const { whatsapp_phone_id, whatsapp_token } = req.body;

  try {
    const updates = {
      whatsapp_phone_id: whatsapp_phone_id ? whatsapp_phone_id.trim() : null,
      whatsapp_token: whatsapp_token ? whatsapp_token.trim() : null
    };

    const { data: updatedSettings, error } = await supabase
      .from('system_settings')
      .update(updates)
      .eq('id', 1)
      .select('whatsapp_phone_id, whatsapp_token')
      .single();

    if (error) {
      console.error('Update settings error:', error.message);
      return res.status(500).json({ message: 'Database error updating settings.' });
    }

    res.json(updatedSettings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating settings.' });
  }
});

// @route   POST /api/admin/settings/test
// @desc    Send test WhatsApp message using global settings
// @access  Private (Admin)
router.post('/settings/test', adminAuth, async (req, res) => {
  const { test_phone, template_name, include_params } = req.body;

  if (!test_phone) {
    return res.status(400).json({ message: 'Recipient phone number is required.' });
  }

  const cleanPhone = test_phone.replace(/\D/g, '');
  if (cleanPhone.length < 10) {
    return res.status(400).json({ message: 'Please enter a valid phone number.' });
  }

  try {
    const { data: settings, error } = await supabase
      .from('system_settings')
      .select('whatsapp_phone_id, whatsapp_token')
      .eq('id', 1)
      .maybeSingle();

    if (error || !settings || !settings.whatsapp_phone_id || !settings.whatsapp_token) {
      return res.status(400).json({ 
        message: 'Global WhatsApp credentials not configured. Please save credentials first.' 
      });
    }

    const cleanPhoneDest = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const templateName = template_name ? template_name.trim() : 'jaspers_market_order_confirmation_v1';

    const templatePayload = {
      messaging_product: 'whatsapp',
      to: cleanPhoneDest,
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en_US' }
      }
    };

    if (include_params) {
      const dateStr = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      templatePayload.template.components = [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: 'Admin Tester' },
            { type: 'text', text: 'Connection Success' },
            { type: 'text', text: dateStr }
          ]
        }
      ];
    }

    const response = await fetch(
      `https://graph.facebook.com/v25.0/${settings.whatsapp_phone_id}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${settings.whatsapp_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(templatePayload)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(`[WhatsApp Admin Test Fail] Status: ${response.status}`, data);
      return res.status(500).json({ 
        message: 'Failed to send WhatsApp message. Please check credentials and try again.' 
      });
    }

    res.json({ message: 'Test message sent successfully!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error testing WhatsApp.' });
  }
});

module.exports = router;
