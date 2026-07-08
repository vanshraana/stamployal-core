const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');
const shopAuth = require('../middleware/shopAuth');
const { sendWhatsAppMessage } = require('./whatsapp');
const { sendTemplateMessage } = require('../services/whatsappService');

// @route   POST /api/stamps/add
// @desc    Add stamp to customer (or create if new)
// @access  Private (Shop)
router.post('/add', shopAuth, async (req, res) => {
  const { phone_number, customer_name } = req.body;
  const shop = req.shop; // Populated by shopAuth

  if (!phone_number) {
    return res.status(400).json({ message: 'Phone number is required.' });
  }

  // Validate 10-digit number starting with 6-9
  const cleanPhone = phone_number.replace(/\s+/g, '');
  if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
    return res.status(400).json({ message: 'Phone number must be 10 digits starting with 6-9.' });
  }

  try {
    // 1. Fetch current customer details for UI rendering sync
    const { data: customer, error: fetchError } = await supabase
      .from('customers')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('phone', cleanPhone)
      .maybeSingle();

    if (fetchError) {
      console.error('Fetch customer error:', fetchError.message);
      return res.status(500).json({ message: 'Database error fetching customer.' });
    }

    // 2. Fetch current stamp card from stamp_cards table for the state machine
    const { data: card, error: fetchCardError } = await supabase
      .from('stamp_cards')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('user_phone', cleanPhone)
      .maybeSingle();

    if (fetchCardError) {
      console.error('Fetch stamp card error:', fetchCardError.message);
      return res.status(500).json({ message: 'Database error fetching stamp card.' });
    }

    let updatedCustomer;
    let nextStamps = 1;
    let stateTrigger = 'A'; // Default STATE A

    const maxStamps = shop.reward_threshold || 5;
    const rewardItem = shop.reward_description || 'Free item on us!';
    const resolvedName = customer_name ? customer_name.trim() : (customer?.name || 'Valued Customer');

    if (!card) {
      // STATE A: First Stamp (0 -> 1)
      stateTrigger = 'A';
      nextStamps = 1;

      const { error: insertCardError } = await supabase
        .from('stamp_cards')
        .insert({
          user_phone: cleanPhone,
          user_name: resolvedName,
          business_name: shop.name,
          current_stamps: 1,
          max_stamps: maxStamps,
          reward_item: rewardItem,
          shop_id: shop.id,
          last_stamp_date: new Date().toISOString()
        });

      if (insertCardError) {
        console.error('Insert stamp card error:', insertCardError.message);
        return res.status(500).json({ message: 'Database error creating stamp card.' });
      }
    } else {
      nextStamps = card.current_stamps + 1;

      if (nextStamps >= maxStamps) {
        // STATE C: Completed. Unlocked reward & reset cycle.
        stateTrigger = 'C';
        const { error: updateCardError } = await supabase
          .from('stamp_cards')
          .update({
            current_stamps: maxStamps,
            user_name: resolvedName,
            business_name: shop.name,
            reward_item: rewardItem,
            max_stamps: maxStamps,
            last_stamp_date: new Date().toISOString()
          })
          .eq('id', card.id);

        if (updateCardError) {
          console.error('Reset stamp card cycle error:', updateCardError.message);
          return res.status(500).json({ message: 'Database error completing stamp card cycle.' });
        }
      } else {
        // STATE B: Progressing
        stateTrigger = 'B';
        const { error: updateCardError } = await supabase
          .from('stamp_cards')
          .update({
            current_stamps: nextStamps,
            user_name: resolvedName,
            business_name: shop.name,
            reward_item: rewardItem,
            max_stamps: maxStamps,
            last_stamp_date: new Date().toISOString()
          })
          .eq('id', card.id);

        if (updateCardError) {
          console.error('Update stamp card progress error:', updateCardError.message);
          return res.status(500).json({ message: 'Database error progressing stamp card.' });
        }
      }
    }

    // Keep the customers table in sync with the state card stamps so UI renders properly
    if (!customer) {
      const { data, error: insertCustomerError } = await supabase
        .from('customers')
        .insert({
          shop_id: shop.id,
          phone: cleanPhone,
          name: resolvedName,
          stamp_count: nextStamps,
          total_redemptions: 0,
          last_visit: new Date().toISOString()
        })
        .select('*')
        .single();

      if (insertCustomerError) {
        console.error('Insert customer error:', insertCustomerError.message);
        return res.status(500).json({ message: 'Database error creating customer.' });
      }
      updatedCustomer = data;
    } else {
      const updates = {
        stamp_count: nextStamps,
        last_visit: new Date().toISOString()
      };
      if (resolvedName && !customer.name) {
        updates.name = resolvedName;
      }

      const { data, error: updateCustomerError } = await supabase
        .from('customers')
        .update(updates)
        .eq('id', customer.id)
        .select('*')
        .single();

      if (updateCustomerError) {
        console.error('Update customer error:', updateCustomerError.message);
        return res.status(500).json({ message: 'Database error updating customer.' });
      }
      updatedCustomer = data;
    }

    // 4. Log stamp activity
    const { error: logError } = await supabase
      .from('stamp_logs')
      .insert({
        shop_id: shop.id,
        customer_id: updatedCustomer.id,
        customer_name: updatedCustomer.name || null,
        customer_phone: updatedCustomer.phone,
        action: 'stamp_added'
      });

    if (logError) {
      console.error('Insert stamp log error:', logError.message);
    }

    // 5. Trigger appropriate WhatsApp template based on State Machine in the background
    const businessName = shop.name;
    const baseUrl = process.env.BASE_URL || 'https://app.stamployal.com';
    const reviewFunnelUrl = `${baseUrl}/rate.html?merchant_id=${shop.id}`;

    let whatsappSent = true;
    if (stateTrigger === 'A') {
      const params = [resolvedName, businessName, String(maxStamps), reviewFunnelUrl];
      sendTemplateMessage(shop.id, cleanPhone, 'welcome_stamp_and_review', params).catch(e => console.error('[BG WhatsApp Error]', e));
    } else if (stateTrigger === 'B') {
      const remainingStamps = maxStamps - nextStamps;
      const params = [resolvedName, businessName, String(nextStamps), String(maxStamps), String(remainingStamps)];
      sendTemplateMessage(shop.id, cleanPhone, 'stamp_earned_alert', params).catch(e => console.error('[BG WhatsApp Error]', e));
    } else if (stateTrigger === 'C') {
      const params = [resolvedName, businessName, rewardItem];
      sendTemplateMessage(shop.id, cleanPhone, 'account_cycle_done', params).catch(e => console.error('[BG WhatsApp Error]', e));
    }

    const rewardReady = nextStamps >= maxStamps;

    res.json({
      customer: updatedCustomer,
      action: 'stamp_added',
      rewardReady,
      whatsappSent
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error adding stamp.' });
  }
});

// @route   POST /api/stamps/undo
// @desc    Undo the last stamp added (within 2 minutes)
// @access  Private (Shop)
router.post('/undo', shopAuth, async (req, res) => {
  const { customer_id } = req.body;
  const shop = req.shop;

  if (!customer_id) {
    return res.status(400).json({ message: 'Customer ID is required.' });
  }

  try {
    // 1. Fetch customer
    const { data: customer, error: fetchError } = await supabase
      .from('customers')
      .select('*')
      .eq('id', customer_id)
      .eq('shop_id', shop.id)
      .maybeSingle();

    if (fetchError || !customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }

    if (customer.stamp_count <= 0) {
      return res.status(400).json({ message: 'No stamps to undo.' });
    }

    // 2. Check 2-minute undo window by querying latest stamp_added log
    const { data: lastLog, error: logFetchError } = await supabase
      .from('stamp_logs')
      .select('*')
      .eq('customer_id', customer.id)
      .eq('shop_id', shop.id)
      .eq('action', 'stamp_added')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (logFetchError) {
      console.error('Fetch last log error:', logFetchError.message);
      return res.status(500).json({ message: 'Database error verifying undo window.' });
    }

    if (!lastLog) {
      return res.status(400).json({ message: 'No recent stamp log found to undo.' });
    }

    const timeDiffMs = new Date() - new Date(lastLog.created_at);
    const undoWindowMs = 2 * 60 * 1000; // 2 minutes

    if (timeDiffMs > undoWindowMs) {
      return res.status(400).json({ 
        message: 'Undo window expired. Stamps can only be undone within 2 minutes of issuance.' 
      });
    }

    // 3. Decrement stamp count
    const { data: updatedCustomer, error: updateError } = await supabase
      .from('customers')
      .update({
        stamp_count: Math.max(0, customer.stamp_count - 1),
        last_visit: new Date().toISOString()
      })
      .eq('id', customer.id)
      .select('*')
      .single();

    if (updateError) {
      console.error('Update customer error during undo:', updateError.message);
      return res.status(500).json({ message: 'Database error reverting stamp.' });
    }

    // 4. Log undo activity
    const { error: undoLogError } = await supabase
      .from('stamp_logs')
      .insert({
        shop_id: shop.id,
        customer_id: updatedCustomer.id,
        customer_name: updatedCustomer.name || null,
        customer_phone: updatedCustomer.phone,
        action: 'stamp_undone'
      });

    if (undoLogError) {
      console.error('Insert undo log error:', undoLogError.message);
    }

    res.json({
      customer: updatedCustomer,
      action: 'stamp_undone'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during undo.' });
  }
});

// @route   POST /api/stamps/redeem
// @desc    Redeem reward for a customer
// @access  Private (Shop)
router.post('/redeem', shopAuth, async (req, res) => {
  const { customer_id } = req.body;
  const shop = req.shop;

  if (!customer_id) {
    return res.status(400).json({ message: 'Customer ID is required.' });
  }

  try {
    // 1. Fetch customer
    const { data: customer, error: fetchError } = await supabase
      .from('customers')
      .select('*')
      .eq('id', customer_id)
      .eq('shop_id', shop.id)
      .maybeSingle();

    if (fetchError || !customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }

    if (customer.stamp_count < shop.reward_threshold) {
      return res.status(400).json({ 
        message: `Insufficient stamps to redeem. Required: ${shop.reward_threshold}, Current: ${customer.stamp_count}` 
      });
    }

    // 2. Reset stamps & increment redemptions in customers table
    const { data: updatedCustomer, error: updateError } = await supabase
      .from('customers')
      .update({
        stamp_count: 0,
        total_redemptions: customer.total_redemptions + 1,
        last_visit: new Date().toISOString()
      })
      .eq('id', customer.id)
      .select('*')
      .single();

    if (updateError) {
      console.error('Update customer error during redemption:', updateError.message);
      return res.status(500).json({ message: 'Database error redeeming reward.' });
    }

    // 2b. Reset current_stamps to 0 & increment unlocked_rewards_count in stamp_cards
    const targetPhone = customer.phone.length === 10 ? customer.phone : customer.phone.slice(-10);
    const { data: cardRecord, error: cardFetchError } = await supabase
      .from('stamp_cards')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('user_phone', targetPhone)
      .maybeSingle();

    if (cardFetchError) {
      console.error('Error fetching stamp card for redemption:', cardFetchError.message);
    }

    if (cardRecord) {
      const { error: cardUpdateError } = await supabase
        .from('stamp_cards')
        .update({
          current_stamps: 0,
          unlocked_rewards_count: (cardRecord.unlocked_rewards_count || 0) + 1,
          last_stamp_date: new Date().toISOString()
        })
        .eq('id', cardRecord.id);

      if (cardUpdateError) {
        console.error('Error updating stamp card for redemption:', cardUpdateError.message);
      }
    }

    // 3. Log redemption activity
    const { error: logError } = await supabase
      .from('stamp_logs')
      .insert({
        shop_id: shop.id,
        customer_id: updatedCustomer.id,
        customer_name: updatedCustomer.name || null,
        customer_phone: updatedCustomer.phone,
        action: 'reward_redeemed'
      });

    if (logError) {
      console.error('Insert redemption log error:', logError.message);
    }

    // 4. Send WhatsApp confirmation of redemption (asynchronously in background to eliminate UI lag)
    const greetingName = updatedCustomer.name || 'there';
    const redemptionMsg = `✅ Reward redeemed! You have successfully claimed your reward: "${shop.reward_description || 'Free item on us!'}" at ${shop.name}. Your stamps have been reset. Thank you for your support!`;
    let whatsappSent = true;
    sendWhatsAppMessage(shop.id, updatedCustomer.phone, redemptionMsg).catch(err => {
      console.error('[Background WhatsApp Error]', err);
    });

    res.json({
      customer: updatedCustomer,
      action: 'reward_redeemed',
      whatsappSent
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error redeeming reward.' });
  }
});

// @route   GET /api/stamps/activity
// @desc    Get activity logs for the shop (limit 50 with optional filter)
// @access  Private (Shop)
router.get('/activity', shopAuth, async (req, res) => {
  const { type, offset } = req.query;
  const shop = req.shop;

  try {
    let query = supabase
      .from('stamp_logs')
      .select('*')
      .eq('shop_id', shop.id)
      .order('created_at', { ascending: false });

    // Apply type filter if provided
    if (type && ['stamp_added', 'reward_redeemed', 'stamp_undone'].includes(type)) {
      query = query.eq('action', type);
    }

    // Pagination
    const limit = 50;
    const startOffset = offset ? Number(offset) : 0;
    query = query.range(startOffset, startOffset + limit - 1);

    const { data: logs, error } = await query;

    if (error) {
      console.error('Fetch activity error:', error.message);
      return res.status(500).json({ message: 'Database error loading activity logs.' });
    }

    res.json(logs);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error loading activities.' });
  }
});

// @route   GET /api/stamps/search
// @desc    Search for a customer by phone number (clean match)
// @access  Private (Shop)
router.get('/search', shopAuth, async (req, res) => {
  const { phone_number } = req.query;
  const shop = req.shop;

  if (!phone_number) {
    return res.status(400).json({ message: 'Phone number is required.' });
  }

  const cleanPhone = phone_number.replace(/\s+/g, '');

  try {
    const { data: customer, error } = await supabase
      .from('customers')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('phone', cleanPhone)
      .maybeSingle();

    if (error) {
      console.error('Search customer error:', error.message);
      return res.status(500).json({ message: 'Database error searching customer.' });
    }

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }

    res.json(customer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error searching customer.' });
  }
});

// @route   POST /api/stamps/add-card-stamp
// @desc    Add stamp to stamp_cards tracking table and trigger Meta template
// @access  Private (Shop)
router.post('/add-card-stamp', shopAuth, async (req, res) => {
  const { user_phone, user_name } = req.body;
  const shop = req.shop; // Populated by shopAuth middleware (name, reward_threshold, reward_description, google_review_link, is_active)

  if (!user_phone) {
    return res.status(400).json({ message: 'User phone number is required.' });
  }

  const cleanPhone = user_phone.replace(/\D/g, '');
  if (cleanPhone.length < 10) {
    return res.status(400).json({ message: 'Please enter a valid phone number.' });
  }

  const targetPhone = cleanPhone.length === 10 ? cleanPhone : cleanPhone.slice(-10);

  try {
    // 1. Fetch current stamp card for the user at this business
    const { data: card, error: fetchError } = await supabase
      .from('stamp_cards')
      .select('*')
      .eq('shop_id', shop.id)
      .eq('user_phone', targetPhone)
      .maybeSingle();

    if (fetchError) {
      console.error('Fetch stamp card error:', fetchError.message);
      return res.status(500).json({ message: 'Database error fetching stamp card.' });
    }

    let updatedCard;
    let nextStamps = 1;
    let stateTrigger = 'A'; // Default STATE A

    const maxStamps = shop.reward_threshold || 5;
    const rewardItem = shop.reward_description || 'Free item on us!';
    const resolvedName = user_name ? user_name.trim() : (card?.user_name || 'Valued Customer');

    if (!card) {
      // STATE A: First Stamp (0 -> 1)
      const { data: newCard, error: insertError } = await supabase
        .from('stamp_cards')
        .insert({
          user_phone: targetPhone,
          user_name: resolvedName,
          business_name: shop.name,
          current_stamps: 1,
          max_stamps: maxStamps,
          reward_item: rewardItem,
          shop_id: shop.id,
          last_stamp_date: new Date().toISOString()
        })
        .select('*')
        .single();

      if (insertError) {
        console.error('Insert stamp card error:', insertError.message);
        return res.status(500).json({ message: 'Failed to create stamp card.' });
      }

      updatedCard = newCard;
      stateTrigger = 'A';
    } else {
      nextStamps = card.current_stamps + 1;

      if (nextStamps >= maxStamps) {
        // STATE C: Completed. Unlocked reward & reset cycle.
        stateTrigger = 'C';
        const { data: resetCard, error: updateError } = await supabase
          .from('stamp_cards')
          .update({
            current_stamps: maxStamps,
            user_name: resolvedName,
            business_name: shop.name,
            reward_item: rewardItem,
            max_stamps: maxStamps,
            last_stamp_date: new Date().toISOString()
          })
          .eq('id', card.id)
          .select('*')
          .single();

        if (updateError) {
          console.error('Reset stamp card cycle error:', updateError.message);
          return res.status(500).json({ message: 'Failed to complete stamp card cycle.' });
        }
        updatedCard = resetCard;
      } else {
        // STATE B: Progressing
        stateTrigger = 'B';
        const { data: progressCard, error: updateError } = await supabase
          .from('stamp_cards')
          .update({
            current_stamps: nextStamps,
            user_name: resolvedName,
            business_name: shop.name,
            reward_item: rewardItem,
            max_stamps: maxStamps,
            last_stamp_date: new Date().toISOString()
          })
          .eq('id', card.id)
          .select('*')
          .single();

        if (updateError) {
          console.error('Update stamp card progress error:', updateError.message);
          return res.status(500).json({ message: 'Failed to progress stamp card.' });
        }
        updatedCard = progressCard;
      }
    }

    // 2. Trigger appropriate WhatsApp template based on State Machine (Non-blocking background dispatch)
    let whatsappSent = true;
    const businessName = shop.name;
    const baseUrl = process.env.BASE_URL || 'https://app.stamployal.com';
    const reviewFunnelUrl = `${baseUrl}/rate.html?merchant_id=${shop.id}`;

    if (stateTrigger === 'A') {
      // Template 1: welcome_stamp_and_review
      // {{1}} = User's Name, {{2}} = Business Name, {{3}} = Max Stamps, {{4}} = Dynamic AI Funnel URL
      const params = [resolvedName, businessName, String(maxStamps), reviewFunnelUrl];
      sendTemplateMessage(shop.id, targetPhone, 'welcome_stamp_and_review', params).catch(e => console.error(e));
    } else if (stateTrigger === 'B') {
      // Template 2: stamp_earned_alert
      // {{1}} = User's Name, {{2}} = Business Name, {{3}} = Current Stamps, {{4}} = Max Stamps, {{5}} = Remaining Stamps
      const remainingStamps = maxStamps - nextStamps;
      const params = [resolvedName, businessName, String(nextStamps), String(maxStamps), String(remainingStamps)];
      sendTemplateMessage(shop.id, targetPhone, 'stamp_earned_alert', params).catch(e => console.error(e));
    } else if (stateTrigger === 'C') {
      // Template 3: account_cycle_done
      // {{1}} = User's Name, {{2}} = Business Name, {{3}} = Reward Item
      const params = [resolvedName, businessName, rewardItem];
      sendTemplateMessage(shop.id, targetPhone, 'account_cycle_done', params).catch(e => console.error(e));
    }

    res.json({
      success: true,
      state: stateTrigger,
      card: updatedCard,
      whatsappSent
    });

  } catch (err) {
    console.error('Add stamp route error:', err);
    res.status(500).json({ message: 'Server error processing stamp card.' });
  }
});

module.exports = router;
