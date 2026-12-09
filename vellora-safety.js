/* VELLORA safety check: a short pop-up shown once to first-time visitors on any VELLORA page
   (including shared book links). Anyone can reopen it with an element marked data-vellora-safety.
   Presentation only: it stores one "seen" flag on this device and sends nothing anywhere. */
(function () {
  "use strict";
  if (window.VelloraSafety) return;
  var KEY = "vellora.safety.day";   // India (Asia/Kolkata) date the pop-up was last shown: once per day per device
  var FROM = "vellora.fromSafety";  // set by "See the proof", so Back to the Library replays the opening
  var EMAIL = "digitalfest808@gmail.com";
  var dlg = null;

  function today() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    catch (_) { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); }
  }
  function seen() { try { return localStorage.getItem(KEY) === today(); } catch (_) { return true; } }
  function markSeen() { try { localStorage.setItem(KEY, today()); } catch (_) {} }
  try { localStorage.removeItem("vellora.safety.seen.v1"); } catch (_) {} // old one-time flag: the daily count starts fresh

  var CSS = [
    /* dialog.vsf beats the site's shared dialog styles (a two-column book layout). */
    "dialog.vsf{position:fixed!important;inset:0!important;z-index:2147483000;margin:0!important;padding:12px 0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:inherit;width:100%!important;max-width:none!important;height:100%!important;max-height:none!important;display:flex!important;align-items:flex-start;justify-content:center;grid-template-columns:none!important;gap:0!important;overflow:auto;overscroll-behavior:contain;animation:none!important}",
    "dialog.vsf:not([open]){display:none!important}",
    ".vsf::backdrop{background:radial-gradient(80% 70% at 50% 40%,rgba(30,21,13,.55),rgba(6,4,2,.9));backdrop-filter:blur(10px) saturate(.9);-webkit-backdrop-filter:blur(10px) saturate(.9)}",
    ".vsf.vsf-nomodal{background:rgba(8,5,3,.82)!important}",
    ".vsf-card{position:relative;isolation:isolate;width:min(460px,calc(100vw - 24px));margin:auto;padding:30px 28px 22px;border-radius:28px;overflow:hidden;color:#efe3c8;font:400 15px/1.55 \"DM Sans\",system-ui,sans-serif;text-align:left;border:1px solid transparent;background:radial-gradient(120% 60% at 50% 0%,#33251a,#1a130d 55%,#110c08) padding-box,linear-gradient(150deg,#f7e2b0,#8a6430 30%,#3b2a17 50%,#9b7238 72%,#f3d9a0) border-box;box-shadow:0 50px 110px -40px rgba(0,0,0,.95),0 0 90px -30px rgba(217,176,106,.45);animation:vsfIn .6s cubic-bezier(.16,1,.3,1)}",
    ".vsf-card::before{content:\"\";position:absolute;z-index:-1;left:50%;top:-120px;width:360px;height:260px;transform:translateX(-50%);background:radial-gradient(closest-side,rgba(243,217,160,.22),transparent);pointer-events:none}",
    ".vsf-card::after{content:\"\";position:absolute;inset:7px;border-radius:22px;border:1px solid rgba(217,176,106,.16);pointer-events:none}",
    "@keyframes vsfIn{from{opacity:0;transform:translateY(22px) scale(.96)}to{opacity:1;transform:none}}",
    ".vsf.vsf-out .vsf-card{animation:vsfOut .24s ease-in forwards}",
    "@keyframes vsfOut{to{opacity:0;transform:translateY(10px) scale(.98)}}",
    ".vsf-x{position:absolute;z-index:2;top:16px;right:16px;width:36px;height:36px;border-radius:50%;border:1px solid rgba(217,185,119,.32);background:rgba(20,14,9,.5);color:#e2c58a;font:300 20px/1 system-ui;cursor:pointer;transition:background .2s,transform .2s}",
    ".vsf-x:hover{background:rgba(217,185,119,.14);transform:rotate(90deg)}",
    ".vsf-sealw{position:relative;width:92px;height:92px;margin:0 auto 10px}",
    ".vsf-ring{position:absolute;inset:0;width:100%;height:100%;animation:vsfSpin 26s linear infinite}",
    "@keyframes vsfSpin{to{transform:rotate(360deg)}}",
    ".vsf-seal{position:absolute;left:50%;top:50%;width:58px;height:58px;transform:translate(-50%,-50%);filter:drop-shadow(0 6px 14px rgba(217,176,106,.35))}",
    ".vsf-tick{stroke-dasharray:32;stroke-dashoffset:32;animation:vsfTick .7s .45s cubic-bezier(.65,0,.35,1) forwards}",
    "@keyframes vsfTick{to{stroke-dashoffset:0}}",
    ".vsf-kick{display:flex;align-items:center;justify-content:center;gap:12px;margin:0;font:500 10.5px/1.4 \"DM Sans\",system-ui,sans-serif;letter-spacing:.34em;text-transform:uppercase;color:#d9b077}",
    ".vsf-kick::before,.vsf-kick::after{content:\"\";width:34px;height:1px;background:linear-gradient(90deg,transparent,#d9b077)}",
    ".vsf-kick::after{transform:scaleX(-1)}",
    ".vsf-h{margin:8px 0 8px;text-align:center;font:600 31px/1.1 \"Cormorant Garamond\",Georgia,serif;letter-spacing:.005em;color:#f6e3b8;background:linear-gradient(180deg,#fff6df 10%,#e9c987 60%,#c3954e);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}",
    ".vsf-lead{margin:0 auto 18px;max-width:34ch;text-align:center;color:#cdbb9a;font:400 14.5px/1.6 \"Lora\",Georgia,serif}",
    ".vsf-list{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:8px}",
    ".vsf-list li{display:grid;grid-template-columns:30px 1fr;gap:12px;align-items:center;padding:10px 14px 10px 10px;border-radius:16px;background:linear-gradient(90deg,rgba(255,240,205,.07),rgba(255,240,205,.02));border:1px solid rgba(217,185,119,.18);opacity:0;animation:vsfRow .5s cubic-bezier(.16,1,.3,1) forwards}",
    ".vsf-list li:nth-child(1){animation-delay:.25s}.vsf-list li:nth-child(2){animation-delay:.35s}.vsf-list li:nth-child(3){animation-delay:.45s}.vsf-list li:nth-child(4){animation-delay:.55s}",
    "@keyframes vsfRow{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
    ".vsf-ok{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#fbe7b9,#c99c55 70%,#9a7136);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 4px 10px -4px rgba(217,176,106,.6);color:#1a130e;font:700 14px/1 system-ui}",
    ".vsf-list b{display:block;color:#fbefd2;font-weight:500}",
    ".vsf-list small{display:block;color:#b5a283;font-size:12.5px;line-height:1.4}",
    ".vsf-off{position:relative;margin:0 0 16px;padding:12px 14px;border-radius:16px;border:1px solid rgba(217,185,119,.32);background:rgba(10,7,4,.35);text-align:center;font-size:12.5px;color:#b9a684}",
    ".vsf-off span{display:block;font-size:10.5px;letter-spacing:.24em;text-transform:uppercase;color:#d9b077}",
    ".vsf-off strong{display:block;margin:3px 0 4px;color:#f3d9a0;font:500 16px/1.3 \"DM Sans\",system-ui,sans-serif;letter-spacing:.01em;word-break:break-all}",
    ".vsf-act{display:grid;grid-template-columns:1.25fr 1fr;gap:10px}",
    ".vsf-btn{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;min-height:48px;padding:10px 14px;border-radius:999px;font:500 14px/1.2 \"DM Sans\",system-ui,sans-serif;letter-spacing:.01em;text-decoration:none;cursor:pointer;border:1px solid rgba(217,185,119,.5);background:transparent;color:#efe3c8;text-align:center;transition:background .2s,color .2s,transform .2s}",
    ".vsf-btn:hover{background:rgba(217,185,119,.12);color:#fff}",
    ".vsf-btn:active{transform:scale(.98)}",
    ".vsf-btn.vsf-go{background:linear-gradient(180deg,#f7e2b0,#d2a65f 55%,#b8893f);color:#1a130e;border-color:rgba(255,240,205,.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 10px 24px -12px rgba(217,176,106,.8)}",
    ".vsf-btn.vsf-go::after{content:\"\";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.55) 50%,transparent 65%);transform:translateX(-110%);animation:vsfSheen 1.1s .9s ease-in-out forwards}",
    "@keyframes vsfSheen{to{transform:translateX(110%)}}",
    ".vsf-btn.vsf-go:hover{filter:brightness(1.05);color:#1a130e}",
    ".vsf-btn:focus-visible,.vsf-x:focus-visible,.vsf-foot a:focus-visible{outline:2px solid #f3d9a0;outline-offset:3px}",
    ".vsf-foot{margin:14px 0 0;text-align:center;font-size:11.5px;color:#8f7e62}",
    ".vsf-foot a{color:#d9b077}",
    "@media (prefers-reduced-motion:reduce){.vsf-card,.vsf.vsf-out .vsf-card,.vsf-ring,.vsf-list li,.vsf-btn.vsf-go::after{animation:none!important}.vsf-list li{opacity:1}.vsf-tick{animation:none;stroke-dashoffset:0}}",
    "@media (max-width:480px){.vsf-card{padding:22px 18px 18px;border-radius:24px}.vsf-card::after{border-radius:18px}.vsf-sealw{width:76px;height:76px;margin-bottom:6px}.vsf-seal{width:48px;height:48px}.vsf-h{font-size:26px}.vsf-lead{font-size:13.5px;margin-bottom:12px}.vsf-list li{padding:8px 12px 8px 8px}.vsf-off{margin-bottom:12px;padding:10px}.vsf-x{top:12px;right:12px}}",
    "@media (max-width:340px){.vsf-act{grid-template-columns:1fr}}"
  ].join("\n");

  var SEAL =
    '<div class="vsf-sealw" aria-hidden="true">' +
    '<svg class="vsf-ring" viewBox="0 0 100 100"><defs><linearGradient id="vsfR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e2b0"/><stop offset=".5" stop-color="#8a6430"/><stop offset="1" stop-color="#f3d9a0"/></linearGradient></defs>' +
    '<circle cx="50" cy="50" r="48" fill="none" stroke="url(#vsfR)" stroke-width=".8"/>' +
    '<circle cx="50" cy="50" r="43" fill="none" stroke="#d9b077" stroke-opacity=".55" stroke-width="1" stroke-dasharray="1.2 4.2"/>' +
    '<circle cx="50" cy="2" r="2" fill="#f7e2b0"/></svg>' +
    '<svg class="vsf-seal" viewBox="0 0 64 64"><defs><linearGradient id="vsfG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e4b4"/><stop offset="1" stop-color="#b3833c"/></linearGradient></defs>' +
    '<path d="M32 4 54 12v18c0 14-9.5 25-22 30C19.5 55 10 44 10 30V12z" fill="url(#vsfG)"/>' +
    '<path d="M32 9.5 49 15.8V30c0 11.4-7.4 20.3-17 24.6C22.4 50.3 15 41.4 15 30V15.8z" fill="#1d150e"/>' +
    '<path class="vsf-tick" d="m22.5 32 6.5 6.5 13-13.5" fill="none" stroke="#f3d9a0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
    '</div>';

  function item(t, s) { return '<li><span class="vsf-ok" aria-hidden="true">✓</span><span><b>' + t + '</b><small>' + s + '</small></span></li>'; }

  function build() {
    if (!document.getElementById("vsfStyle")) {
      var st = document.createElement("style"); st.id = "vsfStyle"; st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
    }
    var proof = /\/trust\.html$/.test(location.pathname)
      ? '<button type="button" class="vsf-btn" data-vsf-close>See the details</button>'
      : '<a class="vsf-btn" href="trust.html">See the proof</a>';
    dlg = document.createElement("dialog");
    dlg.className = "vsf";
    dlg.setAttribute("aria-labelledby", "vsfTitle");
    dlg.setAttribute("aria-describedby", "vsfLead");
    dlg.innerHTML =
      '<div class="vsf-card">' +
      '<button type="button" class="vsf-x" data-vsf-close aria-label="Close">×</button>' +
      SEAL +
      '<p class="vsf-kick">VELLORA Safety Check</p>' +
      '<h2 class="vsf-h" id="vsfTitle">Safe to read.<br>Checked &amp; verified.</h2>' +
      '<p class="vsf-lead" id="vsfLead">VELLORA is a free library of original stories. Here is what keeps you safe while you read.</p>' +
      '<ul class="vsf-list">' +
      item("Secure HTTPS connection", "Encrypted, with a valid certificate on every page.") +
      item("0 of 36 blacklists", "Clean on the URLVoid reputation check.") +
      item("No malware found", "Scanned by Sucuri SiteCheck.") +
      item("No payments, ads or passwords", "Read every book free, with no account.") +
      '</ul>' +
      '<div class="vsf-off"><span>Our only official link</span><strong>codecrew-lab.github.io/vellora</strong>VELLORA will never ask for money, passwords or bank details.</div>' +
      '<div class="vsf-act"><button type="button" class="vsf-btn vsf-go" data-vsf-close autofocus>Continue to VELLORA</button>' + proof + '</div>' +
      '<p class="vsf-foot">Last checked 9 December 2026 · Questions? <a href="mailto:' + EMAIL + '">' + EMAIL + '</a></p>' +
      '</div>';
    document.body.appendChild(dlg);

    dlg.addEventListener("click", function (e) {
      if (e.target === dlg || (e.target.closest && e.target.closest("[data-vsf-close]"))) close();
    });
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
    // Keep keys (page turns, shortcuts) from reaching the page behind while the pop-up is open.
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      e.stopPropagation();
    });
    var proofLink = dlg.querySelector('a.vsf-btn');
    if (proofLink) proofLink.addEventListener("click", function () {
      markSeen();
      try { sessionStorage.setItem(FROM, "1"); } catch (_) {}
    });
    // Leaving the page with the pop-up open: close it, so the Back button never brings it back stuck open.
    window.addEventListener("pagehide", function () {
      if (dlg && dlg.open) { dlg.classList.remove("vsf-out"); try { dlg.close(); } catch (_) { dlg.removeAttribute("open"); } }
    });
    return dlg;
  }

  var lastFocus = null;
  function open() {
    if (!dlg) build();
    if (dlg.open) return;
    lastFocus = document.activeElement;
    dlg.classList.remove("vsf-out");
    if (typeof dlg.showModal === "function") { try { dlg.showModal(); } catch (_) { dlg.setAttribute("open", ""); dlg.classList.add("vsf-nomodal"); } }
    else { dlg.setAttribute("open", ""); dlg.classList.add("vsf-nomodal"); }
    var go = dlg.querySelector(".vsf-go"); if (go) go.focus();
  }

  function close() {
    if (!dlg || !dlg.open) return;
    markSeen();
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var finish = function () {
      dlg.classList.remove("vsf-out");
      if (typeof dlg.close === "function") { try { dlg.close(); } catch (_) { dlg.removeAttribute("open"); } } else dlg.removeAttribute("open");
      if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (_) {} }
    };
    if (reduce) return finish();
    dlg.classList.add("vsf-out");
    setTimeout(finish, 210);
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-vellora-safety]");
    if (!t) return;
    e.preventDefault();
    open();
  });

  window.VelloraSafety = { open: open, close: close };

  // On the info pages after "See the proof": every link back to the Library replays the opening.
  function proofReturn() {
    var on = false; try { on = sessionStorage.getItem(FROM) === "1"; } catch (_) {}
    if (!on) return;
    var links = document.querySelectorAll('a[href^="index.html"]');
    for (var i = 0; i < links.length; i++) links[i].setAttribute("href", "index.html");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", proofReturn); else proofReturn();

  // The pop-up opens the moment the page starts, before the opening doors or anything else.
  // This script loads early (async, in <head>), so wait only until <body> exists.
  function auto() {
    if (seen()) return;
    if (window.top !== window.self) return; // not inside embeds or previews
    open();
  }
  if (document.body) auto();
  else {
    var mo = new MutationObserver(function () { if (document.body) { mo.disconnect(); auto(); } });
    mo.observe(document.documentElement, { childList: true });
  }
})();
