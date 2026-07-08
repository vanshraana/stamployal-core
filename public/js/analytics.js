(function () {
  // Global details cache populated on load
  let cachedDetails = null;
  let activeView = null; // 'STAMPS', 'REWARDS', or 'CUSTOMERS'
  let chartInstance = null; // Store Chart.js instance to destroy/re-render correctly

  const cardStamps = document.getElementById('card-analytics-stamps');
  const cardRewards = document.getElementById('card-analytics-rewards');
  const cardSplit = document.getElementById('card-analytics-split');
  const cardRate = document.getElementById('card-analytics-rate');

  const detailsPanel = document.getElementById('analytics-details-panel');
  const panelTitle = document.getElementById('analytics-panel-title');
  const panelSubtitle = document.getElementById('analytics-panel-subtitle');
  const btnCloseDetails = document.getElementById('btn-close-analytics-details');

  const chartView = document.getElementById('analytics-chart-view');
  const tableView = document.getElementById('analytics-table-view');
  const tableHead = document.getElementById('analytics-table-head');
  const tableBody = document.getElementById('analytics-table-body');

  // Bind click triggers to cards
  cardStamps.addEventListener('click', () => toggleDetails('STAMPS'));
  cardRewards.addEventListener('click', () => toggleDetails('REWARDS'));
  cardSplit.addEventListener('click', () => toggleDetails('CUSTOMERS'));
  cardRate.addEventListener('click', () => toggleDetails('CUSTOMERS'));

  btnCloseDetails.addEventListener('click', () => closeDetailsPanel());

  // Main dynamic loader
  async function loadAnalyticsData() {
    const analyticsStamps = document.getElementById('analytics-stamps-issued');
    const analyticsRewards = document.getElementById('analytics-rewards-redeemed');
    const analyticsNew = document.getElementById('analytics-new-cust');
    const analyticsReturning = document.getElementById('analytics-returning-cust');
    const analyticsSplitBar = document.getElementById('analytics-split-progress');
    const analyticsRepeatRate = document.getElementById('analytics-repeat-rate');

    try {
      const token = localStorage.getItem('shop_token');
      if (!token) return;

      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));
      const merchantId = payload.shopId;

      const res = await fetch(`/api/analytics/${merchantId}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res.ok) {
        throw new Error('Failed to load analytics.');
      }

      const data = await res.json();

      // 1. Populate summary cards
      analyticsStamps.textContent = data.summary.total_stamps_issued.toLocaleString();
      analyticsRewards.textContent = data.summary.rewards_redeemed.toLocaleString();
      analyticsNew.textContent = data.summary.new_customers.toLocaleString();
      analyticsReturning.textContent = data.summary.returning_customers.toLocaleString();
      analyticsRepeatRate.textContent = `${data.summary.repeat_customer_rate.toFixed(1)}%`;

      // Update split bar
      const total = data.summary.new_customers + data.summary.returning_customers;
      const returningPercent = total > 0 ? (data.summary.returning_customers / total) * 100 : 0;
      analyticsSplitBar.style.width = `${returningPercent}%`;

      // 2. Cache details arrays
      cachedDetails = data.details;

      // 3. Re-render details if panel is open
      if (activeView) {
        renderDetails();
      }

    } catch (err) {
      console.error('Error loading analytics:', err);
      window.showToast('Network error loading analytics metrics', 'error');
    }
  }

  // Toggle details section
  function toggleDetails(viewType) {
    if (activeView === viewType) {
      closeDetailsPanel();
    } else {
      activeView = viewType;
      renderDetails();
    }
  }

  // Close details section
  function closeDetailsPanel() {
    activeView = null;
    detailsPanel.classList.add('hidden');
    removeCardActiveStyles();
  }

  // Render details based on activeView
  function renderDetails() {
    if (!cachedDetails) return;

    // Show details panel
    detailsPanel.classList.remove('hidden');

    // Reset visibility of nested views
    chartView.classList.add('hidden');
    tableView.classList.add('hidden');

    // Highlight active card border
    removeCardActiveStyles();

    if (activeView === 'STAMPS') {
      highlightActiveCard(cardStamps, 'var(--accent-green)');
      panelTitle.textContent = 'Stamps Timeline (Last 30 Days)';
      panelSubtitle.textContent = 'Daily volume tracking for stamp additions';
      chartView.classList.remove('hidden');
      renderStampsChart();
    } 
    else if (activeView === 'REWARDS') {
      highlightActiveCard(cardRewards, '#eab308');
      panelTitle.textContent = 'Recent Reward Redemptions';
      panelSubtitle.textContent = 'Audit table showing the last 10 loyalty claims';
      tableView.classList.remove('hidden');
      renderRewardsTable();
    } 
    else if (activeView === 'CUSTOMERS') {
      highlightActiveCard(cardSplit, '#3b82f6');
      highlightActiveCard(cardRate, '#3b82f6');
      panelTitle.textContent = 'Top Customer Directory';
      panelSubtitle.textContent = 'Top 10 customer accounts sorted by lifetime loyalty progress';
      tableView.classList.remove('hidden');
      renderCustomersTable();
    }
  }

  // Highlight card boundary
  function highlightActiveCard(cardElement, color) {
    if (cardElement) {
      cardElement.style.borderColor = color;
      cardElement.style.boxShadow = `0 0 15px ${color}1a`;
    }
  }

  // Reset all card active styles
  function removeCardActiveStyles() {
    [cardStamps, cardRewards, cardSplit, cardRate].forEach(card => {
      if (card) {
        card.style.borderColor = 'var(--border)';
        card.style.boxShadow = 'none';
      }
    });
  }

  // Render Chart.js line chart for stampsTimeline
  function renderStampsChart() {
    const ctx = document.getElementById('analytics-timeline-chart').getContext('2d');

    // Destroy existing instance to prevent duplicates/glitches
    if (chartInstance) {
      chartInstance.destroy();
    }

    const labels = cachedDetails.stampsTimeline.map(item => {
      try {
        const d = new Date(item.date);
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      } catch (e) {
        return item.date;
      }
    });

    const values = cachedDetails.stampsTimeline.map(item => item.count);

    chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: 'Stamps Issued',
          data: values,
          borderColor: '#22c55e',
          borderWidth: 3,
          backgroundColor: 'rgba(34, 197, 94, 0.05)',
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointBackgroundColor: '#22c55e',
          pointHoverRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            grid: { color: '#262626' },
            ticks: { color: '#737373', font: { size: 10 } }
          },
          y: {
            grid: { color: '#262626' },
            ticks: { color: '#737373', precision: 0, font: { size: 10 } }
          }
        }
      }
    });
  }

  // Render HTML Table for recentRewards
  function renderRewardsTable() {
    tableHead.innerHTML = `
      <tr>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Customer Name</th>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Phone Number</th>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Total Redemptions</th>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase; text-align: right;">Redeemed At</th>
      </tr>
    `;

    if (cachedDetails.recentRewards.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="4" style="padding: 2rem; text-align: center; color: var(--text-secondary);">No recent reward redemptions recorded.</td></tr>`;
      return;
    }

    tableBody.innerHTML = cachedDetails.recentRewards.map(row => {
      const name = row.user_name || 'Unknown';
      const formattedPhone = formatIndianPhone(row.user_phone);
      const formattedDate = formatTime(row.created_at);
      return `
        <tr style="border-bottom: 1px solid var(--border);">
          <td style="padding: 1rem; font-size: 0.9rem; color: #ffffff;">${name}</td>
          <td style="padding: 1rem; font-size: 0.9rem; color: #ffffff;">${formattedPhone}</td>
          <td style="padding: 1rem; font-size: 0.9rem; color: #ffffff;">
            <span style="display: inline-block; padding: 0.25rem 0.5rem; border-radius: 6px; backgroundColor: rgba(59, 130, 246, 0.12); color: #3b82f6; font-size: 0.75rem; font-weight: 600; border: 1px solid rgba(59, 130, 246, 0.2);">${row.total_redemptions} claims</span>
          </td>
          <td style="padding: 1rem; font-size: 0.9rem; color: var(--text-secondary); text-align: right;">${formattedDate}</td>
        </tr>
      `;
    }).join('');
  }

  // Render HTML Table for topCustomers
  function renderCustomersTable() {
    tableHead.innerHTML = `
      <tr>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Customer Name</th>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Phone Number</th>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase;">Lifetime Stamps</th>
        <th style="padding: 0.75rem 1rem; border-bottom: 2px solid var(--border); font-size: 0.75rem; color: var(--text-secondary); text-transform: uppercase; text-align: right;">First Registered</th>
      </tr>
    `;

    if (cachedDetails.topCustomers.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="4" style="padding: 2rem; text-align: center; color: var(--text-secondary);">No customers registered yet.</td></tr>`;
      return;
    }

    tableBody.innerHTML = cachedDetails.topCustomers.map((row, index) => {
      const name = row.user_name || 'Unknown';
      const formattedPhone = formatIndianPhone(row.user_phone);
      const formattedDate = formatDate(row.created_at);
      return `
        <tr style="border-bottom: 1px solid var(--border);">
          <td style="padding: 1rem; font-size: 0.9rem; color: #ffffff; font-weight: 600;">
            <span style="display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; backgroundColor: #262626; color: #a3a3a3; font-size: 0.75rem; font-weight: bold; margin-right: 0.75rem; border: 1px solid var(--border);">${index + 1}</span>
            ${name}
          </td>
          <td style="padding: 1rem; font-size: 0.9rem; color: #ffffff;">${formattedPhone}</td>
          <td style="padding: 1rem; font-size: 0.9rem; color: #ffffff;">
            <span style="display: inline-block; padding: 0.25rem 0.5rem; border-radius: 6px; backgroundColor: rgba(168, 85, 247, 0.12); color: #a855f7; font-size: 0.75rem; font-weight: 600; border: 1px solid rgba(168, 85, 247, 0.2);">${row.lifetime_stamps} stamps</span>
          </td>
          <td style="padding: 1rem; font-size: 0.9rem; color: var(--text-secondary); text-align: right;">${formattedDate}</td>
        </tr>
      `;
    }).join('');
  }

  // Date and phone helpers
  function formatDate(isoString) {
    if (!isoString) return 'N/A';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return isoString;
    }
  }

  function formatTime(isoString) {
    if (!isoString) return 'N/A';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) + ' - ' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch (e) {
      return isoString;
    }
  }

  // Format 10-digit Indian phones (+91 XXXXX XXXXX)
  function formatIndianPhone(phone) {
    if (!phone) return 'Unknown';
    let cleaned = ('' + phone).replace(/\D/g, '');
    if (cleaned.length === 12 && cleaned.startsWith('91')) {
      cleaned = cleaned.slice(2);
    }
    if (cleaned.length === 10) {
      return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
    }
    return phone;
  }

  // Expose load trigger globally
  window.loadAnalyticsTab = loadAnalyticsData;
})();
