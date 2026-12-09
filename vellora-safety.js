/* VELLORA safety check: a short pop-up shown once to first-time visitors on any VELLORA page
   (including shared book links). Anyone can reopen it with an element marked data-vellora-safety.
   Presentation only: it stores one "seen" flag on this device and sends nothing anywhere. */
(function () {
  "use strict";
  if (window.VelloraSafety) return;
  var KEY = "vellora.safety.seen.v1";
  var EMAIL = "digitalfest808@gmail.com";
  var dlg = null;

  function seen() { try { return localStorage.getItem(KEY) === "1"; } catch (_) { return true; } }
  function markSeen() { try { localStorage.setItem(KEY, "1"); } catch (_) {} }

  var CSS = [
    /* dialog.vsf beats the site's shared dialog styles (a two-column book layout). */
    "dialog.vsf{position:fixed!important;inset:0!important;z-index:2147483000;margin:0!important;padding:14px 0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:inherit;width:100%!important;max-width:none!important;height:100%!important;max-height:none!important;display:flex!important;align-items:flex-start;justify-content:center;grid-template-columns:none!important;gap:0!important;overflow:auto;overscroll-behavior:contain;animation:none!important}",
    "dialog.vsf:not([open]){display:none!important}",
    ".vsf::backdrop{background:rgba(12,8,5,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}",
    ".vsf.vsf-nomodal{background:rgba(12,8,5,.62)}",
    ".vsf-card{position:relative;width:min(440px,calc(100vw - 28px));margin:auto;padding:30px 26px 22px;border-radius:26px;background:radial-gradient(120% 70% at 50% 0%,#2c2016,#17110c 62%);color:#efe3c8;border:1px solid rgba(217,185,119,.38);box-shadow:0 40px 90px -30px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,240,205,.08);font:400 15px/1.55 \"DM Sans\",system-ui,sans-serif;text-align:left;animation:vsfIn .45s cubic-bezier(.2,.8,.2,1)}",
    "@keyframes vsfIn{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}",
    ".vsf.vsf-out .vsf-card{animation:vsfOut .22s ease-in forwards}",
    "@keyframes vsfOut{to{opacity:0;transform:translateY(8px) scale(.98)}}",
    "@media (prefers-reduced-motion:reduce){.vsf-card,.vsf.vsf-out .vsf-card{animation:none}}",
    ".vsf-x{position:absolute;top:12px;right:12px;width:36px;height:36px;border-radius:50%;border:1px solid rgba(217,185,119,.3);background:transparent;color:#d9b977;font:400 20px/1 system-ui;cursor:pointer}",
    ".vsf-x:hover{background:rgba(217,185,119,.12)}",
    ".vsf-seal{width:64px;height:64px;margin:0 auto 12px;display:block}",
    ".vsf-kick{margin:0;text-align:center;font:600 11px/1.4 \"DM Sans\",system-ui,sans-serif;letter-spacing:.28em;text-transform:uppercase;color:#d9b977}",
    ".vsf-h{margin:6px 0 8px;text-align:center;font:600 29px/1.12 \"Cormorant Garamond\",Georgia,serif;color:#fbefd2}",
    ".vsf-lead{margin:0 0 16px;text-align:center;color:#cdbb9a;font:400 15px/1.55 \"Lora\",Georgia,serif}",
    ".vsf-list{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:8px}",
    ".vsf-list li{display:grid;grid-template-columns:26px 1fr;gap:12px;align-items:start;padding:10px 12px;border-radius:14px;background:rgba(255,240,205,.05);border:1px solid rgba(217,185,119,.16)}",
    ".vsf-ok{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(180deg,#f3d9a0,#c99c55);color:#1a130e;font:700 14px/1 system-ui}",
    ".vsf-list b{display:block;color:#fbefd2;font-weight:600}",
    ".vsf-list small{display:block;color:#b5a283;font-size:13px}",
    ".vsf-off{margin:0 0 16px;padding:12px 14px;border-radius:14px;border:1px dashed rgba(217,185,119,.45);text-align:center;font-size:13px;color:#cdbb9a}",
    ".vsf-off strong{display:block;margin:2px 0;color:#f3d9a0;font-size:15px;letter-spacing:.02em;word-break:break-all}",
    ".vsf-act{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
    ".vsf-btn{display:flex;align-items:center;justify-content:center;min-height:46px;padding:10px 14px;border-radius:999px;font:600 14px/1.2 \"DM Sans\",system-ui,sans-serif;text-decoration:none;cursor:pointer;border:1px solid rgba(217,185,119,.45);background:transparent;color:#efe3c8;text-align:center}",
    ".vsf-btn:hover{background:rgba(217,185,119,.12);color:#fff}",
    ".vsf-btn.vsf-go{background:linear-gradient(180deg,#f3d9a0,#c99c55);color:#1a130e;border-color:transparent}",
    ".vsf-btn.vsf-go:hover{filter:brightness(1.06);color:#1a130e}",
    ".vsf-btn:focus-visible,.vsf-x:focus-visible,.vsf-foot a:focus-visible{outline:2px solid #f3d9a0;outline-offset:3px}",
    ".vsf-foot{margin:14px 0 0;text-align:center;font-size:12px;color:#9c8a6c}",
    ".vsf-foot a{color:#d9b977}",
    ".vsf-list b,.vsf-btn{font-weight:500!important}",
    "@media (max-width:480px){.vsf-card{padding:24px 18px 18px}.vsf-seal{width:52px;height:52px;margin-bottom:8px}.vsf-h{font-size:25px}.vsf-lead{font-size:14px;margin-bottom:12px}.vsf-list li{padding:8px 10px}.vsf-off{margin-bottom:12px;padding:10px}}",
    "@media (max-width:340px){.vsf-act{grid-template-columns:1fr}}"
  ].join("\n");

  var SEAL = '<svg class="vsf-seal" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="vsfG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dfa8"/><stop offset="1" stop-color="#b9873f"/></linearGradient></defs><path d="M32 4 54 12v18c0 14-9.5 25-22 30C19.5 55 10 44 10 30V12z" fill="url(#vsfG)"/><path d="M32 9.5 49 15.8V30c0 11.4-7.4 20.3-17 24.6C22.4 50.3 15 41.4 15 30V15.8z" fill="#1d150e"/><path d="m22.5 32 6.5 6.5 13-13.5" fill="none" stroke="#f3d9a0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function item(t, s) { return '<li><span class="vsf-ok" aria-hidden="true">✓</span><span><b>' + t + '</b><small>' + s + '</small></span></li>'; }

  function build() {
    if (!document.getElementById("vsfStyle")) {
      var st = document.createElement("style"); st.id = "vsfStyle"; st.textContent = CSS; document.head.appendChild(st);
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
      '<h2 class="vsf-h" id="vsfTitle">Safe to read. Checked &amp; verified.</h2>' +
      '<p class="vsf-lead" id="vsfLead">VELLORA is a free library of original stories. Here is what keeps you safe while you read.</p>' +
      '<ul class="vsf-list">' +
      item("Secure HTTPS connection", "Encrypted, with a valid certificate on every page.") +
      item("0 of 36 blacklists", "Clean on the URLVoid reputation check.") +
      item("No malware found", "Scanned by Sucuri SiteCheck.") +
      item("No payments, ads or passwords", "Read every book free, with no account.") +
      '</ul>' +
      '<div class="vsf-off">Our only official link<strong>codecrew-lab.github.io/vellora</strong>VELLORA will never ask for money, passwords or bank details.</div>' +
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
    if (proofLink) proofLink.addEventListener("click", markSeen);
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

  function auto() {
    if (seen()) return;
    if (window.top !== window.self) return; // not inside embeds or previews
    setTimeout(open, 700);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", auto); else auto();
})();
