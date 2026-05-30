/* global chrome */
'use strict';

const SERVER = 'http://localhost:3001';
const STATES = ['idle', 'loading', 'results', 'error'];

// ── State helpers ──────────────────────────────────────────────

function showState(name) {
  STATES.forEach(function (id) {
    document.getElementById(id).hidden = id !== name;
  });
}

function showError(msg) {
  document.getElementById('errorMsg').textContent = msg;
  showState('error');
}

// ── Button wiring ──────────────────────────────────────────────

document.getElementById('analyzeBtn').addEventListener('click', analyze);
document.getElementById('reanalyzeBtn').addEventListener('click', analyze);
document.getElementById('retryBtn').addEventListener('click', analyze);

// ── Core flow ──────────────────────────────────────────────────

async function analyze() {
  showState('loading');

  // 1. Active tab
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (_) {
    showError('Could not access the active tab.');
    return;
  }

  if (!tab?.id) {
    showError('Could not find the active tab.');
    return;
  }

  // 2. Inject content script and scrape
  let listing;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files:  ['content.js'],
    });
    listing = results[0]?.result ?? null;
  } catch (_) {
    showError('Cannot access this page.\n\nNavigate to an Amazon or TikTok Shop product listing and try again.');
    return;
  }

  if (!listing) {
    showError('Unsupported page.\n\nOpen an Amazon or TikTok Shop product listing, then click Analyze.');
    return;
  }

  if (!listing.title) {
    showError('Could not find the product title on this page.\n\nThe page may still be loading — try again in a moment.');
    return;
  }

  // 3. POST to Birdie server
  let data;
  try {
    const res = await fetch(SERVER + '/api/extract', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(Object.assign({}, listing, { source: 'scraper' })),
    });

    if (!res.ok) {
      const err = await res.json().catch(function () { return {}; });
      showError(err.message || ('Server error — status ' + res.status));
      return;
    }

    data = await res.json();
  } catch (_) {
    showError('Server offline — is Birdie running?\n\ncd server && npm run dev');
    return;
  }

  renderResults(data);
}

// ── Render ─────────────────────────────────────────────────────

function renderResults(d) {

  // Confidence banner
  const conf = d.extraction_confidence || 'low';
  const confLabel = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence — review manually' };
  const banner = document.getElementById('confBanner');
  banner.className = 'conf-bar ' + conf;
  banner.innerHTML = '<div class="conf-dot"></div>' + (confLabel[conf] || conf);

  // Core attributes
  attr('r-type',  d.product_type ? d.product_type.replace(/_/g, ' ') : null);
  attr('r-size',  d.size_inches  != null ? d.size_inches + '"' : null);
  attr('r-brand', d.brand_name   ? d.brand_name + ' (' + d.brand_status + ')' : null);
  attr('r-mount', d.mount_type   ? d.mount_type.replace(/_/g, ' ') : null);
  attr('r-power', d.power_source);
  attr('r-color', d.color_temp_modes ? d.color_temp_modes + ' modes' : null);

  // Bundle contents
  const bundle = Array.isArray(d.bundle_contents) ? d.bundle_contents : [];
  const bundleEl = document.getElementById('r-bundle');
  if (bundle.length) {
    bundleEl.innerHTML = bundle.map(function (item) {
      return '<li>' + esc(item) + '</li>';
    }).join('');
    document.getElementById('bundleSection').hidden = false;
  } else {
    document.getElementById('bundleSection').hidden = true;
  }

  // Ambiguous fields
  const ambig = Array.isArray(d.ambiguous_fields) ? d.ambiguous_fields : [];
  if (ambig.length) {
    document.getElementById('r-ambig').innerHTML = ambig.map(function (f) {
      return '<span class="ambig-pill">' + esc(f) + '</span>';
    }).join('');
    document.getElementById('ambigSection').hidden = false;
  } else {
    document.getElementById('ambigSection').hidden = true;
  }

  // BAE trust score
  const baeEl = document.getElementById('r-bae');
  const bae   = d.bae;
  if (bae && bae.trust_score != null) {
    const score = Math.round(bae.trust_score);
    const color = score >= 70 ? 'green' : score >= 40 ? 'yellow' : 'red';
    const verdictMap = {
      strong_comparable: { label: 'Strong comparable', cls: 'strong' },
      borderline_spec:   { label: 'Borderline spec',   cls: 'border' },
      spec_scent_alert:  { label: 'Spec scent alert',  cls: 'alert'  },
    };
    const v = verdictMap[bae.verdict] || { label: bae.verdict || '—', cls: 'border' };

    let html =
      '<div class="score-row">' +
        '<span class="score-num ' + color + '">' + score + '</span>' +
        '<span class="verdict-badge ' + v.cls + '">' + esc(v.label) + '</span>' +
      '</div>' +
      '<div class="score-track">' +
        '<div class="score-fill ' + color + '" style="width:' + score + '%"></div>' +
      '</div>';

    if (bae.verdict_rationale) {
      html += '<p class="verdict-rationale">' + esc(bae.verdict_rationale) + '</p>';
    }

    const weights = bae.signal_weights;
    if (weights && typeof weights === 'object') {
      const entries = Object.entries(weights);
      if (entries.length) {
        html += '<div class="signals">' +
          entries.map(function (entry) {
            const name = entry[0].replace(/_/g, ' ');
            const val  = Number(entry[1]).toFixed(2);
            return '<div class="signal-row">' +
              '<span class="signal-name">' + esc(name) + '</span>' +
              '<span class="signal-val">'  + val        + '</span>' +
            '</div>';
          }).join('') +
        '</div>';
      }
    }

    baeEl.innerHTML = html;
  } else {
    baeEl.innerHTML = '<span class="bae-pending">BAE scoring coming soon</span>';
  }

  // Extraction notes
  if (d.extraction_notes) {
    document.getElementById('r-notes').textContent = d.extraction_notes;
    document.getElementById('notesSection').hidden = false;
  } else {
    document.getElementById('notesSection').hidden = true;
  }

  showState('results');
}

// ── Helpers ────────────────────────────────────────────────────

function attr(id, value) {
  const el = document.getElementById(id);
  if (value != null && value !== '') {
    el.textContent = value;
    el.classList.remove('attr-null');
  } else {
    el.textContent = 'unknown';
    el.classList.add('attr-null');
  }
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
