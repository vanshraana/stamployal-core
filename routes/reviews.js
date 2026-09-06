const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');
const shopAuth = require('../middleware/shopAuth');
const { CATEGORIES, generateHinglishReview } = require('../utils/categoriesData');

// @route   GET /api/reviews/categories
// @desc    Get all available business categories and suggestion chips
// @access  Public
router.get('/categories', (req, res) => {
  res.json(CATEGORIES);
});

// @route   GET /api/reviews/public/shop/:shopId
// @desc    Get public shop profile and tailored suggestion chips for public customer review page
// @access  Public
router.get('/public/shop/:shopId', async (req, res) => {
  const { shopId } = req.params;

  try {
    const { data: shop, error } = await supabase
      .from('shops')
      .select('id, name, category, google_place_id, is_active')
      .eq('id', shopId)
      .maybeSingle();

    if (error || !shop) {
      return res.status(404).json({ message: 'Shop profile not found.' });
    }

    if (!shop.is_active) {
      return res.status(400).json({ message: 'Review page is currently inactive for this business.' });
    }

    const catKey = (shop.category || 'cafe').toLowerCase();
    const categoryInfo = CATEGORIES[catKey] || CATEGORIES.other;

    const googleReviewUrl = shop.google_place_id 
      ? `https://search.google.com/local/writereview?placeid=${shop.google_place_id}`
      : null;

    res.json({
      shopId: shop.id,
      shopName: shop.name,
      category: catKey,
      categoryLabel: categoryInfo.label,
      suggestionChips: categoryInfo.suggestionChips,
      googlePlaceId: shop.google_place_id || '',
      googleReviewUrl
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching shop review info.' });
  }
});

// @route   POST /api/reviews/generate
// @desc    Generate a natural Hinglish AI review draft
// @access  Public
router.post('/generate', async (req, res) => {
  const { shopId, rating, selected_tags, customer_name } = req.body;

  if (!shopId || !rating) {
    return res.status(400).json({ message: 'Shop ID and rating are required.' });
  }

  try {
    const { data: shop, error } = await supabase
      .from('shops')
      .select('name, category')
      .eq('id', shopId)
      .maybeSingle();

    const shopName = shop ? shop.name : 'this place';
    const category = shop ? shop.category : 'cafe';

    const reviewText = generateHinglishReview(
      shopName,
      category,
      rating,
      selected_tags || [],
      customer_name || ''
    );

    res.json({
      generated_review: reviewText,
      rating: Number(rating),
      selected_tags: selected_tags || []
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error generating Hinglish review.' });
  }
});

// @route   POST /api/reviews/submit
// @desc    Submit generated review log or internal feedback
// @access  Public
router.post('/submit', async (req, res) => {
  const { 
    shopId, 
    rating, 
    selected_tags, 
    generated_review, 
    feedback_text,
    customer_name, 
    customer_phone,
    is_google_redirected 
  } = req.body;

  if (!shopId || !rating) {
    return res.status(400).json({ message: 'Shop ID and star rating are required.' });
  }

  try {
    // 1. Check shop and fetch google place ID
    const { data: shop, error: shopErr } = await supabase
      .from('shops')
      .select('google_place_id')
      .eq('id', shopId)
      .maybeSingle();

    if (shopErr || !shop) {
      return res.status(404).json({ message: 'Shop not found.' });
    }

    // 2. Insert review record in Supabase
    const { data: newReview, error: insertErr } = await supabase
      .from('reviews')
      .insert({
        shop_id: shopId,
        rating: Number(rating),
        selected_tags: selected_tags || [],
        generated_review: generated_review || null,
        feedback_text: feedback_text || null,
        customer_name: customer_name ? customer_name.trim() : null,
        customer_phone: customer_phone ? customer_phone.trim() : null,
        is_google_redirected: !!is_google_redirected
      })
      .select('*')
      .single();

    if (insertErr) {
      console.error('Insert review log error:', insertErr.message);
      return res.status(500).json({ message: 'Database error saving review.' });
    }

    const googleReviewUrl = shop.google_place_id 
      ? `https://search.google.com/local/writereview?placeid=${shop.google_place_id}`
      : null;

    res.status(201).json({
      review: newReview,
      googleReviewUrl,
      message: rating >= 4 ? 'Review logged! Redirecting to Google Reviews.' : 'Thank you for your feedback!'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error submitting review.' });
  }
});

// @route   GET /api/reviews/merchant
// @desc    Get reviews list for merchant dashboard
// @access  Private (Shop)
router.get('/merchant', shopAuth, async (req, res) => {
  const shopId = req.shopId;
  const { rating, min_rating, max_rating } = req.query;

  try {
    let query = supabase
      .from('reviews')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false });

    if (rating) {
      query = query.eq('rating', Number(rating));
    } else {
      if (min_rating) query = query.gte('rating', Number(min_rating));
      if (max_rating) query = query.lte('rating', Number(max_rating));
    }

    const { data: reviews, error } = await query;

    if (error) {
      console.error('Fetch merchant reviews error:', error.message);
      return res.status(500).json({ message: 'Database error fetching reviews.' });
    }

    res.json(reviews || []);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading merchant reviews.' });
  }
});

// @route   GET /api/reviews/analytics
// @desc    Get analytics breakdowns (top chips, star distribution)
// @access  Private (Shop)
router.get('/analytics', shopAuth, async (req, res) => {
  const shopId = req.shopId;

  try {
    const { data: reviews, error } = await supabase
      .from('reviews')
      .select('rating, selected_tags, is_google_redirected')
      .eq('shop_id', shopId);

    if (error) {
      console.error('Fetch analytics error:', error.message);
      return res.status(500).json({ message: 'Database error loading analytics.' });
    }

    const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    const chipCounts = {};
    let redirectedCount = 0;

    (reviews || []).forEach(r => {
      if (distribution[r.rating] !== undefined) {
        distribution[r.rating]++;
      }
      if (r.is_google_redirected) {
        redirectedCount++;
      }
      if (Array.isArray(r.selected_tags)) {
        r.selected_tags.forEach(tag => {
          chipCounts[tag] = (chipCounts[tag] || 0) + 1;
        });
      }
    });

    // Top chips sorted by frequency
    const topChips = Object.keys(chipCounts)
      .map(tag => ({ tag, count: chipCounts[tag] }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    res.json({
      totalReviews: reviews.length,
      redirectedCount,
      distribution,
      topChips
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading analytics.' });
  }
});

module.exports = router;
