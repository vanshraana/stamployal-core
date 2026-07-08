const supabase = require('../supabaseClient');

/**
 * Get aggregated analytics metrics and detailed history charts/tables for a merchant
 */
async function getMerchantAnalytics(req, res) {
  const { merchant_id } = req.params;
  const shopId = req.shopId;

  // Cross-tenant data leakage check
  if (merchant_id !== shopId) {
    return res.status(403).json({ message: 'Access denied. Cross-tenant access is blocked.' });
  }

  try {
    // ==========================================
    // 1. SUMMARY CALCULATIONS
    // ==========================================

    // Total Stamps Issued
    const { count: stampsCount, error: stampsError } = await supabase
      .from('stamp_logs')
      .select('id', { count: 'exact', head: true })
      .eq('shop_id', merchant_id)
      .eq('action', 'stamp_added');

    if (stampsError) {
      console.error('[Analytics Controller Error] Fetching stamps count:', stampsError.message);
      return res.status(500).json({ message: 'Database error counting stamps.' });
    }

    // Rewards Redeemed
    const { count: rewardsCount, error: rewardsError } = await supabase
      .from('stamp_logs')
      .select('id', { count: 'exact', head: true })
      .eq('shop_id', merchant_id)
      .eq('action', 'reward_redeemed');

    if (rewardsError) {
      console.error('[Analytics Controller Error] Fetching rewards count:', rewardsError.message);
      return res.status(500).json({ message: 'Database error counting rewards.' });
    }

    // New vs Returning Customers (from stamp_cards)
    const { data: cards, error: cardsError } = await supabase
      .from('stamp_cards')
      .select('user_phone, user_name, current_stamps, unlocked_rewards_count, max_stamps, created_at')
      .eq('shop_id', merchant_id);

    if (cardsError) {
      console.error('[Analytics Controller Error] Fetching stamp cards:', cardsError.message);
      return res.status(500).json({ message: 'Database error loading customer metrics.' });
    }

    let newCustomers = 0;
    let returningCustomers = 0;
    const allCardsCalculated = [];

    if (cards && cards.length > 0) {
      cards.forEach(card => {
        // Lifetime stamps = current stamps in cycle + (unlocked rewards cycles * stamps per cycle)
        const lifetimeStamps = (card.current_stamps || 0) + ((card.unlocked_rewards_count || 0) * (card.max_stamps || 5));
        
        allCardsCalculated.push({
          user_phone: card.user_phone,
          user_name: card.user_name || 'Unknown',
          lifetime_stamps: lifetimeStamps,
          created_at: card.created_at
        });

        if (lifetimeStamps === 1) {
          newCustomers++;
        } else if (lifetimeStamps > 1) {
          returningCustomers++;
        }
      });
    }

    // Repeat Customer Rate = (Returning / (New + Returning)) * 100
    const totalCount = newCustomers + returningCustomers;
    const repeatRate = totalCount > 0 ? Number(((returningCustomers / totalCount) * 100).toFixed(1)) : 0.0;

    // ==========================================
    // 2. DETAILED DATA ARRAYS
    // ==========================================

    // stampsTimeline: stamp additions over the last 30 days grouped by date
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const thirtyDaysAgoStr = thirtyDaysAgo.toISOString();

    const { data: timelineLogs, error: timelineError } = await supabase
      .from('stamp_logs')
      .select('created_at')
      .eq('shop_id', merchant_id)
      .eq('action', 'stamp_added')
      .gte('created_at', thirtyDaysAgoStr)
      .order('created_at', { ascending: true });

    if (timelineError) {
      console.error('[Analytics Controller Error] Fetching stamps timeline:', timelineError.message);
      return res.status(500).json({ message: 'Database error fetching timeline.' });
    }

    // Map counts by continuous date values for the last 30 days
    const timelineMap = {};
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      timelineMap[dateStr] = 0;
    }

    if (timelineLogs) {
      timelineLogs.forEach(log => {
        try {
          const dateStr = new Date(log.created_at).toISOString().split('T')[0];
          if (timelineMap[dateStr] !== undefined) {
            timelineMap[dateStr]++;
          }
        } catch (e) {
          // Ignore invalid timestamps
        }
      });
    }

    const stampsTimeline = Object.keys(timelineMap).map(date => ({
      date,
      count: timelineMap[date]
    }));

    // recentRewards: Last 10 rows where action is reward_redeemed enriched with user_name and total_redemptions
    const { data: rewardLogs, error: rewardLogsError } = await supabase
      .from('stamp_logs')
      .select('customer_phone, created_at')
      .eq('shop_id', merchant_id)
      .eq('action', 'reward_redeemed')
      .order('created_at', { ascending: false })
      .limit(10);

    if (rewardLogsError) {
      console.error('[Analytics Controller Error] Fetching recent rewards:', rewardLogsError.message);
      return res.status(500).json({ message: 'Database error fetching recent rewards.' });
    }

    let recentRewards = [];

    if (rewardLogs && rewardLogs.length > 0) {
      const uniquePhones = [...new Set(rewardLogs.map(log => log.customer_phone))];

      // Fetch user names from stamp_cards for these phones
      const { data: cardsForNames, error: namesError } = await supabase
        .from('stamp_cards')
        .select('user_phone, user_name')
        .eq('shop_id', merchant_id)
        .in('user_phone', uniquePhones);

      if (namesError) {
        console.error('[Analytics Controller Error] Fetching names for timeline:', namesError.message);
      }

      const nameMap = {};
      if (cardsForNames) {
        cardsForNames.forEach(c => {
          nameMap[c.user_phone] = c.user_name;
        });
      }

      // Fetch total redemptions counts for each of these unique phones
      const { data: redemptionLogs, error: redemptionsCountError } = await supabase
        .from('stamp_logs')
        .select('customer_phone')
        .eq('shop_id', merchant_id)
        .eq('action', 'reward_redeemed')
        .in('customer_phone', uniquePhones);

      if (redemptionsCountError) {
        console.error('[Analytics Controller Error] Fetching redemptions counts:', redemptionsCountError.message);
      }

      const redemptionCountMap = {};
      uniquePhones.forEach(phone => {
        redemptionCountMap[phone] = 0;
      });

      if (redemptionLogs) {
        redemptionLogs.forEach(log => {
          if (redemptionCountMap[log.customer_phone] !== undefined) {
            redemptionCountMap[log.customer_phone]++;
          }
        });
      }

      recentRewards = rewardLogs.map(log => {
        const phone = log.customer_phone;
        return {
          user_phone: phone,
          user_name: nameMap[phone] || 'Unknown',
          total_redemptions: redemptionCountMap[phone] || 0,
          created_at: log.created_at
        };
      });
    }

    // topCustomers: stamp_cards ordered by calculated lifetime_stamps desc (Top 10)
    allCardsCalculated.sort((a, b) => b.lifetime_stamps - a.lifetime_stamps);
    const topCustomers = allCardsCalculated.slice(0, 10);

    // ==========================================
    // 3. CONSOLIDATED RESPONSE
    // ==========================================
    res.json({
      summary: {
        total_stamps_issued: stampsCount || 0,
        rewards_redeemed: rewardsCount || 0,
        new_customers: newCustomers,
        returning_customers: returningCustomers,
        repeat_customer_rate: repeatRate
      },
      details: {
        stampsTimeline,
        recentRewards,
        topCustomers
      }
    });

  } catch (err) {
    console.error('[Analytics Controller Error] Fatal error:', err.message);
    res.status(500).json({ message: 'Internal server error calculating analytics.' });
  }
}

module.exports = {
  getMerchantAnalytics
};
