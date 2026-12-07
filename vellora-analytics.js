/* VELLORA analytics (Google Analytics 4), privacy-first.
   - Off until a Measurement ID is set in config.js: window.VELLORA_CONFIG.gaId = "G-XXXXXXXXXX".
   - Nothing loads from Google and no cookie is set until the visitor taps "Allow".
   - Browsers that send Global Privacy Control or Do Not Track are treated as "No" and never asked.
   - Never sent: search text, review or report text, tracking codes, or anything typed by a reader or author.
   - Not loaded on the admin page. */
(function () {
  'use strict';
  var cfg = window.VELLORA_CONFIG || {}, ID = String(cfg.gaId || '').trim();
  if (!/^G-[A-Z0-9]{4,}$/i.test(ID)) { window.VELLORA_TRACK = function () {}; return; }
  var KEY = 'vellora.analytics.consent', loaded = false, queue = [];
  function getChoice() { try { return localStorage.getItem(KEY); } catch (_) { return null; } }
  function setChoice(v) { try { localStorage.setItem(KEY, v); } catch (_) {} }
  var optedOutByBrowser = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';

  function load() {
    if (loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
    document.head.appendChild(s);
    queue.splice(0).forEach(function (e) { window.gtag('event', e[0], e[1]); });
  }
  /* Public helper for VELLORA pages: VELLORA_TRACK('book_open', {...}). Silently dropped without consent. */
  window.VELLORA_TRACK = function (name, params) {
    if (getChoice() !== 'granted') return;
    if (loaded && window.gtag) window.gtag('event', name, params || {}); else queue.push([name, params || {}]);
  };

  function css() {
    if (document.getElementById('vaConsentCss')) return;
    var st = document.createElement('style'); st.id = 'vaConsentCss';
    st.textContent = '.va-consent{position:fixed;left:16px;bottom:16px;z-index:2147483000;max-width:380px;background:#1b1611;color:#f3ead8;border:1px solid rgba(217,182,115,.35);border-radius:18px;padding:16px 18px;box-shadow:0 18px 50px rgba(0,0,0,.35);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '.va-consent b{display:block;font-family:Georgia,serif;font-weight:600;font-size:16px;color:#e7c98c;margin-bottom:4px;letter-spacing:.02em}' +
      '.va-consent p{margin:0 0 12px;color:rgba(243,234,216,.82)}' +
      '.va-consent div{display:flex;gap:8px;flex-wrap:wrap}' +
      '.va-consent button{flex:1;min-width:110px;min-height:42px;border-radius:999px;font:600 13px/1 system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;border:1px solid rgba(217,182,115,.55);background:transparent;color:#f3ead8}' +
      '.va-consent button[data-va="granted"]{background:linear-gradient(180deg,#e7c98c,#b98d48);color:#1b1611;border-color:transparent}' +
      '.va-consent button:focus-visible{outline:2px solid #e7c98c;outline-offset:2px}' +
      '@media (max-width:520px){.va-consent{left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));max-width:none}}' +
      '.va-settings-link{background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit;opacity:.8}';
    document.head.appendChild(st);
  }
  function ask() {
    if (document.querySelector('.va-consent')) return;
    css();
    var box = document.createElement('div');
    box.className = 'va-consent'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite'); box.setAttribute('aria-label', 'Analytics choice');
    box.innerHTML = '<b>Help VELLORA grow</b><p>May we count visits with Google Analytics? It shows which stories are read so we can improve the library. No ads, and nothing you write is ever sent.</p><div><button type="button" data-va="denied">No thanks</button><button type="button" data-va="granted">Allow</button></div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-va]'); if (!b) return;
      setChoice(b.dataset.va); box.remove();
      if (b.dataset.va === 'granted') { load(); var cur = window.VELLORA_SEO_BOOK; if (cur && cur.id) window.VELLORA_TRACK('book_open', { book_id: cur.id, book_title: String(cur.title || '').slice(0, 100), book_genre: String(cur.genre || '').slice(0, 60) }); }
    });
    document.body.appendChild(box);
  }
  /* A small "Analytics settings" link in the page footer lets visitors change their mind. */
  function footerLink() {
    var f = document.querySelector('footer'); if (!f || f.querySelector('.va-settings-link')) return;
    var p = document.createElement('p'); p.style.margin = '8px 0 0'; p.style.fontSize = '12px';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'va-settings-link'; b.textContent = 'Analytics settings';
    b.addEventListener('click', function () {
      if (getChoice() === 'granted') { setChoice('denied'); try { document.cookie.split(';').forEach(function (c) { var n = c.split('=')[0].trim(); if (/^_ga/.test(n)) document.cookie = n + '=; Max-Age=0; path=/; domain=' + location.hostname; }); } catch (_) {} alert('Analytics is now off for this browser.'); location.reload(); }
      else { css(); ask(); }
    });
    p.appendChild(b); f.appendChild(p);
  }

  function start() {
    var c = getChoice();
    if (c === 'granted') load();
    else if (!c && !optedOutByBrowser) setTimeout(ask, 2500);
    footerLink();
  }

  /* Site events. Only public book facts (id, title, genre) are sent. */
  window.addEventListener('vellora:submitted', function (e) { var d = e.detail || {}; window.VELLORA_TRACK('submission_sent', { method: d.method === 'pdf' ? 'pdf' : 'chapters', genre: String(d.genre || '').slice(0, 60) }); });
  window.addEventListener('vellora:book-seo', function (e) { var b = e.detail || {}; window.VELLORA_TRACK('book_open', { book_id: String(b.id || ''), book_title: String(b.title || '').slice(0, 100), book_genre: String(b.genre || '').slice(0, 60) }); });
  /* Reader: one "book_finish" per visit when the last page is reached ("Page N of N"). */
  (function () {
    var done = false, pl = null;
    function check() { if (done || !pl) return; var m = pl.textContent.match(/Page\s+(\d+)\s+of\s+(\d+)/i); if (m && +m[1] > 1 && m[1] === m[2]) { done = true; var b = window.VELLORA_SEO_BOOK || {}; window.VELLORA_TRACK('book_finish', { book_id: String(b.id || ''), book_title: String(b.title || '').slice(0, 100) }); } }
    function hook() { pl = document.getElementById('pl'); if (pl) new MutationObserver(check).observe(pl, { childList: true, characterData: true, subtree: true }); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  })();

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
