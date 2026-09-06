// SaaS Admin operator console logic for AI Review Platform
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
  const metricReviews = document.getElementById('metric-reviews');
  const metricRedirects = document.getElementById('metric-redirects');
  const metricMrr = document.getElementById('metric-mrr');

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
    if (window.lucide) lucide.createIcons();

    setTimeout(() => {
      toast.style.animation = 'toastIn 0.3s reverse forwards';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  };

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

  // Admin login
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

  btnLogout.addEventListener('click', () => {
    localStorage.removeItem('admin_token');
    window.location.reload();
  });

  async function loadAdminDashboard() {
    const token = localStorage.getItem('admin_token');
    if (!token) return;

    try {
      const res = await fetch('/api/admin/shops', {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${token}` }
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

  function renderDashboard(data) {
    const { stats, shops } = data;

    metricTenants.textContent = stats.totalTenants;
    metricSubscribed.textContent = stats.activeTenants;
    metricReviews.textContent = stats.totalReviewsGenerated;
    metricRedirects.textContent = stats.totalGoogleRedirects;
    metricMrr.textContent = `$${stats.totalMRR.toFixed(2)}`;

    tableBody.innerHTML = '';

    if (shops.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="9" style="text-align: center; color: var(--text-secondary); padding: 3rem;">
            No tenant shops registered on this platform.
          </td>
        </tr>
      `;
      return;
    }

    shops.forEach(shop => {
      const tr = document.createElement('tr');

      const nameTd = document.createElement('td');
      nameTd.textContent = shop.name;
      nameTd.style.fontWeight = '600';

      const catTd = document.createElement('td');
      const catBadge = document.createElement('span');
      catBadge.className = 'badge badge-blue';
      catBadge.textContent = shop.category || 'cafe';
      catTd.appendChild(catBadge);

      const emailTd = document.createElement('td');
      emailTd.textContent = shop.email;

      const subTd = document.createElement('td');
      const subBadge = document.createElement('span');
      const isSub = shop.subscription_status === 'active';
      subBadge.className = `badge ${isSub ? 'badge-green' : 'badge-orange'}`;
      subBadge.textContent = shop.subscription_status;
      subTd.appendChild(subBadge);

      const revTd = document.createElement('td');
      revTd.textContent = shop.reviewsCount || 0;

      const redTd = document.createElement('td');
      redTd.textContent = shop.redirectsCount || 0;

      const mrrTd = document.createElement('td');
      mrrTd.textContent = `$${Number(shop.mrr_fee || 0).toFixed(2)}`;

      const accessTd = document.createElement('td');
      const isSuspended = shop.subscription_status === 'suspended';
      accessTd.innerHTML = isSuspended 
        ? '<span style="color: var(--accent-red); font-weight: 500;">Suspended</span>' 
        : '<span style="color: var(--accent-green); font-weight: 500;">Active</span>';

      const actionsTd = document.createElement('td');
      actionsTd.style.textAlign = 'right';
      actionsTd.style.whiteSpace = 'nowrap';

      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-secondary';
      editBtn.style.padding = '0.375rem 0.5rem';
      editBtn.style.marginRight = '0.5rem';
      editBtn.innerHTML = '<i data-lucide="edit" style="width: 14px; height: 14px;"></i>';
      editBtn.addEventListener('click', () => openEditModal(shop));

      const suspendBtn = document.createElement('button');
      suspendBtn.className = isSuspended ? 'btn btn-success' : 'btn btn-danger';
      suspendBtn.style.padding = '0.375rem 0.75rem';
      suspendBtn.textContent = isSuspended ? 'Unsuspend' : 'Suspend';
      suspendBtn.addEventListener('click', () => toggleSuspend(shop.id));

      actionsTd.appendChild(editBtn);
      actionsTd.appendChild(suspendBtn);

      tr.appendChild(nameTd);
      tr.appendChild(catTd);
      tr.appendChild(emailTd);
      tr.appendChild(subTd);
      tr.appendChild(revTd);
      tr.appendChild(redTd);
      tr.appendChild(mrrTd);
      tr.appendChild(accessTd);
      tr.appendChild(actionsTd);

      tableBody.appendChild(tr);
    });

    if (window.lucide) lucide.createIcons();
  }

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
        window.showToast(data.message || 'Failed to update status.', 'error');
        return;
      }

      window.showToast('Shop status updated successfully!', 'success');
      loadAdminDashboard();
    } catch (err) {
      window.showToast('Network error toggling status.', 'error');
    }
  }

  btnCreateShop.addEventListener('click', () => {
    createForm.reset();
    createModal.classList.add('active');
  });

  createForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('create-shop-name').value;
    const category = document.getElementById('create-category').value;
    const email = document.getElementById('create-owner-email').value;
    const password = document.getElementById('create-shop-password').value;
    const google_place_id = document.getElementById('create-place-id').value;
    const mrr_fee = document.getElementById('create-mrr-fee').value;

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
          category,
          email,
          password,
          google_place_id,
          mrr_fee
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

  function openEditModal(shop) {
    document.getElementById('edit-shop-id').value = shop.id;
    document.getElementById('edit-shop-name').value = shop.name;
    document.getElementById('edit-category').value = shop.category || 'cafe';
    document.getElementById('edit-subscription-status').value = shop.subscription_status;
    document.getElementById('edit-mrr-fee').value = shop.mrr_fee;
    document.getElementById('edit-place-id').value = shop.google_place_id || '';

    editModal.classList.add('active');
  }

  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-shop-id').value;
    const name = document.getElementById('edit-shop-name').value;
    const category = document.getElementById('edit-category').value;
    const subscription_status = document.getElementById('edit-subscription-status').value;
    const mrr_fee = document.getElementById('edit-mrr-fee').value;
    const google_place_id = document.getElementById('edit-place-id').value;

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
          category,
          subscription_status,
          mrr_fee,
          google_place_id
        })
      });

      const data = await res.json();
      if (!res.ok) {
        window.showToast(data.message || 'Failed to update shop.', 'error');
        return;
      }

      window.showToast('Shop configurations updated!', 'success');
      editModal.classList.remove('active');
      loadAdminDashboard();
    } catch (err) {
      window.showToast('Network error updating shop config.', 'error');
    }
  });

  checkAdminSession();
})();
