const jwt = require('jsonwebtoken');
const supabase = require('../supabaseClient');
const JWT_SECRET = process.env.JWT_SECRET || 'jwt_super_secret_stamployal_2026';

module.exports = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Access denied. No token provided.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded.shopId) {
      return res.status(401).json({ message: 'Invalid token payload.' });
    }

    // Verify shop status and existence in database
    const { data: shop, error } = await supabase
      .from('shops')
      .select('id, name, email, subscription_status, reward_threshold, reward_description, is_active')
      .eq('id', decoded.shopId)
      .maybeSingle();

    if (error || !shop) {
      return res.status(401).json({ message: 'Shop account not found.' });
    }

    if (shop.subscription_status === 'suspended') {
      return res.status(403).json({ 
        message: 'Your shop access has been suspended. Please contact support.', 
        isSuspended: true 
      });
    }

    req.shopId = shop.id;
    req.shopName = shop.name;
    req.shopEmail = shop.email;
    req.shop = shop;

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired. Please login again.', expired: true });
    }
    res.status(400).json({ message: 'Invalid token.' });
  }
};
