/* VELLORA visitor counting (Google Analytics 4).
   Owner's choice (2026-12-07): on automatically, no consent box; only visitor and page counts.
   - Sends page views only. No custom events: no book titles, no reading or submission activity,
     and never anything a reader or author types.
   - Google Signals and ad personalisation are off.
   - Off when this browser turned it off (footer link) or sends Global Privacy Control / Do Not Track.
   - Off until a Measurement ID is set in config.js (gaId). Not loaded on the admin page. */
(function () {
  'use strict';
  var cfg = window.VELLORA_CONFIG || {}, ID = String(cfg.gaId || '').trim();
  if (!/^G-[A-Z0-9]{4,}$/i.test(ID)) return;
  var KEY = 'vellora.analytics.consent', loaded = false;
  var optedOutByBrowser = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';
  function getChoice() { try { return localStorage.getItem(KEY); } catch (_) { return null; } }
  function setChoice(v) { try { localStorage.setItem(KEY, v); } catch (_) {} }
  function enabled() { var c = getChoice(); return c === 'granted' || (c !== 'denied' && !optedOutByBrowser); }

  function load() {
    if (loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
    document.head.appendChild(s);
  }

  /* Footer link so anyone can switch counting off (or back on) for their own browser. */
  function footerLink() {
    var f = document.querySelector('footer'); if (!f || f.querySelector('.va-settings-link')) return;
    var p = document.createElement('p'); p.style.cssText = 'margin:8px 0 0;font-size:12px';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'va-settings-link';
    b.style.cssText = 'background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit;opacity:.8';
    b.textContent = enabled() ? 'Turn off visitor counting' : 'Turn on visitor counting';
    b.addEventListener('click', function () {
      if (enabled()) {
        setChoice('denied');
        try { document.cookie.split(';').forEach(function (c) { var n = c.split('=')[0].trim(); if (/^_ga/.test(n)) document.cookie = n + '=; Max-Age=0; path=/; domain=' + location.hostname; }); } catch (_) {}
        location.reload();
      } else { setChoice('granted'); load(); b.textContent = 'Turn off visitor counting'; }
    });
    p.appendChild(b); f.appendChild(p);
  }

  function start() { if (enabled()) load(); footerLink(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
