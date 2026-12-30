/* VELLORA visitor counting.
   Owner's choice (2026-12-07): on automatically, no consent box; limited visitor, page and reading metrics.
   Two destinations: Google Analytics receives page views; VELLORA Analytics receives page views and reader events:
   1. Google Analytics 4 (gaId in config.js). Google Signals and ad personalisation are off.
   2. VELLORA Analytics ingestion API (analyticsIngest in config.js): page_view per page load, plus book_open, reading_session and reading_complete from the reader
      with a random visitor key, a session key, the page path and title, the referring site's
      host name, device type and browser. Nothing else.
   Never sent: form inputs, passwords, names, emails, search text, manuscript text, or review content.
   Off when this browser turned it off (footer link) or sends Global Privacy Control / Do Not Track.
   Never runs on the admin page or the analytics dashboard. */
(function () {
  'use strict';
  if (/\/(admin\.html|analytics\/)/.test(location.pathname)) return;
  var cfg = window.VELLORA_CONFIG || {};
  var ID = String(cfg.gaId || '').trim(), hasGA = /^G-[A-Z0-9]{4,}$/i.test(ID);
  var ING = cfg.analyticsIngest || {}, hasIngest = /^https:\/\//.test(String(ING.url || '')) && !!ING.key;
  if (!hasGA && !hasIngest) return;

  var KEY = 'vellora.analytics.consent', VISITOR = 'vellora.visitor.v1', SESSION = 'vellora.session.v1';
  var SESSION_IDLE_MS = 30 * 60 * 1000, loaded = false, sent = false;
  var optedOutByBrowser = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';
  function getChoice() { try { return localStorage.getItem(KEY); } catch (_) { return null; } }
  function setChoice(v) { try { localStorage.setItem(KEY, v); } catch (_) {} }
  function enabled() { var c = getChoice(); return c === 'granted' || (c !== 'denied' && !optedOutByBrowser); }

  /* ---------- Google Analytics (unchanged behaviour) ---------- */
  function loadGA() {
    if (!hasGA || loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
    document.head.appendChild(s);
  }

  /* ---------- VELLORA Analytics page view ---------- */
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function visitorKey() {
    try { var v = localStorage.getItem(VISITOR); if (!v) { v = uuid(); localStorage.setItem(VISITOR, v); } return v; } catch (_) { return uuid(); }
  }
  /* A session ends after 30 minutes without a page view. */
  function sessionKey() {
    var now = Date.now(), s = null;
    try { s = JSON.parse(localStorage.getItem(SESSION) || 'null'); } catch (_) {}
    if (!s || !s.key || now - (s.last || 0) > SESSION_IDLE_MS) s = { key: uuid() };
    s.last = now;
    try { localStorage.setItem(SESSION, JSON.stringify(s)); } catch (_) {}
    return s.key;
  }
  function deviceType() {
    var ua = navigator.userAgent || '';
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
    if (/Mobi|iPhone|iPod|Android|IEMobile|Opera Mini/i.test(ua)) return 'mobile';
    return 'desktop';
  }
  function browserName() {
    var ua = navigator.userAgent || '';
    if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet';
    if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge';
    if (/OPR\/|Opera/.test(ua)) return 'Opera';
    if (/Firefox\/|FxiOS\//.test(ua)) return 'Firefox';
    if (/Chrome\/|CriOS\//.test(ua)) return 'Chrome';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'Other';
  }
  function referrerHost() {
    try { var h = document.referrer ? new URL(document.referrer).hostname : ''; return h && h !== location.hostname ? h.slice(0, 200) : null; } catch (_) { return null; }
  }
  function sendPageView() {
    if (!hasIngest || sent || !enabled()) return; sent = true;
    var body = {
      event_type: 'page_view',
      visitor_key: visitorKey(),
      session_key: sessionKey(),
      page_path: location.pathname.slice(0, 300),      // no query string, so nothing a visitor typed
      page_title: String(document.title || '').slice(0, 200),
      referrer_host: referrerHost(),
      device_type: deviceType(),
      browser: browserName()
    };
    body.occurred_at = new Date().toISOString();
    if (window.VelloraAnalyticsQueue) {
      window.VelloraAnalyticsQueue.enqueue(body, ING.url, ING.key).catch(function (e) { console.warn('VELLORA analytics queue:', e); });
      return;
    }
    try {
      fetch(ING.url, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ING.key }, body: JSON.stringify(body), keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' })
        .catch(function () {});
    } catch (_) {}
  }
  /* Wait for the page to finish loading so the reader's title is the book title, not "Loading". */
  function schedulePageView() {
    var go = function () { setTimeout(sendPageView, 1200); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  }
  function forget() { try { localStorage.removeItem(VISITOR); localStorage.removeItem(SESSION); } catch (_) {} }

  /* Footer link so anyone can switch counting off (or back on) for their own browser. */
  function footerLink() {
    var f = document.querySelector('body > footer') || document.querySelector('footer'); if (!f || f.querySelector('.va-settings-link')) return;
    var p = document.createElement('p'); p.style.cssText = 'margin:8px 0 0;font-size:12px';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'va-settings-link';
    b.style.cssText = 'background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit;opacity:.8';
    b.textContent = enabled() ? 'Turn off visitor counting' : 'Turn on visitor counting';
    b.addEventListener('click', function () {
      if (enabled()) {
        setChoice('denied'); forget();
        var clearQueue = window.VelloraAnalyticsQueue ? window.VelloraAnalyticsQueue.clear() : Promise.resolve();
        try { document.cookie.split(';').forEach(function (c) { var n = c.split('=')[0].trim(); if (/^_ga/.test(n)) document.cookie = n + '=; Max-Age=0; path=/; domain=' + location.hostname; }); } catch (_) {}
        Promise.resolve(clearQueue).finally(function () { location.reload(); });
      } else { setChoice('granted'); loadGA(); sendPageView(); b.textContent = 'Turn off visitor counting'; }
    });
    p.appendChild(b); f.appendChild(p);
  }

  function start() { if (enabled()) { loadGA(); schedulePageView(); } footerLink(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
