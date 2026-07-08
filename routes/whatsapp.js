const express = require('express');
const router = express.Router();
const supabase = require('../supabaseClient');
const shopAuth = require('../middleware/shopAuth');

// Helper function to send WhatsApp message server-side
async function sendWhatsAppMessage(shopId, customerPhone, messageText) {
  try {
    // 1. Fetch shop details (only for status and logging)
    const { data: shop, error } = await supabase
      .from('shops')
      .select('id, name, is_active, messages_sent')
      .eq('id', shopId)
      .maybeSingle();

    if (error || !shop) {
      console.error(`[WhatsApp Error] Shop not found for ID: ${shopId}`);
      return false;
    }

    // 2. Check if shop's program is active
    if (!shop.is_active) {
      console.log(`[WhatsApp Silenced] Shop ${shopId} is set to Inactive. WhatsApp skipped.`);
      return false;
    }

    const shopName = shop.name;

    // 3. Fetch global WhatsApp credentials from system_settings
    const { data: settings, error: settingsErr } = await supabase
      .from('system_settings')
      .select('whatsapp_phone_id, whatsapp_token')
      .eq('id', 1)
      .maybeSingle();

    if (settingsErr || !settings) {
      console.error(`[WhatsApp Error] Failed to fetch system settings or global settings not found.`);
      return false;
    }

    const { whatsapp_phone_id, whatsapp_token } = settings;

    // 4. Skip silently if global credentials aren't configured
    if (!whatsapp_phone_id || !whatsapp_token) {
      console.log(`[WhatsApp Config] Global WhatsApp credentials not configured.`);
      return false;
    }

    // Clean phone number (leave digits only)
    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      console.error(`[WhatsApp Error] Invalid phone number length: ${customerPhone}`);
      return false;
    }

    // Format destination with 91 (India) country code if not present, as requested
    const recipient = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    // Fetch customer details to get their name
    const { data: customer, error: customerErr } = await supabase
      .from('customers')
      .select('name, stamp_count')
      .eq('shop_id', shopId)
      .eq('phone', cleanPhone)
      .maybeSingle();

    const greetingName = (customer && customer.name) ? customer.name.trim() : 'Valued Customer';

    // Map message Text to a simple template parameter 2 text (Info / Event details)
    let infoText = 'Stamps updated';
    if (messageText.includes('Congratulations') || messageText.includes('earned')) {
      infoText = 'Reward Ready!';
    } else if (messageText.includes('redeemed') || messageText.includes('successfully claimed')) {
      infoText = 'Reward Redeemed!';
    } else {
      infoText = `Stamp Added!`;
    }

    const dateStr = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });

    console.log(`[WhatsApp Sending Template] Triggering template message to ${recipient} for shop: ${shopName}...`);

    // Call Meta Cloud API v25.0
    const response = await fetch(
      `https://graph.facebook.com/v25.0/${whatsapp_phone_id}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${whatsapp_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'template',
          template: {
            name: 'jaspers_market_order_confirmation_v1',
            language: { code: 'en_US' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: greetingName },
                  { type: 'text', text: infoText },
                  { type: 'text', text: dateStr }
                ]
              }
            ]
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(`[WhatsApp Meta API Fail] Status: ${response.status}`, data);
      return false;
    }

    console.log(`[WhatsApp Success] Sent successfully to ${recipient}. Message ID: ${data.messages?.[0]?.id}`);

    // Increment message count
    const { error: updateError } = await supabase
      .from('shops')
      .update({ messages_sent: (shop.messages_sent || 0) + 1 })
      .eq('id', shopId);

    if (updateError) {
      console.error(`[WhatsApp DB Update Fail] Error updating messages_sent for shop ${shopId}:`, updateError.message);
    }

    return true;
  } catch (err) {
    console.error(`[WhatsApp Network Error] Error calling Meta API:`, err.message);
    return false;
  }
}

// @route   POST /api/whatsapp/test
// @desc    Send a test WhatsApp message to verify settings
// @access  Private (Shop)
router.post('/test', shopAuth, async (req, res) => {
  return res.status(400).json({ 
    message: 'WhatsApp configuration has been moved to the Administrator control panel. Only administrators can test the integration.' 
  });
});

// Export router with helper attached
router.sendWhatsAppMessage = sendWhatsAppMessage;
module.exports = router;
