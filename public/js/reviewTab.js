// Review Link & QR Generator tab logic for Merchant Dashboard
(function () {
  const reviewLinkInput = document.getElementById('dash-review-link');
  const btnCopyLink = document.getElementById('btn-copy-review-link');
  const btnOpenPreview = document.getElementById('btn-open-preview');
  const qrCodeImage = document.getElementById('dash-qr-code-img');
  const btnDownloadQr = document.getElementById('btn-download-qr');
  
  const placeIdInput = document.getElementById('dash-place-id');
  const categoryBadge = document.getElementById('dash-category-badge');

  function initReviewTab() {
    const shopId = localStorage.getItem('shop_id');
    if (!shopId) return;

    // Construct full review link
    const reviewUrl = `${window.location.origin}/review.html?shopId=${shopId}`;
    reviewLinkInput.value = reviewUrl;

    // Generate QR code using API
    const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(reviewUrl)}`;
    qrCodeImage.src = qrApiUrl;

    btnDownloadQr.href = qrApiUrl;
    btnOpenPreview.href = reviewUrl;

    btnCopyLink.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(reviewUrl);
        window.showToast('Review link copied to clipboard!', 'success');
      } catch (err) {
        reviewLinkInput.select();
        document.execCommand('copy');
        window.showToast('Review link copied!', 'info');
      }
    });
  }

  window.loadReviewTab = initReviewTab;
})();
