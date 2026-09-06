// Customer Public Review Widget JavaScript
(function () {
  const urlParams = new URLSearchParams(window.location.search);
  const shopId = urlParams.get('shopId');

  // DOM Elements
  const shopNameEl = document.getElementById('review-shop-name');
  const shopCategoryEl = document.getElementById('review-shop-category');
  const starBtns = document.querySelectorAll('.star-btn');
  const ratingPromptEl = document.getElementById('rating-prompt-text');
  
  const chipsSection = document.getElementById('chips-section');
  const chipsContainer = document.getElementById('chips-container');
  const btnGenerate = document.getElementById('btn-generate-review');
  
  const resultSection = document.getElementById('review-result-section');
  const hinglishReviewBox = document.getElementById('hinglish-review-text');
  const btnRegenerate = document.getElementById('btn-regenerate');
  const btnPostGoogle = document.getElementById('btn-post-google');
  
  // Feedback form for low rating (1-3 stars)
  const feedbackSection = document.getElementById('feedback-section');
  const feedbackInput = document.getElementById('private-feedback-text');
  const btnSubmitFeedback = document.getElementById('btn-submit-feedback');
  
  const loadingState = document.getElementById('review-loading-state');
  const mainCard = document.getElementById('review-main-card');
  const errorCard = document.getElementById('review-error-card');
  const errorMessageEl = document.getElementById('error-message');

  let currentRating = 0; // DEFAULT IS 0 (NO STARS PRE-SELECTED)
  let selectedChips = [];
  let currentShopData = null;
  let currentGeneratedText = '';

  // 1. Fetch public shop profile
  async function initReviewPage() {
    if (!shopId) {
      showError('Invalid review link. No business specified.');
      return;
    }

    try {
      const res = await fetch(`/api/reviews/public/shop/${shopId}`);
      const data = await res.json();

      if (!res.ok) {
        showError(data.message || 'Business review page not found.');
        return;
      }

      currentShopData = data;
      renderShopHeader(data);
      renderChips(data.suggestionChips || []);

      loadingState.classList.add('hidden');
      mainCard.classList.remove('hidden');
    } catch (err) {
      console.error(err);
      showError('Network error loading review page.');
    }
  }

  function showError(msg) {
    loadingState.classList.add('hidden');
    mainCard.classList.add('hidden');
    errorMessageEl.textContent = msg;
    errorCard.classList.remove('hidden');
  }

  function renderShopHeader(data) {
    shopNameEl.textContent = data.shopName;
    shopCategoryEl.textContent = data.categoryLabel;
  }

  // 2. Render Suggestion Chips
  function renderChips(chips) {
    chipsContainer.innerHTML = '';
    selectedChips = [];

    // Pre-select first 2 chips for user convenience once star rating is chosen
    const initialSelected = chips.slice(0, 2);
    selectedChips = [...initialSelected];

    chips.forEach((chipText) => {
      const chipEl = document.createElement('div');
      chipEl.className = `chip ${selectedChips.includes(chipText) ? 'selected' : ''}`;
      chipEl.textContent = chipText;

      chipEl.addEventListener('click', () => {
        if (selectedChips.includes(chipText)) {
          selectedChips = selectedChips.filter(c => c !== chipText);
          chipEl.classList.remove('selected');
        } else {
          selectedChips.push(chipText);
          chipEl.classList.add('selected');
        }
      });

      chipsContainer.appendChild(chipEl);
    });
  }

  // 3. Interactive Star Rating Selection (Default 0 stars)
  starBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      currentRating = Number(e.currentTarget.dataset.rating);
      updateStarUI(currentRating);
    });
  });

  function updateStarUI(rating) {
    // Fill stars up to rating
    starBtns.forEach(btn => {
      const r = Number(btn.dataset.rating);
      if (r <= rating) {
        btn.classList.add('active');
        btn.textContent = '★';
      } else {
        btn.classList.remove('active');
        btn.textContent = '☆';
      }
    });

    if (rating === 0) {
      ratingPromptEl.textContent = 'Tap stars above to rate your experience';
      chipsSection.classList.add('hidden');
      btnGenerate.classList.add('hidden');
      feedbackSection.classList.add('hidden');
      resultSection.classList.add('hidden');
      return;
    }

    // Rating specific feedback
    if (rating === 5) ratingPromptEl.textContent = 'Awesome! 5-Star Experience';
    else if (rating === 4) ratingPromptEl.textContent = 'Good! 4-Star Experience';
    else if (rating === 3) ratingPromptEl.textContent = 'Average experience (3 Stars)';
    else if (rating === 2) ratingPromptEl.textContent = 'Below expectations (2 Stars)';
    else ratingPromptEl.textContent = 'Poor experience (1 Star)';

    // Flow for low ratings (1-3 stars) vs high (4-5 stars)
    if (rating <= 3) {
      chipsSection.classList.add('hidden');
      resultSection.classList.add('hidden');
      btnGenerate.classList.add('hidden');
      feedbackSection.classList.remove('hidden');
      feedbackSection.scrollIntoView({ behavior: 'smooth' });
    } else {
      feedbackSection.classList.add('hidden');
      chipsSection.classList.remove('hidden');
      btnGenerate.classList.remove('hidden');
      chipsSection.scrollIntoView({ behavior: 'smooth' });
    }
  }

  // 4. Generate AI Hinglish Review
  async function generateReview() {
    if (currentRating < 4) return;

    try {
      btnGenerate.disabled = true;
      btnGenerate.innerHTML = '<i data-lucide="loader" class="animate-spin"></i> Generating Hinglish Review...';
      if (window.lucide) lucide.createIcons();

      const res = await fetch('/api/reviews/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId,
          rating: currentRating,
          selected_tags: selectedChips
        })
      });

      const data = await res.json();
      btnGenerate.disabled = false;
      btnGenerate.innerHTML = '<i data-lucide="sparkles"></i> Generate AI Review (Hinglish)';
      if (window.lucide) lucide.createIcons();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to generate review', 'error');
        return;
      }

      currentGeneratedText = data.generated_review;
      hinglishReviewBox.textContent = currentGeneratedText;

      resultSection.classList.remove('hidden');
      resultSection.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      btnGenerate.disabled = false;
      btnGenerate.innerHTML = '<i data-lucide="sparkles"></i> Generate AI Review (Hinglish)';
      if (window.lucide) lucide.createIcons();
      window.showToast('Network error generating review', 'error');
    }
  }

  btnGenerate.addEventListener('click', generateReview);
  btnRegenerate.addEventListener('click', generateReview);

  // 5. 1-Click Copy & Post on Google Reviews
  btnPostGoogle.addEventListener('click', async () => {
    if (!currentGeneratedText) return;

    try {
      // Copy to Clipboard
      await navigator.clipboard.writeText(currentGeneratedText);
      window.showToast('Hinglish review copied to clipboard! Redirecting to Google...', 'success');

      // Submit log to backend
      fetch('/api/reviews/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId,
          rating: currentRating,
          selected_tags: selectedChips,
          generated_review: currentGeneratedText,
          is_google_redirected: true
        })
      });

      // Redirect to Google Place ID review URL
      if (currentShopData && currentShopData.googleReviewUrl) {
        setTimeout(() => {
          window.location.href = currentShopData.googleReviewUrl;
        }, 1200);
      } else {
        setTimeout(() => {
          alert('Hinglish review copied! (Google Place ID not configured for this business yet)');
        }, 1200);
      }
    } catch (err) {
      window.showToast('Review copied! Proceeding to Google Reviews...', 'info');
      if (currentShopData && currentShopData.googleReviewUrl) {
        window.location.href = currentShopData.googleReviewUrl;
      }
    }
  });

  // 6. Submit Private Feedback (1-3 stars)
  btnSubmitFeedback.addEventListener('click', async () => {
    const feedbackText = feedbackInput.value;

    try {
      btnSubmitFeedback.disabled = true;
      const res = await fetch('/api/reviews/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId,
          rating: currentRating,
          selected_tags: selectedChips,
          feedback_text: feedbackText,
          is_google_redirected: false
        })
      });

      btnSubmitFeedback.disabled = false;
      const data = await res.json();

      if (!res.ok) {
        window.showToast(data.message || 'Failed to submit feedback', 'error');
        return;
      }

      window.showToast('Thank you! Your feedback has been sent directly to the owner.', 'success');
      feedbackInput.value = '';
    } catch (err) {
      btnSubmitFeedback.disabled = false;
      window.showToast('Network error submitting feedback', 'error');
    }
  });

  // Run initial setup
  document.addEventListener('DOMContentLoaded', () => {
    initReviewPage();
  });
})();
