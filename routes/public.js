const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini
const apiKey = process.env.GEMINI_API_KEY;
const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

// @route   POST /api/public/generate-review
// @desc    Generate AI review draft and return Google review link
// @access  Public
router.post('/generate-review', async (req, res) => {
  const { merchant_id, tags } = req.body;

  if (!merchant_id) {
    return res.status(400).json({ message: 'Merchant ID is required.' });
  }

  if (tags && !Array.isArray(tags)) {
    return res.status(400).json({ message: 'Tags must be provided as an array.' });
  }

  const selectedTags = tags || [];

  try {
    // 1. Fetch shop configuration (specifically google_review_link)
    const { data: shop, error: shopErr } = await supabase
      .from('shops')
      .select('name, google_review_link')
      .eq('id', merchant_id)
      .single();

    if (shopErr || !shop) {
      console.error('Shop fetch error:', shopErr);
      return res.status(404).json({ message: 'Business not found.' });
    }

    // 2. Setup prompts and generate using Gemini
    if (!genAI) {
      return res.status(500).json({ message: 'AI Generator configuration is missing.' });
    }

    const keywordList = selectedTags.length > 0 ? selectedTags.join(', ') : 'great experience';
    
    // Structured system instruction per requirements
    const systemInstruction = `You are an authentic local customer drafting a short, natural, 2-sentence review for a business. Write it in casual, everyday English. Use the following descriptive keywords provided by the user: ${keywordList}. Do not use any hashtags, do not include placeholders, and do not make it sound overly robotic or corporate.`;

    const modelsToTry = ['gemini-1.5-flash', 'gemini-2.5-flash'];
    let result = null;
    let lastError = null;

    for (const modelName of modelsToTry) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          systemInstruction: systemInstruction
        });
        const res = await model.generateContent("Draft the review based on these instructions.");
        if (res && res.response) {
          result = res;
          break;
        }
      } catch (err) {
        console.warn(`Model ${modelName} failed, trying next. Error:`, err.message);
        lastError = err;
      }
    }

    if (!result) {
      throw lastError || new Error("Failed to generate content with available models.");
    }
    let reviewText = result.response.text();

    // Cleanup review text
    reviewText = reviewText.trim();
    if (reviewText.startsWith('"') && reviewText.endsWith('"')) {
      reviewText = reviewText.slice(1, -1).trim();
    }

    res.json({
      review: reviewText,
      google_review_link: shop.google_review_link || ''
    });

  } catch (err) {
    console.error('Error generating review:', err);
    res.status(500).json({ message: 'Failed to generate review draft. Please try again.' });
  }
});

// @route   GET /api/public/shop/:id
// @desc    Get shop name by merchant ID
// @access  Public
router.get('/shop/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const { data: shop, error } = await supabase
      .from('shops')
      .select('name, google_review_link')
      .eq('id', id)
      .single();

    if (error || !shop) {
      return res.status(404).json({ message: 'Business not found.' });
    }

    res.json(shop);
  } catch (err) {
    console.error('Error fetching shop name:', err);
    res.status(500).json({ message: 'Database error fetching business details.' });
  }
});

module.exports = router;
