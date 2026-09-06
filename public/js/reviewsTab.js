// Reviews & Feedbacks tab logic for Merchant Dashboard
(function () {
  const tableBody = document.getElementById('reviews-table-body');
  const countLabel = document.getElementById('reviews-count-label');
  const ratingFilterBtns = document.querySelectorAll('.rating-filter-pill');

  let currentRatingFilter = '';

  ratingFilterBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      ratingFilterBtns.forEach(p => p.classList.remove('active'));
      e.target.classList.add('active');
      
      currentRatingFilter = e.target.dataset.rating || '';
      loadMerchantReviews();
    });
  });

  async function loadMerchantReviews() {
    tableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-secondary); padding: 3rem;">Loading customer reviews...</td></tr>';

    try {
      const filterQuery = currentRatingFilter ? `?rating=${currentRatingFilter}` : '';
      const res = await fetch(`/api/reviews/merchant${filterQuery}`, {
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
        window.showToast('Failed to load reviews.', 'error');
        return;
      }

      const reviews = await res.json();
      renderReviewsTable(reviews);
    } catch (err) {
      console.error(err);
      window.showToast('Network error loading reviews', 'error');
    }
  }

  function renderReviewsTable(reviews) {
    countLabel.textContent = `${reviews.length} total`;
    tableBody.innerHTML = '';

    if (reviews.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: var(--text-secondary); padding: 3rem;">
            No customer reviews logged in this view.
          </td>
        </tr>
      `;
      return;
    }

    reviews.forEach(r => {
      const tr = document.createElement('tr');

      // Rating column
      const ratingTd = document.createElement('td');
      const starsSpan = document.createElement('span');
      starsSpan.style.color = 'var(--accent-gold)';
      starsSpan.style.fontWeight = '700';
      starsSpan.textContent = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
      ratingTd.appendChild(starsSpan);

      // Selected Chips
      const chipsTd = document.createElement('td');
      if (Array.isArray(r.selected_tags) && r.selected_tags.length > 0) {
        chipsTd.textContent = r.selected_tags.join(', ');
      } else {
        chipsTd.textContent = '—';
      }

      // Review / Feedback Content
      const contentTd = document.createElement('td');
      contentTd.style.maxWidth = '300px';
      if (r.generated_review) {
        contentTd.innerHTML = `<span style="font-style: italic; color: var(--text-primary);">"${r.generated_review}"</span>`;
      } else if (r.feedback_text) {
        contentTd.innerHTML = `<span style="color: var(--accent-orange);">Feedback: "${r.feedback_text}"</span>`;
      } else {
        contentTd.textContent = '—';
      }

      // Google Redirected Badge
      const statusTd = document.createElement('td');
      if (r.is_google_redirected) {
        statusTd.innerHTML = '<span class="badge badge-green">Posted / Redirected to Google</span>';
      } else if (r.rating <= 3) {
        statusTd.innerHTML = '<span class="badge badge-orange">Private Feedback</span>';
      } else {
        statusTd.innerHTML = '<span class="badge badge-blue">Generated</span>';
      }

      // Date
      const dateTd = document.createElement('td');
      dateTd.textContent = formatDate(r.created_at);

      tr.appendChild(ratingTd);
      tr.appendChild(chipsTd);
      tr.appendChild(contentTd);
      tr.appendChild(statusTd);
      tr.appendChild(dateTd);

      tableBody.appendChild(tr);
    });
  }

  function formatDate(isoString) {
    if (!isoString) return '—';
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  window.loadReviewsTab = loadMerchantReviews;
})();
