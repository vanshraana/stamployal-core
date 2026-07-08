// Terminal tab logic for StampLoyal B2B merchant portal
(function () {
  const phoneInput = document.getElementById('phone-input');
  const nameInput = document.getElementById('name-input');
  const btnAddStamp = document.getElementById('btn-add-stamp');
  
  const customerPanel = document.getElementById('customer-panel');
  const instructionCard = document.getElementById('instruction-card');
  
  const custDisplayName = document.getElementById('cust-display-name');
  const custDisplayPhone = document.getElementById('cust-display-phone');
  const stampRatio = document.getElementById('stamp-ratio');
  const stampsGrid = document.getElementById('stamps-grid');
  const totalRedemptions = document.getElementById('total-redemptions');
  

  const rewardBanner = document.getElementById('reward-banner');
  const rewardBannerDesc = document.getElementById('reward-banner-description');
  const btnRedeem = document.getElementById('btn-redeem');

  const suggestionsContainer = document.getElementById('phone-suggestions');

  let currentLoadedCustomer = null;
  let searchTimeout = null;
  let allCustomersCache = [];
  let activeSuggestionIndex = -1;
  let suggestionItemsElements = [];

  // Load customer cache on startup
  loadCustomersCache();

  // Listen for phone input change to query customer status
  phoneInput.addEventListener('input', (e) => {
    // Basic formatting (remove non-digits, keep max 10)
    let val = e.target.value.replace(/\D/g, '').slice(0, 10);
    e.target.value = formatPhone(val);

    clearTimeout(searchTimeout);
    
    if (val.length === 10) {
      // Query customer status
      searchTimeout = setTimeout(() => {
        searchCustomer(val);
        hideSuggestions();
      }, 200);
    } else {
      // Revert to instruction state
      resetPanel();

      if (val.length >= 2) {
        fetchSuggestions(val);
      } else {
        hideSuggestions();
      }
    }
  });

  // Handle keyboard navigation for suggestions
  phoneInput.addEventListener('keydown', (e) => {
    if (suggestionsContainer.classList.contains('hidden') || suggestionItemsElements.length === 0) {
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeSuggestionIndex = (activeSuggestionIndex + 1) % suggestionItemsElements.length;
      updateActiveSuggestion();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeSuggestionIndex = (activeSuggestionIndex - 1 + suggestionItemsElements.length) % suggestionItemsElements.length;
      updateActiveSuggestion();
    } else if (e.key === 'Enter') {
      if (activeSuggestionIndex >= 0 && activeSuggestionIndex < suggestionItemsElements.length) {
        e.preventDefault();
        selectSuggestion(suggestionItemsElements[activeSuggestionIndex].customer);
      }
    } else if (e.key === 'Escape') {
      hideSuggestions();
    }
  });

  // Hide suggestions on blur (delay slightly so click is registered)
  phoneInput.addEventListener('blur', () => {
    setTimeout(hideSuggestions, 200);
  });

  function formatPhone(val) {
    if (val.length > 5) {
      return `${val.slice(0, 5)} ${val.slice(5)}`;
    }
    return val;
  }

  // Search for customer
  async function searchCustomer(phoneNumber) {
    try {
      const res = await fetch(`/api/stamps/search?phone_number=${phoneNumber}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        }
      });

      if (res.status === 404) {
        // Customer not found, show new customer state
        showNewCustomerState(phoneNumber);
        return;
      }

      if (!res.ok) {
        const err = await res.json();
        window.showToast(err.message || 'Error searching customer', 'error');
        return;
      }

      const customer = await res.json();
      renderCustomerCard(customer);
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading customer profile', 'error');
    }
  }

  function showNewCustomerState(phone) {
    currentLoadedCustomer = null;
    custDisplayName.textContent = 'New Customer';
    custDisplayPhone.textContent = formatPhone(phone);
    totalRedemptions.textContent = '0';
    nameInput.disabled = false;
    nameInput.value = '';
    
    // Render empty stamps grid up to shop threshold
    const threshold = window.shopThreshold || 5;
    stampRatio.textContent = `0/${threshold}`;
    
    stampsGrid.innerHTML = '';
    for (let i = 0; i < threshold; i++) {
      const dot = document.createElement('div');
      dot.className = 'stamp-dot';
      stampsGrid.appendChild(dot);
    }

    rewardBanner.classList.add('hidden');
    
    instructionCard.classList.add('hidden');
    customerPanel.classList.remove('hidden');
  }

  // Render card for existing customer
  function renderCustomerCard(customer) {
    currentLoadedCustomer = customer;
    custDisplayName.textContent = customer.name || 'Valued Customer';
    custDisplayPhone.textContent = formatPhone(customer.phone);
    totalRedemptions.textContent = customer.total_redemptions || '0';
    
    if (customer.name) {
      nameInput.value = customer.name;
      nameInput.disabled = true;
    } else {
      nameInput.value = '';
      nameInput.disabled = false;
    }

    const threshold = window.shopThreshold || 5;
    const stampCount = customer.stamp_count;
    stampRatio.textContent = `${stampCount}/${threshold}`;

    // Render stamps grid
    stampsGrid.innerHTML = '';
    for (let i = 0; i < threshold; i++) {
      const dot = document.createElement('div');
      dot.className = `stamp-dot ${i < stampCount ? 'filled' : ''}`;
      stampsGrid.appendChild(dot);
    }

    // Toggle reward ready banner
    if (stampCount >= threshold) {
      const rewardCustName = document.getElementById('reward-customer-name');
      if (rewardCustName) {
        rewardCustName.textContent = customer.name || 'Valued Customer';
      }
      rewardBannerDesc.textContent = window.shopRewardDescription || 'Free item on us!';
      rewardBanner.classList.remove('hidden');
    } else {
      rewardBanner.classList.add('hidden');
    }



    instructionCard.classList.add('hidden');
    customerPanel.classList.remove('hidden');
  }

  function resetPanel() {
    currentLoadedCustomer = null;
    customerPanel.classList.add('hidden');
    instructionCard.classList.remove('hidden');
    nameInput.value = '';
    nameInput.disabled = false;
  }

  // Action: Add Stamp
  btnAddStamp.addEventListener('click', async () => {
    const rawPhone = phoneInput.value.replace(/\s+/g, '');
    const name = nameInput.value;

    if (!rawPhone || rawPhone.length !== 10) {
      window.showToast('Please enter a valid 10-digit phone number.', 'error');
      return;
    }

    try {
      btnAddStamp.disabled = true;
      const res = await fetch('/api/stamps/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        },
        body: JSON.stringify({
          phone_number: rawPhone,
          customer_name: name
        })
      });

      const data = await res.json();
      btnAddStamp.disabled = false;

      if (!res.ok) {
        window.showToast(data.message || 'Failed to add stamp', 'error');
        return;
      }

      window.showToast(`Stamp added successfully! ${data.whatsappSent ? 'WhatsApp notification sent.' : ''}`, 'success');
      renderCustomerCard(data.customer);
      loadCustomersCache(); // Refresh local cache
      
      // Reload stats and charts if tab triggers are active
      if (window.loadShopSettingsAndStats) {
        window.loadShopSettingsAndStats();
      }
    } catch (err) {
      btnAddStamp.disabled = false;
      window.showToast('Network error, failed to add stamp', 'error');
    }
  });

  // Action: Redeem Reward
  btnRedeem.addEventListener('click', async () => {
    if (!currentLoadedCustomer) return;

    try {
      btnRedeem.disabled = true;
      const res = await fetch('/api/stamps/redeem', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        },
        body: JSON.stringify({
          customer_id: currentLoadedCustomer.id
        })
      });

      const data = await res.json();
      btnRedeem.disabled = false;

      if (!res.ok) {
        window.showToast(data.message || 'Failed to redeem reward', 'error');
        return;
      }

      window.showToast(`Reward successfully redeemed! ${data.whatsappSent ? 'WhatsApp confirmation sent.' : ''}`, 'success');
      renderCustomerCard(data.customer);
      loadCustomersCache(); // Refresh local cache

      if (window.loadShopSettingsAndStats) {
        window.loadShopSettingsAndStats();
      }
    } catch (err) {
      btnRedeem.disabled = false;
      window.showToast('Network error, failed to redeem', 'error');
    }
  });

  // Expose reset trigger globally
  window.resetTerminal = () => {
    phoneInput.value = '';
    resetPanel();
    hideSuggestions();
    loadCustomersCache(); // Refresh cache when terminal resets/opens
  };

  // Load customer list cache
  async function loadCustomersCache() {
    try {
      const res = await fetch('/api/customers', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('shop_token')}`
        }
      });
      if (res.ok) {
        allCustomersCache = await res.json();
      }
    } catch (err) {
      console.error('Error loading customers cache:', err);
    }
  }

  // Fetch suggestions from client cache (extremely fast!)
  function fetchSuggestions(queryVal) {
    const cleanQ = queryVal.trim().toLowerCase().replace(/\s+/g, '');
    if (!cleanQ) {
      hideSuggestions();
      return;
    }

    let matches = [];
    if (/\d/.test(cleanQ)) {
      // If contains digits, match phone or name
      matches = allCustomersCache.filter(c => 
        c.phone.includes(cleanQ) || (c.name && c.name.toLowerCase().includes(cleanQ))
      );
    } else {
      // Match name only
      matches = allCustomersCache.filter(c => 
        c.name && c.name.toLowerCase().includes(cleanQ)
      );
    }

    displaySuggestions(matches.slice(0, 5));
  }

  // Display suggestion list
  function displaySuggestions(customers) {
    if (!customers || customers.length === 0) {
      hideSuggestions();
      return;
    }

    suggestionsContainer.innerHTML = '';
    suggestionItemsElements = [];
    activeSuggestionIndex = -1;

    customers.forEach((customer, index) => {
      const div = document.createElement('div');
      div.className = 'suggestion-item';
      
      const phoneSpan = document.createElement('span');
      phoneSpan.className = 'suggestion-phone';
      phoneSpan.textContent = formatPhone(customer.phone);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'suggestion-name';
      nameSpan.textContent = customer.name || 'New Customer';

      div.appendChild(phoneSpan);
      div.appendChild(nameSpan);

      // Prevent phoneInput from losing focus before registering click
      div.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });

      div.addEventListener('click', () => {
        selectSuggestion(customer);
      });

      suggestionsContainer.appendChild(div);
      suggestionItemsElements.push({ element: div, customer });
    });

    suggestionsContainer.classList.remove('hidden');
  }

  function selectSuggestion(customer) {
    phoneInput.value = formatPhone(customer.phone);
    nameInput.value = customer.name || '';
    if (customer.name) {
      nameInput.disabled = true;
    } else {
      nameInput.disabled = false;
    }
    hideSuggestions();
    searchCustomer(customer.phone);
  }

  function updateActiveSuggestion() {
    suggestionItemsElements.forEach(({ element }, index) => {
      if (index === activeSuggestionIndex) {
        element.classList.add('active');
        element.scrollIntoView({ block: 'nearest' });
      } else {
        element.classList.remove('active');
      }
    });
  }

  function hideSuggestions() {
    if (suggestionsContainer) {
      suggestionsContainer.classList.add('hidden');
      suggestionsContainer.innerHTML = '';
    }
    suggestionItemsElements = [];
    activeSuggestionIndex = -1;
  }
})();
