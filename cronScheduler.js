const cron = require('node-cron');
const supabase = require('./supabaseClient');
const { sendTemplateMessage } = require('./services/whatsappService');

/**
 * Initialize the daily automated retention campaign cron scheduler
 */
function initScheduler() {
  console.log('[Cron Scheduler] Initializing WhatsApp retention campaign...');

  // Schedule task to run every day at 10:00 AM
  cron.schedule('0 10 * * *', async () => {
    console.log('[Cron Job] Running daily dormant customer check...');
    await runRetentionCampaign();
  });
}

/**
 * Core campaign logic: query dormant cards and trigger alerts
 */
async function runRetentionCampaign() {
  try {
    const now = new Date();
    // 7 days ago range (24-hour window)
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const eightDaysAgo = new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000);

    console.log(`[Cron Job] Querying stamp cards active between ${eightDaysAgo.toISOString()} and ${sevenDaysAgo.toISOString()}...`);

    // Query cards that were last stamped between 8 days ago and 7 days ago
    const { data: cards, error } = await supabase
      .from('stamp_cards')
      .select('*')
      .gt('current_stamps', 0)
      .gte('last_stamp_date', eightDaysAgo.toISOString())
      .lte('last_stamp_date', sevenDaysAgo.toISOString());

    if (error) {
      console.error('[Cron Job Error] Failed to query dormant cards:', error.message);
      return;
    }

    if (!cards || cards.length === 0) {
      console.log('[Cron Job] No dormant customers matched the 7-day inactivity window today.');
      return;
    }

    // Filter in-memory: current_stamps must be strictly less than max_stamps
    const dormantCards = cards.filter(card => card.current_stamps < card.max_stamps);

    console.log(`[Cron Job] Found ${dormantCards.length} dormant customer(s) to notify.`);

    // Loop through each dormant card and send the weekly_account_summary notification
    for (const card of dormantCards) {
      const recipientPhone = card.user_phone;
      const userName = card.user_name || 'Valued Customer';
      const businessName = card.business_name || 'Our Shop';
      const currentStamps = card.current_stamps;
      const maxStamps = card.max_stamps;
      const remainingStamps = maxStamps - currentStamps;

      try {
        console.log(`[Cron Job] Triggering retention alert for ${userName} (${recipientPhone}) at ${businessName}...`);
        
        // Template: weekly_account_summary
        // {{1}} = User Name, {{2}} = Business Name, {{3}} = Current Stamps, {{4}} = Max Stamps, {{5}} = Remaining Stamps
        const params = [
          userName,
          businessName,
          String(currentStamps),
          String(maxStamps),
          String(remainingStamps)
        ];

        const success = await sendTemplateMessage(card.shop_id, recipientPhone, 'weekly_account_summary', params);
        
        if (success) {
          console.log(`[Cron Job] Successfully sent retention message to ${recipientPhone}`);
        } else {
          console.error(`[Cron Job] Failed to send message to ${recipientPhone}`);
        }
      } catch (loopErr) {
        // Strict error handling inside loop: log and continue processing remaining users
        console.error(`[Cron Job Loop Error] Failed to process card ID ${card.id} for phone ${recipientPhone}:`, loopErr.message);
      }
    }

    console.log('[Cron Job] Finished running daily retention campaign.');
  } catch (err) {
    console.error('[Cron Job Fatal Error] Campaign execution crashed:', err.message);
  }
}

module.exports = {
  initScheduler,
  runRetentionCampaign
};
