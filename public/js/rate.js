(function () {
  // Extract merchant_id from URL query params
  const urlParams = new URLSearchParams(window.location.search);
  const merchantId = urlParams.get('merchant_id');

  // DOM Elements
  const merchantNameEl = document.getElementById('merchant-name');
  const ratingTextEl = document.getElementById('rating-text');
  const starBtns = document.querySelectorAll('.star-btn');
  const generateBtn = document.getElementById('generate-btn');
  const copyRedirectBtn = document.getElementById('copy-redirect-btn');
  const restartBtn = document.getElementById('restart-btn');
  const reviewOutput = document.getElementById('review-output');

  const step1 = document.getElementById('step-1');
  const stepLoading = document.getElementById('step-loading');
  const step2 = document.getElementById('step-2');
  const stepFeedbackSuccess = document.getElementById('step-feedback-success');

  const disclosureContainer = document.getElementById('disclosure-container');
  const disclosureSectionLabel = document.getElementById('disclosure-section-label');
  const tagsContainer = document.getElementById('tags-container');

  // State
  let currentRating = 0;
  let selectedTags = [];
  let googleReviewLink = '';

  // Initialize Lucide icons
  if (window.lucide) {
    window.lucide.createIcons();
  }

  // Tags configuration
  const positiveTagsConfig = [
    { raw: 'Fast Service', display: '⚡ Fast Service' },
    { raw: 'Friendly Crew', display: '🤝 Friendly Crew' },
    { raw: 'Great Equipment', display: '🏋️ Great Equipment' },
    { raw: 'Clean Space', display: '✨ Clean Space' },
    { raw: 'Premium Quality', display: '💎 Premium Quality' }
  ];

  const constructiveTagsConfig = [
    { raw: 'Slow Service', display: '🐌 Slow Service' },
    { raw: 'Needs Cleaning', display: '🧹 Needs Cleaning' },
    { raw: 'Crowded', display: '👥 Crowded' },
    { raw: 'Overpriced', display: '💸 Overpriced' },
    { raw: 'Needs Maintenance', display: '🔧 Needs Maintenance' }
  ];

  // Rating labels mapping
  const ratingLabels = {
    1: 'Disappointing ⭐️',
    2: 'Average ⭐️⭐️',
    3: 'Good ⭐️⭐️⭐️',
    4: 'Very Good ⭐️⭐️⭐️⭐️',
    5: 'Excellent! ⭐️⭐️⭐️⭐️⭐️'
  };

  // Toast utility
  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'info';
    if (type === 'success') icon = 'check-circle';
    if (type === 'error') icon = 'alert-triangle';
    
    toast.innerHTML = `<i data-lucide="${icon}"></i> <span>${message}</span>`;
    container.appendChild(toast);
    
    if (window.lucide) {
      window.lucide.createIcons();
    }
    
    setTimeout(() => {
      toast.style.animation = 'toastIn 0.3s reverse forwards';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // Verify and fetch merchant configuration on load
  async function initMerchant() {
    if (!merchantId) {
      showToast('Error: No merchant ID provided in URL.', 'error');
      ratingTextEl.textContent = 'Invalid URL Parameters';
      return;
    }

    try {
      const res = await fetch(`/api/public/shop/${merchantId}`);
      if (res.ok) {
        const shop = await res.json();
        merchantNameEl.textContent = shop.name;
        document.title = `Rate ${shop.name} | StampLoyal`;
        googleReviewLink = shop.google_review_link || '';

        // Inject dynamic LocalBusiness and LoyaltyProgram schemas for search engines
        const schema = {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "LocalBusiness",
              "@id": `${window.location.origin}/rate.html?merchant_id=${merchantId}#localbusiness`,
              "name": shop.name,
              "url": googleReviewLink || window.location.href,
              "image": `${window.location.origin}/logo.svg`
            },
            {
              "@type": "LoyaltyProgram",
              "@id": `${window.location.origin}/rate.html?merchant_id=${merchantId}#loyalty`,
              "name": `${shop.name} Stamp Rewards Program`,
              "description": `Earn stamps and redeem rewards at ${shop.name} via StampLoyal.`,
              "programName": `${shop.name} Loyalty Program`
            }
          ]
        };

        let script = document.getElementById('dynamic-ld-json');
        if (!script) {
          script = document.createElement('script');
          script.id = 'dynamic-ld-json';
          script.type = 'application/ld+json';
          document.head.appendChild(script);
        }
        script.text = JSON.stringify(schema);
      } else {
        showToast('Business details could not be loaded.', 'error');
      }
    } catch (err) {
      console.error('Failed to load merchant:', err);
    }
  }

  // Handle Stars Interaction
  starBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      currentRating = parseInt(btn.getAttribute('data-value'), 10);
      updateStarsState(currentRating);
      
      // Update label
      ratingTextEl.textContent = ratingLabels[currentRating];
      ratingTextEl.style.color = 'var(--text-primary)';
      
      // Handle progressive disclosure & dynamic logic
      handleProgressiveDisclosure(currentRating);
    });

    btn.addEventListener('mouseenter', () => {
      const hoverValue = parseInt(btn.getAttribute('data-value'), 10);
      updateStarsHover(hoverValue);
    });
  });

  const ratingRow = document.getElementById('star-rating-row');
  ratingRow.addEventListener('mouseleave', () => {
    updateStarsState(currentRating);
  });

  function updateStarsState(rating) {
    starBtns.forEach(btn => {
      const val = parseInt(btn.getAttribute('data-value'), 10);
      if (val <= rating) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
      btn.classList.remove('hover');
    });
  }

  function updateStarsHover(hoverValue) {
    starBtns.forEach(btn => {
      const val = parseInt(btn.getAttribute('data-value'), 10);
      if (val <= hoverValue) {
        btn.classList.add('hover');
      } else {
        btn.classList.remove('hover');
      }
    });
  }

  // Progressive Disclosure logic
  function handleProgressiveDisclosure(rating) {
    // Clear previously selected tags
    selectedTags = [];
    tagsContainer.innerHTML = '';

    const isPositive = rating >= 4;
    const targetConfig = isPositive ? positiveTagsConfig : constructiveTagsConfig;

    // 1. Populate dynamic tags grid
    targetConfig.forEach(tag => {
      const chip = document.createElement('div');
      chip.className = 'tag-chip';
      chip.setAttribute('data-tag', tag.raw);
      
      const span = document.createElement('span');
      span.textContent = tag.display;
      chip.appendChild(span);

      // Chip click listener
      chip.addEventListener('click', () => {
        if (chip.classList.contains('selected')) {
          chip.classList.remove('selected');
          selectedTags = selectedTags.filter(t => t !== tag.raw);
        } else {
          chip.classList.add('selected');
          selectedTags.push(tag.raw);
        }
      });

      tagsContainer.appendChild(chip);
    });

    // Update section label based on gating
    disclosureSectionLabel.textContent = isPositive 
      ? 'What did you love about your visit?' 
      : 'Help us improve. What can we work on?';

    // 2. Update Generate Button State & Classes
    if (isPositive) {
      generateBtn.textContent = 'Generate AI Review ';
      generateBtn.className = 'btn btn-primary btn-full btn-large';
      
      const icon = document.createElement('i');
      icon.setAttribute('data-lucide', 'sparkles');
      generateBtn.appendChild(icon);
    } else {
      generateBtn.textContent = 'Submit Private Feedback ';
      generateBtn.className = 'btn btn-secondary btn-full btn-large';
      
      const icon = document.createElement('i');
      icon.setAttribute('data-lucide', 'lock');
      generateBtn.appendChild(icon);
    }

    // Refresh icons
    if (window.lucide) {
      window.lucide.createIcons();
    }

    // 3. Reveal container smoothly
    disclosureContainer.classList.add('show');
  }

  // Handle Form Submission Click
  generateBtn.addEventListener('click', async () => {
    if (currentRating === 0) {
      showToast('Please select a star rating first.', 'error');
      return;
    }

    const isPositive = currentRating >= 4;

    if (isPositive) {
      // Flow A: Positive Review (Generates AI draft)
      step1.classList.add('hidden');
      stepLoading.classList.remove('hidden');

      try {
        const res = await fetch('/api/public/generate-review', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            merchant_id: merchantId,
            tags: selectedTags
          })
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.message || 'Failed to generate review.');
        }

        // Store results
        reviewOutput.value = data.review;
        googleReviewLink = data.google_review_link;

        // Transition to Step 2
        stepLoading.classList.add('hidden');
        step2.classList.remove('hidden');
      } catch (err) {
        console.error(err);
        showToast(err.message || 'Error generating review draft. Please try again.', 'error');
        stepLoading.classList.add('hidden');
        step1.classList.remove('hidden');
      }
    } else {
      // Flow B: Constructive Review (Gates response and displays private success card)
      step1.classList.add('hidden');
      stepFeedbackSuccess.classList.remove('hidden');
      showToast('Thank you for helping us improve!', 'success');
    }
  });

  // Handle Copy & Open Google Click (Standard Flow A)
  copyRedirectBtn.addEventListener('click', async () => {
    const reviewText = reviewOutput.value.trim();
    
    if (!reviewText) {
      showToast('No review draft text to copy.', 'error');
      return;
    }

    try {
      await navigator.clipboard.writeText(reviewText);
      showToast('Review Copied to Clipboard!', 'success');

      if (googleReviewLink) {
        setTimeout(() => {
          window.location.href = googleReviewLink;
        }, 800);
      } else {
        showToast('Google review page link was not configured by the merchant.', 'error');
      }
    } catch (err) {
      console.error('Clipboard write failed:', err);
      showToast('Could not copy automatically. Please copy the text manually.', 'error');
    }
  });

  // Handle Regenerate / Edit Click
  restartBtn.addEventListener('click', () => {
    step2.classList.add('hidden');
    step1.classList.remove('hidden');
  });

  // Run on mount
  initMerchant();
})();
