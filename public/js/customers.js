// Customers tab logic for StampLoyal B2B merchant portal
(function () {
  const searchInput = document.getElementById('customers-search');
  const tableBody = document.getElementById('customers-table-body');
  const countLabel = document.getElementById('customers-count-label');
  
  // Drawer elements
  const slideDrawer = document.getElementById('slide-drawer');
  const drawerOverlay = document.getElementById('drawer-overlay');
  const drawerCloseBtn = document.getElementById('drawer-close');
  const drawerCustName = document.getElementById('drawer-cust-name');
  const drawerCustPhone = document.getElementById('drawer-cust-phone');
  const drawerHistoryTimeline = document.getElementById('drawer-history-timeline');

  let searchTimeout = null;

  // Fetch customers from API
  async function loadCustomers(searchQuery = '') {
    try {
      const res = await fetch(`/api/customers?q=${encodeURIComponent(searchQuery)}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        }
      });

      if (!res.ok) {
        if (res.status === 401) {
          window.location.href = '/';
          return;
        }
        const err = await res.json();
        window.showToast(err.message || 'Error loading customers', 'error');
        return;
      }

      const customers = await res.json();
      renderCustomersTable(customers);
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading customers', 'error');
    }
  }

  // Render Table
  function renderCustomersTable(customers) {
    countLabel.textContent = `${customers.length} total`;
    tableBody.innerHTML = '';

    if (customers.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: var(--text-secondary); padding: 3rem;">
            No customers found matching this criteria.
          </td>
        </tr>
      `;
      return;
    }

    const threshold = window.shopThreshold || 5;

    customers.forEach(customer => {
      const tr = document.createElement('tr');
      tr.addEventListener('click', () => openCustomerDrawer(customer));

      const nameCell = document.createElement('td');
      nameCell.textContent = customer.name || '—';
      nameCell.style.fontWeight = '500';

      const phoneCell = document.createElement('td');
      phoneCell.textContent = formatPhoneDisplay(customer.phone);

      const stampsCell = document.createElement('td');
      stampsCell.innerHTML = `<span class="bold-accent">${customer.stamp_count}/${threshold}</span>`;

      const redemptionsCell = document.createElement('td');
      redemptionsCell.textContent = customer.total_redemptions || 0;

      const visitCell = document.createElement('td');
      visitCell.textContent = formatDate(customer.last_visit);

      tr.appendChild(nameCell);
      tr.appendChild(phoneCell);
      tr.appendChild(stampsCell);
      tr.appendChild(redemptionsCell);
      tr.appendChild(visitCell);

      tableBody.appendChild(tr);
    });
  }

  function formatPhoneDisplay(phone) {
    if (phone.length === 10) {
      return `${phone.slice(0, 5)} ${phone.slice(5)}`;
    }
    return phone;
  }

  function formatDate(isoString) {
    if (!isoString) return '—';
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // Real-time search debounce
  searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      loadCustomers(e.target.value);
    }, 300);
  });

  // Drawer handlers
  async function openCustomerDrawer(customer) {
    drawerCustName.textContent = customer.name || 'Valued Customer';
    drawerCustPhone.textContent = formatPhoneDisplay(customer.phone);
    drawerHistoryTimeline.innerHTML = '<div style="color: var(--text-secondary); text-align: center; padding: 2rem;">Loading audit history...</div>';

    // Show Drawer
    slideDrawer.classList.add('open');
    drawerOverlay.classList.add('active');

    try {
      const res = await fetch(`/api/customers/${customer.id}/logs`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        }
      });

      if (!res.ok) {
        drawerHistoryTimeline.innerHTML = '<div style="color: var(--accent-red); text-align: center; padding: 2rem;">Failed to load logs.</div>';
        return;
      }

      const logs = await res.json();
      renderTimeline(logs);
    } catch (err) {
      console.error(err);
      drawerHistoryTimeline.innerHTML = '<div style="color: var(--accent-red); text-align: center; padding: 2rem;">Network error loading logs.</div>';
    }
  }

  function renderTimeline(logs) {
    drawerHistoryTimeline.innerHTML = '';

    if (logs.length === 0) {
      drawerHistoryTimeline.innerHTML = `
        <div style="color: var(--text-secondary); text-align: center; padding: 2rem;">
          No loyalty stamp activity logged.
        </div>
      `;
      return;
    }

    logs.forEach(log => {
      const item = document.createElement('div');
      item.className = 'timeline-item';

      const dot = document.createElement('div');
      dot.className = `timeline-dot ${log.action}`;

      const body = document.createElement('div');
      body.className = 'timeline-body';

      const title = document.createElement('div');
      title.className = 'timeline-title';
      title.textContent = formatActionTitle(log.action);

      const time = document.createElement('div');
      time.className = 'timeline-time';
      time.textContent = formatDate(log.created_at);

      body.appendChild(title);
      body.appendChild(time);
      item.appendChild(dot);
      item.appendChild(body);

      drawerHistoryTimeline.appendChild(item);
    });
  }

  function formatActionTitle(action) {
    switch (action) {
      case 'stamp_added':
        return 'Stamp Issued';
      case 'stamp_undone':
        return 'Stamp Reverted (Undo)';
      case 'reward_redeemed':
        return 'Reward Claimed & Reset';
      default:
        return action;
    }
  }

  function closeDrawer() {
    slideDrawer.classList.remove('open');
    drawerOverlay.classList.remove('active');
  }

  drawerCloseBtn.addEventListener('click', closeDrawer);
  drawerOverlay.addEventListener('click', closeDrawer);

  // CSV Export logic
  const exportBtn = document.getElementById('btn-export-csv');
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      try {
        exportBtn.disabled = true;
        // Fetch all customers (no search query)
        const res = await fetch('/api/customers', {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
          }
        });

        if (!res.ok) {
          const err = await res.json();
          window.showToast(err.message || 'Error exporting customers', 'error');
          exportBtn.disabled = false;
          return;
        }

        const customers = await res.json();
        if (customers.length === 0) {
          window.showToast('No customer data available to export.', 'info');
          exportBtn.disabled = false;
          return;
        }

        downloadCSV(customers);
        window.showToast('CSV export successful!', 'success');
        exportBtn.disabled = false;
      } catch (err) {
        console.error(err);
        window.showToast('Network error exporting CSV', 'error');
        exportBtn.disabled = false;
      }
    });
  }

  function downloadCSV(data) {
    const headers = ['ID', 'Name', 'Phone', 'Stamp Count', 'Total Redemptions', 'Last Visit', 'Created At'];
    const rows = data.map(customer => [
      customer.id,
      customer.name || '',
      customer.phone,
      customer.stamp_count,
      customer.total_redemptions,
      customer.last_visit ? new Date(customer.last_visit).toISOString() : '',
      customer.created_at ? new Date(customer.created_at).toISOString() : ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(value => {
        const strVal = String(value);
        if (/[",\n\r]/.test(strVal)) {
          return `"${strVal.replace(/"/g, '""')}"`;
        }
        return strVal;
      }).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    const shopName = localStorage.getItem('shop_name') || 'shop';
    const cleanShopName = shopName.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const filename = `${cleanShopName}_customers_${new Date().toISOString().slice(0, 10)}.csv`;

    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Expose load trigger globally
  window.loadCustomersTab = () => {
    searchInput.value = '';
    loadCustomers();
  };
})();
