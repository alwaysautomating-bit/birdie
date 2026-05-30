// content.js — injected via chrome.scripting.executeScript
// Last expression is the return value.
(function scrapeListing() {
  'use strict';

  function qs(selector) {
    try {
      const el = document.querySelector(selector);
      return el ? el.textContent.trim() : null;
    } catch (_) { return null; }
  }

  function qsAll(selector) {
    try {
      return Array.from(document.querySelectorAll(selector))
        .map(function (el) { return el.textContent.trim(); })
        .filter(Boolean);
    } catch (_) { return []; }
  }

  // Strip emoji and non-printable characters from scraped text
  function clean(str) {
    if (!str) return str;
    return str
      .replace(/[\u{1F000}-\u{1FFFF}]/gu, '') // emoji blocks
      .replace(/[\u{2600}-\u{27BF}]/gu, '')    // misc symbols
      .replace(/\s+/g, ' ')
      .trim() || null;
  }

  function parsePrice(raw) {
    if (!raw) return null;
    return parseFloat(raw.replace(/[^0-9.]/g, '')) || null;
  }

  var host = window.location.hostname;

  // ── Amazon ────────────────────────────────────────────────────
  if (host.includes('amazon.com')) {
    return {
      title:       clean(qs('#productTitle')),
      description: null,
      bullets:     qsAll('#feature-bullets .a-list-item').map(clean).filter(Boolean),
      price:       parsePrice(qs('.a-price .a-offscreen')),
      platform:    'amazon',
      url:         window.location.href,
      category:    'ring_lights',
    };
  }

  // ── TikTok Shop ───────────────────────────────────────────────
  if (host.includes('tiktok.com')) {
    var bullets = qsAll('[data-e2e="product-detail"]').map(clean).filter(Boolean);
    return {
      title:       clean(qs('[data-e2e="product-title"]')),
      description: bullets.join('\n') || null,
      bullets:     bullets,
      price:       parsePrice(qs('[data-e2e="price"]')),
      platform:    'tiktok_shop',
      url:         window.location.href,
      category:    'ring_lights',
    };
  }

  // Unsupported page
  return null;
})();
