// Activity log tab logic for StampLoyal B2B merchant portal
(function () {
  const activityList = document.getElementById('activity-full-list');
  const countLabel = document.getElementById('activity-count-label');
  const pillBtns = document.querySelectorAll('.pill-btn');
  
  let currentFilter = 'all';
  let currentOffset = 0;
  const limit = 50;
  let loadMoreBtn = null;

  // Set up filter click listeners
  pillBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      pillBtns.forEach(p => p.classList.remove('active'));
      e.target.classList.add('active');
      
      currentFilter = e.target.dataset.filter;
      currentOffset = 0;
      loadActivities(false); // Reload and replace existing list
    });
  });

  // Load activities
  async function loadActivities(append = false) {
    if (!append) {
      activityList.innerHTML = '<div style="color: var(--text-secondary); text-align: center; padding: 3rem;">Loading activities...</div>';
    }

    try {
      const typeParam = currentFilter === 'all' ? '' : `&type=${currentFilter}`;
      const res = await fetch(`/api/stamps/activity?offset=${currentOffset}${typeParam}`, {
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
        window.showToast(err.message || 'Error loading activities', 'error');
        return;
      }

      const logs = await res.json();
      renderActivities(logs, append);
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading activity logs', 'error');
    }
  }

  // Render list
  function renderActivities(logs, append = false) {
    if (!append) {
      activityList.innerHTML = '';
    }

    // Remove existing load more button if present
    if (loadMoreBtn) {
      loadMoreBtn.remove();
      loadMoreBtn = null;
    }

    if (logs.length === 0 && !append) {
      activityList.innerHTML = `
        <div style="color: var(--text-secondary); text-align: center; padding: 4rem 2rem;">
          No stamp activity recorded in this category.
        </div>
      `;
      countLabel.textContent = '0 events';
      return;
    }

    logs.forEach(log => {
      const row = document.createElement('li');
      row.className = 'activity-row';

      const leftDiv = document.createElement('div');
      leftDiv.className = 'activity-left';

      // Badge logic
      const badge = document.createElement('span');
      badge.className = `badge ${getBadgeClass(log.action)}`;
      badge.textContent = getBadgeText(log.action);

      const detailsDiv = document.createElement('div');
      detailsDiv.className = 'activity-details';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'activity-name';
      nameSpan.textContent = log.customer_name || 'Valued Customer';

      const phoneSpan = document.createElement('span');
      phoneSpan.className = 'activity-phone';
      phoneSpan.textContent = formatPhoneDisplay(log.customer_phone);

      detailsDiv.appendChild(nameSpan);
      detailsDiv.appendChild(phoneSpan);
      leftDiv.appendChild(badge);
      leftDiv.appendChild(detailsDiv);

      const rightDiv = document.createElement('div');
      rightDiv.className = 'activity-time';
      rightDiv.textContent = timeAgo(log.created_at);

      row.appendChild(leftDiv);
      row.appendChild(rightDiv);

      activityList.appendChild(row);
    });

    // Update count label (estimation based on elements in list)
    const totalItemsCount = activityList.querySelectorAll('.activity-row').length;
    countLabel.textContent = `${totalItemsCount} events`;

    // Append "Load more" button if we received full page limit
    if (logs.length === limit) {
      loadMoreBtn = document.createElement('button');
      loadMoreBtn.className = 'btn btn-secondary btn-full';
      loadMoreBtn.style.margin = '1.5rem 0 0.5rem';
      loadMoreBtn.textContent = 'Load More';
      loadMoreBtn.addEventListener('click', () => {
        currentOffset += limit;
        loadActivities(true); // Append mode
      });
      activityList.appendChild(loadMoreBtn);
    }
  }

  function getBadgeClass(action) {
    switch (action) {
      case 'stamp_added': return 'badge-blue';
      case 'reward_redeemed': return 'badge-green';
      case 'stamp_undone': return 'badge-orange';
      default: return 'badge-blue';
    }
  }

  function getBadgeText(action) {
    switch (action) {
      case 'stamp_added': return 'Stamp Added';
      case 'reward_redeemed': return 'Redeemed';
      case 'stamp_undone': return 'Undone';
      default: return action;
    }
  }

  function formatPhoneDisplay(phone) {
    if (phone.length === 10) {
      return `${phone.slice(0, 5)} ${phone.slice(5)}`;
    }
    return phone;
  }

  // Simple "time ago" string helper
  function timeAgo(dateString) {
    const now = new Date();
    const date = new Date(dateString);
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return 'just now';
    
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    
    const days = Math.floor(hours / 24);
    if (days === 1) return 'yesterday';
    return `${days}d ago`;
  }

  // Expose load trigger globally
  window.loadActivityTab = () => {
    // Reset filters
    pillBtns.forEach(p => p.classList.remove('active'));
    document.querySelector('.pill-btn[data-filter="all"]').classList.add('active');
    
    currentFilter = 'all';
    currentOffset = 0;
    loadActivities();
  };
})();
