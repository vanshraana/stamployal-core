// Analytics tab logic for Merchant Dashboard
(function () {
  const distContainer = document.getElementById('rating-distribution-container');
  const topChipsList = document.getElementById('top-chips-list');

  async function loadAnalytics() {
    try {
      const res = await fetch('/api/reviews/analytics', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        }
      });

      if (!res.ok) {
        window.showToast('Failed to load analytics data', 'error');
        return;
      }

      const data = await res.json();
      renderAnalytics(data);
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading analytics', 'error');
    }
  }

  function renderAnalytics(data) {
    const { totalReviews, distribution, topChips } = data;

    // Render distribution
    distContainer.innerHTML = '';
    [5, 4, 3, 2, 1].forEach(star => {
      const count = distribution[star] || 0;
      const percentage = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;

      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '1rem';
      row.style.marginBottom = '0.75rem';

      row.innerHTML = `
        <span style="font-size: 0.85rem; font-weight: 600; width: 60px; color: var(--accent-gold);">${star} ★</span>
        <div style="flex: 1; background-color: var(--bg-primary); height: 10px; border-radius: 5px; overflow: hidden; border: 1px solid var(--border);">
          <div style="width: ${percentage}%; background-color: var(--accent-gold); height: 100%; transition: width 0.3s ease;"></div>
        </div>
        <span style="font-size: 0.85rem; font-weight: 500; width: 60px; text-align: right; color: var(--text-secondary);">${count} (${percentage}%)</span>
      `;

      distContainer.appendChild(row);
    });

    // Render top suggestion chips
    topChipsList.innerHTML = '';
    if (!topChips || topChips.length === 0) {
      topChipsList.innerHTML = '<div style="color: var(--text-secondary); padding: 1.5rem; text-align: center;">No suggestion chip data recorded yet.</div>';
      return;
    }

    topChips.forEach(item => {
      const li = document.createElement('li');
      li.style.display = 'flex';
      li.style.alignItems = 'center';
      li.style.justifyContent = 'space-between';
      li.style.padding = '0.75rem 0';
      li.style.borderBottom = '1px solid var(--border)';

      li.innerHTML = `
        <span style="font-weight: 500; font-size: 0.9rem;">${item.tag}</span>
        <span class="badge badge-green">${item.count} selections</span>
      `;

      topChipsList.appendChild(li);
    });
  }

  window.loadAnalyticsTab = loadAnalytics;
})();
