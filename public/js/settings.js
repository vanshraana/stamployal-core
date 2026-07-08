// Settings tab and Dashboard Bootstrap logic
(function () {
  // Stat Card fields
  const statCustomers = document.getElementById('stat-customers');
  const statStamps = document.getElementById('stat-stamps');
  const statRedemptions = document.getElementById('stat-redemptions');
  const statReady = document.getElementById('stat-ready');

  // Settings form fields
  const settingsForm = document.getElementById('dashboard-settings-form');
  const shopNameInput = document.getElementById('settings-shop-name');
  const thresholdInput = document.getElementById('settings-threshold');
  const descriptionInput = document.getElementById('settings-reward-description');
  const googleReviewInput = document.getElementById('settings-google-review-link');
  const copyAiLinkBtn = document.getElementById('copy-ai-link-btn');
  const statusInput = document.getElementById('settings-status');
  const statusLabel = document.getElementById('status-toggle-label');

  // Custom WhatsApp settings form fields
  const waSettingsForm = document.getElementById('dashboard-whatsapp-settings-form');
  const useCustomWaCheckbox = document.getElementById('settings-use-custom-wa');
  const customWaFieldsDiv = document.getElementById('custom-wa-fields');
  const customWaPhoneInput = document.getElementById('settings-custom-wa-phone-id');
  const customWaTokenInput = document.getElementById('settings-custom-wa-token');

  // Status toggle helper label update
  statusInput.addEventListener('change', (e) => {
    statusLabel.textContent = e.target.checked ? 'Active' : 'Inactive';
  });

  // Custom WhatsApp toggle helper visibility update
  useCustomWaCheckbox.addEventListener('change', (e) => {
    if (e.target.checked) {
      customWaFieldsDiv.classList.remove('hidden');
    } else {
      customWaFieldsDiv.classList.add('hidden');
    }
  });

  // Load stats and settings form
  async function loadSettingsAndStats() {
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('shop_token')}` };

      // 1. Load Stats
      const statsRes = await fetch('/api/settings/stats', { headers });
      if (statsRes.ok) {
        const stats = await statsRes.json();
        statCustomers.textContent = stats.customersCount;
        statStamps.textContent = stats.stampsAddedCount;
        statRedemptions.textContent = stats.redemptionsCount;
        statReady.textContent = stats.readyToRedeemCount;
      }

      // 2. Load Profile
      const meRes = await fetch('/api/settings/me', { headers });
      if (meRes.ok) {
        const shop = await meRes.json();
        
        // Update global window config for Terminal tab
        window.shopThreshold = shop.reward_threshold;
        window.shopRewardDescription = shop.reward_description;

        // Populate header details
        document.getElementById('header-shop-name').textContent = shop.name;
        document.getElementById('header-shop-email').textContent = shop.email;

        // Populate general form
        shopNameInput.value = shop.name;
        thresholdInput.value = shop.reward_threshold;
        descriptionInput.value = shop.reward_description;
        if (googleReviewInput) {
          googleReviewInput.value = shop.google_review_link || '';
        }
        
        if (copyAiLinkBtn) {
          copyAiLinkBtn.setAttribute('data-shop-id', shop.id);
        }
        
        statusInput.checked = !!shop.is_active;
        statusLabel.textContent = shop.is_active ? 'Active' : 'Inactive';

        // Populate WhatsApp credentials form
        useCustomWaCheckbox.checked = !!shop.use_custom_whatsapp;
        if (shop.use_custom_whatsapp) {
          customWaFieldsDiv.classList.remove('hidden');
        } else {
          customWaFieldsDiv.classList.add('hidden');
        }
        customWaPhoneInput.value = shop.custom_wa_phone_id || '';
        customWaTokenInput.value = shop.custom_wa_token || '';
      }
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading settings profile', 'error');
    }
  }

  // Handle Settings Save Submit
  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const shop_name = shopNameInput.value;
    const reward_threshold = thresholdInput.value;
    const reward_description = descriptionInput.value;
    const google_review_link = googleReviewInput ? googleReviewInput.value : '';
    const is_active = statusInput.checked;

    try {
      const res = await fetch('/api/settings/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        },
        body: JSON.stringify({
          shop_name,
          reward_threshold,
          reward_description,
          google_review_link,
          is_active
        })
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to save changes', 'error');
        return;
      }

      window.showToast('Settings saved successfully!', 'success');
      
      // Update global caching variables
      window.shopThreshold = data.reward_threshold;
      window.shopRewardDescription = data.reward_description;
      localStorage.setItem('shop_name', data.name);
      
      // Update header UI
      document.getElementById('header-shop-name').textContent = data.name;

      // Reload settings & stats to make sure dashboard cards sync up
      loadSettingsAndStats();
    } catch (err) {
      console.error(err);
      window.showToast('Network error, failed to save settings', 'error');
    }
  });

  // Handle WhatsApp Credentials Save Submit
  waSettingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const use_custom_whatsapp = useCustomWaCheckbox.checked;
    const custom_wa_phone_id = customWaPhoneInput.value;
    const custom_wa_token = customWaTokenInput.value;

    try {
      const res = await fetch('/api/settings/whatsapp-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        },
        body: JSON.stringify({
          use_custom_whatsapp,
          custom_wa_phone_id,
          custom_wa_token
        })
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to save WhatsApp settings', 'error');
        return;
      }

      window.showToast('WhatsApp settings saved successfully!', 'success');
      loadSettingsAndStats();
    } catch (err) {
      console.error(err);
      window.showToast('Network error, failed to save WhatsApp settings', 'error');
    }
  });

  // Handle Copy AI Link Click
  if (copyAiLinkBtn) {
    copyAiLinkBtn.addEventListener('click', async () => {
      const shopId = copyAiLinkBtn.getAttribute('data-shop-id');
      if (!shopId) {
        window.showToast('Shop details not loaded yet.', 'error');
        return;
      }

      // 1. Autosave the current inputs to Supabase in real-time
      const shop_name = shopNameInput.value;
      const reward_threshold = thresholdInput.value;
      const reward_description = descriptionInput.value;
      const google_review_link = googleReviewInput ? googleReviewInput.value : '';
      const is_active = statusInput.checked;

      try {
        const res = await fetch('/api/settings/me', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
          },
          body: JSON.stringify({
            shop_name,
            reward_threshold,
            reward_description,
            google_review_link,
            is_active
          })
        });

        if (res.ok) {
          const data = await res.json();
          // Update local caches and header in real-time
          window.shopThreshold = data.reward_threshold;
          window.shopRewardDescription = data.reward_description;
          localStorage.setItem('shop_name', data.name);
          document.getElementById('header-shop-name').textContent = data.name;
          window.showToast('Settings saved & link updated!', 'success');
        } else {
          console.warn('Settings autosave failed.');
        }
      } catch (err) {
        console.error('Settings autosave network error:', err);
      }

      // 2. Copy and navigate
      const rateUrl = `${window.location.origin}/rate.html?merchant_id=${shopId}`;

      try {
        await navigator.clipboard.writeText(rateUrl);
        window.showToast('AI Review Link copied!', 'success');
        
        // Open rate portal in a new tab
        window.open(rateUrl, '_blank');
      } catch (err) {
        console.error('Failed to copy rate link:', err);
        window.showToast('Failed to copy, opening review link...', 'info');
        window.open(rateUrl, '_blank');
      }
    });
  }

  // Expose load trigger globally
  window.loadShopSettingsAndStats = loadSettingsAndStats;
})();
