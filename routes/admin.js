const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const supabase = require('../supabaseClient');
const adminAuth = require('../middleware/adminAuth');

// @route   GET /api/admin/shops
// @desc    Get all shops with computed AI review metrics and platform-wide aggregates
// @access  Private (Admin)
router.get('/shops', adminAuth, async (req, res) => {
  try {
    // 1. Fetch all shops
    const { data: shops, error: fetchShopsErr } = await supabase
      .from('shops')
      .select('id, name, email, category, google_place_id, subscription_status, mrr_fee, is_active, created_at')
      .order('created_at', { ascending: false });

    if (fetchShopsErr) {
      console.error('Fetch shops error:', fetchShopsErr.message);
      return res.status(500).json({ message: 'Database error loading shops.' });
    }

    // 2. Fetch reviews count & google redirects count per shop in parallel
    const compiledShops = await Promise.all(
      shops.map(async (shop) => {
        const { count: reviewsCount } = await supabase
          .from('reviews')
          .select('*', { count: 'exact', head: true })
          .eq('shop_id', shop.id);

        const { count: redirectsCount } = await supabase
          .from('reviews')
          .select('*', { count: 'exact', head: true })
          .eq('shop_id', shop.id)
          .eq('is_google_redirected', true);

        const mrrEarned = shop.subscription_status === 'active' ? Number(shop.mrr_fee || 0) : 0;

        return {
          ...shop,
          reviewsCount: reviewsCount || 0,
          redirectsCount: redirectsCount || 0,
          mrrEarned
        };
      })
    );

    // 3. Compute aggregated metrics
    let totalTenants = compiledShops.length;
    let activeTenants = 0;
    let totalMRR = 0;
    let totalReviewsGenerated = 0;
    let totalGoogleRedirects = 0;

    compiledShops.forEach(s => {
      if (s.subscription_status === 'active') {
        activeTenants++;
        totalMRR += Number(s.mrr_fee || 0);
      }
      totalReviewsGenerated += s.reviewsCount;
      totalGoogleRedirects += s.redirectsCount;
    });

    res.json({
      shops: compiledShops,
      stats: {
        totalTenants,
        activeTenants,
        totalMRR,
        totalReviewsGenerated,
        totalGoogleRedirects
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
    category, 
    google_place_id, 
    mrr_fee 
  } = req.body;

  try {
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Shop name, owner email and password are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();

    // Check if shop exists
    const { data: existingShop } = await supabase
      .from('shops')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (existingShop) {
      return res.status(400).json({ message: 'Shop with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const { data: newShop, error: insertError } = await supabase
      .from('shops')
      .insert({
        name: name.trim(),
        email: cleanEmail,
        password_hash: passwordHash,
        category: category ? category.trim() : 'cafe',
        google_place_id: google_place_id ? google_place_id.trim() : '',
        mrr_fee: mrr_fee ? Number(mrr_fee) : 0.00,
        subscription_status: 'trial',
        is_active: true
      })
      .select('*')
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
// @desc    Edit a shop configuration & billing fee
// @access  Private (Admin)
router.put('/shops/:id', adminAuth, async (req, res) => {
  const { id } = req.params;
  const { name, subscription_status, category, google_place_id, mrr_fee } = req.body;

  try {
    const updates = {};
    if (name) updates.name = name.trim();
    if (subscription_status) {
      if (!['trial', 'active', 'suspended'].includes(subscription_status)) {
        return res.status(400).json({ message: 'Invalid subscription status.' });
      }
      updates.subscription_status = subscription_status;
    }
    if (category) updates.category = category.trim();
    if (google_place_id !== undefined) updates.google_place_id = google_place_id.trim();
    if (mrr_fee !== undefined) updates.mrr_fee = Number(mrr_fee);

    const { data: updatedShop, error } = await supabase
      .from('shops')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('Update shop error:', error.message);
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
    const { data: shop, error: fetchErr } = await supabase
      .from('shops')
      .select('id, subscription_status')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !shop) {
      return res.status(404).json({ message: 'Shop account not found.' });
    }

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

module.exports = router;
