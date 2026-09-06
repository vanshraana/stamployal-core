// Settings tab and Dashboard Bootstrap logic for AI Review Platform
(function () {
  // Stat Card fields
  const statTotalReviews = document.getElementById('stat-total-reviews');
  const statRedirects = document.getElementById('stat-redirects');
  const statFiveStar = document.getElementById('stat-five-star');
  const statAvgRating = document.getElementById('stat-avg-rating');

  // Settings form fields
  const settingsForm = document.getElementById('dashboard-settings-form');
  const shopNameInput = document.getElementById('settings-shop-name');
  const categorySelect = document.getElementById('settings-category');
  const placeIdInput = document.getElementById('settings-google-place-id');
  const statusInput = document.getElementById('settings-status');
  const statusLabel = document.getElementById('status-toggle-label');

  // Status toggle helper label update
  statusInput.addEventListener('change', (e) => {
    statusLabel.textContent = e.target.checked ? 'Active' : 'Inactive';
  });

  // Load stats and settings form
  async function loadSettingsAndStats() {
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('shop_token')}` };

      // 1. Load Stats
      const statsRes = await fetch('/api/settings/stats', { headers });
      if (statsRes.ok) {
        const stats = await statsRes.json();
        if (statTotalReviews) statTotalReviews.textContent = stats.totalReviewsCount;
        if (statRedirects) statRedirects.textContent = stats.googleRedirectsCount;
        if (statFiveStar) statFiveStar.textContent = stats.fiveStarCount;
        if (statAvgRating) statAvgRating.textContent = `${stats.avgRating} ★`;
      }

      // 2. Load Profile
      const meRes = await fetch('/api/settings/me', { headers });
      if (meRes.ok) {
        const shop = await meRes.json();

        // Populate header details
        document.getElementById('header-shop-name').textContent = shop.name;
        document.getElementById('header-shop-email').textContent = shop.email;

        // Populate form
        if (shopNameInput) shopNameInput.value = shop.name;
        if (categorySelect) categorySelect.value = shop.category || 'cafe';
        if (placeIdInput) placeIdInput.value = shop.google_place_id || '';
        
        if (statusInput) {
          statusInput.checked = !!shop.is_active;
          statusLabel.textContent = shop.is_active ? 'Active' : 'Inactive';
        }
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
    const category = categorySelect.value;
    const google_place_id = placeIdInput.value;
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
          category,
          google_place_id,
          is_active
        })
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to save changes', 'error');
        return;
      }

      window.showToast('Settings saved successfully!', 'success');
      localStorage.setItem('shop_name', data.name);
      document.getElementById('header-shop-name').textContent = data.name;

      loadSettingsAndStats();
    } catch (err) {
      console.error(err);
      window.showToast('Network error, failed to save settings', 'error');
    }
  });

  window.loadShopSettingsAndStats = loadSettingsAndStats;
})();
