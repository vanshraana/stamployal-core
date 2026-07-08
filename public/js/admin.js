// SaaS Admin operator console logic
(function () {
  const authScreen = document.getElementById('admin-auth-screen');
  const consoleScreen = document.getElementById('admin-console-screen');
  const loginForm = document.getElementById('admin-login-form');
  const adminEmailInput = document.getElementById('admin-email');
  const adminPasswordInput = document.getElementById('admin-password');
  const btnLogout = document.getElementById('btn-admin-logout');

  // Stats Card elements
  const metricTenants = document.getElementById('metric-tenants');
  const metricSubscribed = document.getElementById('metric-subscribed');
  const metricMrr = document.getElementById('metric-mrr');
  const metricApiCost = document.getElementById('metric-apicost');
  const metricNetMargin = document.getElementById('metric-netmargin');

  // Table Body
  const tableBody = document.getElementById('admin-table-body');

  // Modals
  const createModal = document.getElementById('create-shop-modal');
  const editModal = document.getElementById('edit-shop-modal');
  
  const btnCreateShop = document.getElementById('btn-create-shop');
  
  const createForm = document.getElementById('create-shop-form');
  const editForm = document.getElementById('edit-shop-form');

  // Modal Closers
  document.getElementById('create-modal-close').addEventListener('click', () => createModal.classList.remove('active'));
  document.getElementById('btn-cancel-create').addEventListener('click', () => createModal.classList.remove('active'));
  document.getElementById('edit-modal-close').addEventListener('click', () => editModal.classList.remove('active'));
  document.getElementById('btn-cancel-edit').addEventListener('click', () => editModal.classList.remove('active'));

  // Toast System
  window.showToast = function(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'info';
    if (type === 'success') icon = 'check-circle';
    if (type === 'error') icon = 'alert-triangle';

    toast.innerHTML = `<i data-lucide="${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);
    lucide.createIcons();

    setTimeout(() => {
      toast.style.animation = 'toastIn 0.3s reverse forwards';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  };

  // Check login state on startup
  function checkAdminSession() {
    const token = localStorage.getItem('admin_token');
    if (token) {
      authScreen.classList.add('hidden');
      consoleScreen.classList.remove('hidden');
      loadAdminDashboard();
    } else {
      authScreen.classList.remove('hidden');
      consoleScreen.classList.add('hidden');
    }
  }

  // Admin login submit
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = adminEmailInput.value;
    const password = adminPasswordInput.value;

    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Authentication failed.', 'error');
        return;
      }

      localStorage.setItem('admin_token', data.token);
      window.showToast('Authentication approved!', 'success');
      
      authScreen.classList.add('hidden');
      consoleScreen.classList.remove('hidden');
      loadAdminDashboard();
    } catch (err) {
      window.showToast('Network error, please try again.', 'error');
    }
  });

  // Admin logout submit
  btnLogout.addEventListener('click', () => {
    localStorage.removeItem('admin_token');
    window.location.reload();
  });

  // Fetch dashboard shops
  async function loadAdminDashboard() {
    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const res = await fetch('/api/admin/shops', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem('admin_token');
          checkAdminSession();
          window.showToast('Session expired, please login again.', 'error');
          return;
        }
        window.showToast('Failed to load operations dashboard.', 'error');
        return;
      }

      const data = await res.json();
      renderDashboard(data);
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading dashboard.', 'error');
    }
  }

  // Render metrics and table
  function renderDashboard(data) {
    const { stats, shops } = data;

    // Aggregates
    metricTenants.textContent = stats.totalTenants;
    metricSubscribed.textContent = stats.activeTenants;
    metricMrr.textContent = `$${stats.totalMRR.toFixed(2)}`;
    metricApiCost.textContent = `$${stats.totalAPICost.toFixed(2)}`;
    
    // Net Margin color coding
    metricNetMargin.textContent = `$${stats.netMargin.toFixed(2)}`;
    if (stats.netMargin >= 0) {
      metricNetMargin.className = 'stat-value metric-green';
    } else {
      metricNetMargin.className = 'stat-value metric-red';
    }

    // Render Shops Table
    tableBody.innerHTML = '';
    
    if (shops.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="10" style="text-align: center; color: var(--text-secondary); padding: 3rem;">
            No tenant shops registered on this platform.
          </td>
        </tr>
      `;
      return;
    }

    shops.forEach(shop => {
      const tr = document.createElement('tr');

      // Shop Name
      const nameTd = document.createElement('td');
      nameTd.textContent = shop.name;
      nameTd.style.fontWeight = '600';

      // Email
      const emailTd = document.createElement('td');
      emailTd.textContent = shop.email;

      // Subscription badge
      const subTd = document.createElement('td');
      const subBadge = document.createElement('span');
      const isSub = shop.subscription_status === 'active';
      subBadge.className = `badge ${isSub ? 'badge-green' : 'badge-orange'}`;
      subBadge.textContent = shop.subscription_status;
      subTd.appendChild(subBadge);

      // Customers Count
      const custTd = document.createElement('td');
      custTd.textContent = shop.customersCount || 0;

      // Messages Sent
      const msgTd = document.createElement('td');
      msgTd.textContent = shop.messages_sent || 0;

      // MRR Fee
      const mrrTd = document.createElement('td');
      mrrTd.textContent = `$${Number(shop.mrr_fee || 0).toFixed(2)}`;

      // API Cost
      const costTd = document.createElement('td');
      costTd.textContent = `$${Number(shop.apiCost || 0).toFixed(2)}`;

      // Margin
      const marginTd = document.createElement('td');
      marginTd.textContent = `$${Number(shop.margin || 0).toFixed(2)}`;
      if (shop.margin < 0) {
        marginTd.className = 'metric-red';
        marginTd.style.fontWeight = '600';
      } else {
        marginTd.style.fontWeight = '600';
      }

      // Access (Suspended vs Active)
      const accessTd = document.createElement('td');
      const isSuspended = shop.subscription_status === 'suspended';
      accessTd.innerHTML = isSuspended 
        ? '<span style="color: var(--accent-red); font-weight: 500;">Suspended</span>' 
        : '<span style="color: var(--accent-green); font-weight: 500;">Active</span>';

      // Actions Column
      const actionsTd = document.createElement('td');
      actionsTd.style.textAlign = 'right';
      actionsTd.style.whiteSpace = 'nowrap';

      // Edit Button
      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-secondary';
      editBtn.style.padding = '0.375rem 0.5rem';
      editBtn.style.marginRight = '0.5rem';
      editBtn.innerHTML = '<i data-lucide="edit" style="width: 14px; height: 14px;"></i>';
      editBtn.addEventListener('click', () => openEditModal(shop));

      // Suspend Toggle Button
      const suspendBtn = document.createElement('button');
      suspendBtn.className = isSuspended ? 'btn btn-success' : 'btn btn-danger';
      suspendBtn.style.padding = '0.375rem 0.75rem';
      suspendBtn.textContent = isSuspended ? 'Unsuspend' : 'Suspend';
      suspendBtn.addEventListener('click', () => toggleSuspend(shop.id));

      actionsTd.appendChild(editBtn);
      actionsTd.appendChild(suspendBtn);

      // Append all
      tr.appendChild(nameTd);
      tr.appendChild(emailTd);
      tr.appendChild(subTd);
      tr.appendChild(custTd);
      tr.appendChild(msgTd);
      tr.appendChild(mrrTd);
      tr.appendChild(costTd);
      tr.appendChild(marginTd);
      tr.appendChild(accessTd);
      tr.appendChild(actionsTd);

      tableBody.appendChild(tr);
    });

    // Re-trigger icon rendering
    lucide.createIcons();
  }

  // Suspend action
  async function toggleSuspend(shopId) {
    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const res = await fetch(`/api/admin/shops/${shopId}/toggle-suspend`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to update shop status.', 'error');
        return;
      }

      window.showToast('Shop status updated successfully!', 'success');
      loadAdminDashboard();
    } catch (err) {
      window.showToast('Network error toggling status.', 'error');
    }
  }

  // Open creation modal
  btnCreateShop.addEventListener('click', () => {
    createForm.reset();
    createModal.classList.add('active');
  });

  // Create Form Submit
  createForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('create-shop-name').value;
    const email = document.getElementById('create-owner-email').value;
    const password = document.getElementById('create-shop-password').value;
    const reward_threshold = document.getElementById('create-threshold').value;
    const mrr_fee = document.getElementById('create-mrr-fee').value;
    const reward_description = document.getElementById('create-reward-desc').value;

    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const res = await fetch('/api/admin/shops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name,
          email,
          password,
          reward_threshold,
          mrr_fee,
          reward_description
        })
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to create shop account.', 'error');
        return;
      }

      window.showToast('New merchant account created!', 'success');
      createModal.classList.remove('active');
      loadAdminDashboard();
    } catch (err) {
      window.showToast('Network error creating shop account.', 'error');
    }
  });

  // Open edit modal
  function openEditModal(shop) {
    document.getElementById('edit-shop-id').value = shop.id;
    document.getElementById('edit-shop-name').value = shop.name;
    document.getElementById('edit-subscription-status').value = shop.subscription_status;
    document.getElementById('edit-mrr-fee').value = shop.mrr_fee;
    document.getElementById('edit-threshold').value = shop.reward_threshold;

    editModal.classList.add('active');
  }

  // Edit Form Submit
  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-shop-id').value;
    const name = document.getElementById('edit-shop-name').value;
    const subscription_status = document.getElementById('edit-subscription-status').value;
    const mrr_fee = document.getElementById('edit-mrr-fee').value;
    const reward_threshold = document.getElementById('edit-threshold').value;

    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const res = await fetch(`/api/admin/shops/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name,
          subscription_status,
          mrr_fee,
          reward_threshold
        })
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to update shop.', 'error');
        return;
      }

      window.showToast('Shop credentials updated successfully!', 'success');
      editModal.classList.remove('active');
      loadAdminDashboard();
    } catch (err) {
      window.showToast('Network error updating shop config.', 'error');
    }
  });

  // --- Admin Tab Switching ---
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabViews = document.querySelectorAll('.tab-view');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const clickedTab = e.currentTarget.dataset.tab;
      
      tabButtons.forEach(b => b.classList.remove('active'));
      e.currentTarget.classList.add('active');

      tabViews.forEach(view => {
        if (view.id === `view-${clickedTab}`) {
          view.classList.remove('hidden');
        } else {
          view.classList.add('hidden');
        }
      });

      // Load Settings if tab clicked
      if (clickedTab === 'settings') {
        loadAdminSettings();
      } else if (clickedTab === 'overview') {
        loadAdminDashboard();
      }
    });
  });

  // --- Admin Settings Form Logic ---
  const adminSettingsForm = document.getElementById('admin-settings-form');
  const globalPhoneIdInput = document.getElementById('settings-whatsapp-phone-id');
  const globalTokenInput = document.getElementById('settings-whatsapp-token');

  async function loadAdminSettings() {
    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (res.ok) {
        const data = await res.json();
        globalPhoneIdInput.value = data.whatsapp_phone_id || '';
        globalTokenInput.value = data.whatsapp_token || '';
      } else {
        window.showToast('Failed to load global settings.', 'error');
      }
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading global settings.', 'error');
    }
  }

  adminSettingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const whatsapp_phone_id = globalPhoneIdInput.value;
    const whatsapp_token = globalTokenInput.value;

    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ whatsapp_phone_id, whatsapp_token })
      });

      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to save global settings.', 'error');
        return;
      }

      window.showToast('Global settings saved successfully!', 'success');
    } catch (err) {
      console.error(err);
      window.showToast('Network error saving global settings.', 'error');
    }
  });

  // --- Admin WhatsApp Testing Modal ---
  const btnAdminTestWhatsApp = document.getElementById('btn-admin-test-whatsapp');
  const adminTestModal = document.getElementById('admin-whatsapp-test-modal');
  const adminTestModalClose = document.getElementById('admin-test-modal-close');
  const btnAdminCancelTest = document.getElementById('btn-admin-cancel-test');
  const adminTestForm = document.getElementById('admin-whatsapp-test-form');
  const adminTestPhoneInput = document.getElementById('admin-test-phone-input');
  const adminTestTemplateInput = document.getElementById('admin-test-template-input');
  const adminTestParamsCheckbox = document.getElementById('admin-test-params-checkbox');

  // Modal open
  btnAdminTestWhatsApp.addEventListener('click', (e) => {
    e.preventDefault();
    adminTestPhoneInput.value = '';
    // Preserve or reset default template name and checkbox
    if (adminTestTemplateInput) {
      adminTestTemplateInput.value = 'jaspers_market_order_confirmation_v1';
    }
    if (adminTestParamsCheckbox) {
      adminTestParamsCheckbox.checked = true;
    }
    adminTestModal.classList.add('active');
  });

  // Modal close
  function closeAdminTestModal() {
    adminTestModal.classList.remove('active');
  }
  adminTestModalClose.addEventListener('click', closeAdminTestModal);
  btnAdminCancelTest.addEventListener('click', closeAdminTestModal);

  // Submit test
  adminTestForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = adminTestPhoneInput.value;
    const templateName = adminTestTemplateInput ? adminTestTemplateInput.value.trim() : 'jaspers_market_order_confirmation_v1';
    const includeParams = adminTestParamsCheckbox ? adminTestParamsCheckbox.checked : false;
    if (!phone || !templateName) return;

    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const btnSubmit = adminTestForm.querySelector('button[type="submit"]');
      btnSubmit.disabled = true;
      btnSubmit.textContent = 'Sending...';

      const res = await fetch('/api/admin/settings/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          test_phone: phone,
          template_name: templateName,
          include_params: includeParams
        })
      });

      const data = await res.json();
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Send Test Message';

      if (!res.ok) {
        window.showToast(data.message || 'Failed to send test message.', 'error');
        return;
      }

      window.showToast('Test WhatsApp message sent successfully!', 'success');
      closeAdminTestModal();
    } catch (err) {
      window.showToast('Network error testing WhatsApp.', 'error');
    }
  });

  // Run startup
  checkAdminSession();
})();
