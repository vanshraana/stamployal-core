const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');
const shopAuth = require('../middleware/shopAuth');

// @route   GET /api/settings/stats
// @desc    Get dashboard metrics for AI reviews dashboard
// @access  Private (Shop)
router.get('/stats', shopAuth, async (req, res) => {
  const shopId = req.shopId;

  try {
    // 1. Total Reviews count
    const { count: totalReviewsCount, error: countErr } = await supabase
      .from('reviews')
      .select('*', { count: 'exact', head: true })
      .eq('shop_id', shopId);

    // 2. Google Redirects count
    const { count: googleRedirectsCount, error: redirectErr } = await supabase
      .from('reviews')
      .select('*', { count: 'exact', head: true })
      .eq('shop_id', shopId)
      .eq('is_google_redirected', true);

    // 3. 5-Star Reviews count
    const { count: fiveStarCount, error: fiveStarErr } = await supabase
      .from('reviews')
      .select('*', { count: 'exact', head: true })
      .eq('shop_id', shopId)
      .gte('rating', 5);

    // 4. Fetch all reviews for average rating
    const { data: reviewsList, error: listErr } = await supabase
      .from('reviews')
      .select('rating')
      .eq('shop_id', shopId);

    let avgRating = 0;
    if (reviewsList && reviewsList.length > 0) {
      const sum = reviewsList.reduce((acc, r) => acc + (r.rating || 0), 0);
      avgRating = (sum / reviewsList.length).toFixed(1);
    }

    if (countErr || redirectErr || fiveStarErr || listErr) {
      console.error('Stats query error:', { countErr, redirectErr, fiveStarErr, listErr });
    }

    res.json({
      totalReviewsCount: totalReviewsCount || 0,
      googleRedirectsCount: googleRedirectsCount || 0,
      fiveStarCount: fiveStarCount || 0,
      avgRating: Number(avgRating) || 5.0
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading dashboard metrics.' });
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
      .select('id, name, email, category, google_place_id, is_active, subscription_status')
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
// @desc    Update shop settings (category, google_place_id, name)
// @access  Private (Shop)
router.put('/me', shopAuth, async (req, res) => {
  const shopId = req.shopId;
  const { 
    shop_name, 
    category, 
    google_place_id, 
    is_active 
  } = req.body;

  try {
    const updates = {};
    if (shop_name) updates.name = shop_name.trim();
    if (category) updates.category = category.trim();
    if (google_place_id !== undefined) updates.google_place_id = google_place_id.trim();
    if (is_active !== undefined) updates.is_active = !!is_active;

    const { data: updatedShop, error } = await supabase
      .from('shops')
      .update(updates)
      .eq('id', shopId)
      .select('id, name, email, category, google_place_id, is_active, subscription_status')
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

module.exports = router;
