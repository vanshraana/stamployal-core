const supabase = require('../supabaseClient');

/**
 * Modular WhatsApp Notification Service
 * Sends template-based messages using Meta Cloud API
 * Supports dynamic merchant credentials with platform fallback
 * 
 * @param {string} shopId - ID of the shop (merchant) sending the message
 * @param {string} to - Recipient phone number
 * @param {string} templateName - Name of the Meta template to trigger
 * @param {Array<string>} parameters - Values mapped to {{1}}, {{2}}, etc.
 * @returns {Promise<boolean>} Resolves with success boolean
 */
async function sendTemplateMessage(shopId, to, templateName, parameters) {
  try {
    let phoneId = null;
    let token = null;
    let useCustom = false;

    // 1. If shopId is provided, query the shop's preferences in the database
    if (shopId) {
      const { data: shop, error: shopErr } = await supabase
        .from('shops')
        .select('use_custom_whatsapp, custom_wa_phone_id, custom_wa_token')
        .eq('id', shopId)
        .maybeSingle();

      if (shopErr) {
        console.error(`[WhatsApp Service Error] Failed to query shop settings for ${shopId}:`, shopErr.message);
      } else if (shop && shop.use_custom_whatsapp && shop.custom_wa_phone_id && shop.custom_wa_token) {
        phoneId = shop.custom_wa_phone_id.trim();
        token = shop.custom_wa_token.trim();
        useCustom = true;
        console.log(`[WhatsApp Service] Using custom credentials for shop ID ${shopId}`);
      }
    }

    // 2. Fallback to platform settings if custom credentials are disabled/missing
    if (!useCustom) {
      const { data: settings, error: settingsErr } = await supabase
        .from('system_settings')
        .select('whatsapp_phone_id, whatsapp_token')
        .eq('id', 1)
        .maybeSingle();

      if (settingsErr) {
        console.error(`[WhatsApp Service Error] Failed to fetch system settings:`, settingsErr.message);
      }

      phoneId = settings?.whatsapp_phone_id || process.env.UNIVERSAL_WA_PHONE_ID || process.env.WHATSAPP_PHONE_NUMBER_ID;
      token = settings?.whatsapp_token || process.env.UNIVERSAL_WA_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN;
      console.log(`[WhatsApp Service] Using global/platform settings`);
    }

    if (!phoneId || !token) {
      console.error(`[WhatsApp Service Error] Meta credentials not configured.`);
      return false;
    }

    // 3. Format parameters into Meta template text parameter format
    const formattedParams = parameters.map(param => ({
      type: 'text',
      text: String(param)
    }));

    const cleanPhone = to.replace(/\D/g, '');
    const recipient = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    console.log(`[WhatsApp Service] Sending template '${templateName}' to ${recipient}...`);

    // 4. Make HTTP request to Meta Graph API (v20.0)
    const response = await fetch(
      `https://graph.facebook.com/v20.0/${phoneId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'en' },
            components: [
              {
                type: 'body',
                parameters: formattedParams
              }
            ]
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(`[WhatsApp Service Fail] Meta API Error (${response.status}):`, data);
      return false;
    }

    console.log(`[WhatsApp Service Success] Message sent. Message ID: ${data.messages?.[0]?.id}`);
    return true;
  } catch (err) {
    console.error(`[WhatsApp Service Error] Fetch network failure:`, err.message);
    return false;
  }
}

module.exports = {
  sendTemplateMessage
};
