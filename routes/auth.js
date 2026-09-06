const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const supabase = require('../supabaseClient');

const JWT_SECRET = process.env.JWT_SECRET || 'jwt_super_secret_stamployal_2026';

// @route   POST /api/auth/register
// @desc    Register a shop owner (AI Review System)
// @access  Public
router.post('/register', async (req, res) => {
  const { email, password, shop_name, category, google_place_id } = req.body;

  try {
    if (!email || !password || !shop_name) {
      return res.status(400).json({ message: 'Please enter all required fields.' });
    }

    const cleanEmail = email.toLowerCase().trim();

    // Check if shop already exists
    const { data: existingShop, error: checkError } = await supabase
      .from('shops')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (checkError) {
      console.error('Check shop error:', checkError.message);
      return res.status(500).json({ message: 'Database error.' });
    }

    if (existingShop) {
      return res.status(400).json({ message: 'Shop with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Insert new shop with category and google_place_id
    const { data: newShop, error: insertError } = await supabase
      .from('shops')
      .insert({
        name: shop_name.trim(),
        email: cleanEmail,
        password_hash: passwordHash,
        category: category ? category.trim() : 'cafe',
        google_place_id: google_place_id ? google_place_id.trim() : '',
        subscription_status: 'trial',
        mrr_fee: 0.00,
        is_active: true
      })
      .select('id, name, email, category, google_place_id, subscription_status')
      .single();

    if (insertError) {
      console.error('Insert shop error:', insertError.message);
      return res.status(500).json({ message: 'Failed to create shop.' });
    }

    const payload = { 
      shopId: newShop.id, 
      shopName: newShop.name, 
      email: newShop.email 
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });

    res.status(201).json({
      token,
      shop: newShop
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// @route   POST /api/auth/login
// @desc    Authenticate shop owner & get token
// @access  Public
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      return res.status(400).json({ message: 'Please enter email and password.' });
    }

    const cleanEmail = email.toLowerCase().trim();

    // Fetch shop details
    const { data: shop, error } = await supabase
      .from('shops')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (error || !shop) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    const isMatch = await bcrypt.compare(password, shop.password_hash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    if (shop.subscription_status === 'suspended') {
      return res.status(403).json({ 
        message: 'Your shop access has been suspended. Please contact support.', 
        isSuspended: true 
      });
    }

    const payload = { 
      shopId: shop.id, 
      shopName: shop.name, 
      email: shop.email 
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });

    res.json({
      token,
      shop: {
        id: shop.id,
        name: shop.name,
        email: shop.email,
        category: shop.category || 'cafe',
        google_place_id: shop.google_place_id || '',
        subscription_status: shop.subscription_status
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
