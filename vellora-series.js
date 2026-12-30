/* VELLORA series: shows a book's series in the book window and marks series books in the library.
   Reads only published books and the public series list. No secrets, no writes. */
(function () {
  "use strict";
  var cfg = window.VELLORA_CONFIG, dlg = document.getElementById("dlg"), fav = document.getElementById("favoriteBook");
  if (!cfg || !cfg.url || !cfg.publishableKey || !dlg || !fav) return;
  var headers = { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey };
  var seriesById = {}, bookInfo = {}, ready = null;

  function get(path) {
    return fetch(cfg.url + "/rest/v1/" + path, { headers: headers }).then(function (r) { return r.ok ? r.json() : []; });
  }
  function load() {
    if (ready) return ready;
    ready = Promise.all([
      get("series?select=id,title"),
      get("books?select=id,title,series_id,series_position&is_published=eq.true&series_id=not.is.null&order=series_position.asc")
    ]).then(function (res) {
      (res[0] || []).forEach(function (s) { seriesById[s.id] = { id: s.id, title: s.title, books: [] }; });
      (res[1] || []).forEach(function (b) {
        var s = seriesById[b.series_id]; if (!s) return;
        s.books.push(b); bookInfo[b.id] = { series: s, position: b.series_position };
      });
      Object.keys(seriesById).forEach(function (k) {
        seriesById[k].books.sort(function (a, b) { return (a.series_position || 0) - (b.series_position || 0) || String(a.title).localeCompare(String(b.title)); });
      });
    }).catch(function () { /* the library works without series */ });
    return ready;
  }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function addStyle() {
    if (document.getElementById("vseriesStyle")) return;
    var css = ".vseries{margin:14px 0 4px;padding:14px 16px;border:1px solid rgba(201,164,102,.45);border-radius:16px;background:rgba(201,164,102,.08)}" +
      ".vseries-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 10px;margin-bottom:10px}" +
      ".vseries-tag{font:700 11px/1 'DM Sans',system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#a8813d}" +
      ".vseries-title{font-weight:700}" +
      ".vseries-pos{opacity:.7;font-size:.92em}" +
      ".vseries-list{display:flex;flex-wrap:wrap;gap:8px}" +
      ".vseries-book{font:inherit;font-size:.92em;text-align:left;cursor:pointer;color:inherit;background:transparent;border:1px solid rgba(201,164,102,.5);border-radius:999px;padding:8px 14px;min-height:40px;display:inline-flex;align-items:center;gap:8px}" +
      ".vseries-book:hover,.vseries-book:focus-visible{background:rgba(201,164,102,.18);outline:none}" +
      ".vseries-book[aria-current=true]{background:#c9a466;border-color:#c9a466;color:#17130f;cursor:default;font-weight:700}" +
      ".vseries-num{font-weight:700;opacity:.75}" +
      ".vseries-next{margin-top:12px}" +
      ".vseries-badge{display:inline-block;margin-top:6px;font:700 10px/1 'DM Sans',system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a8813d;border:1px solid rgba(201,164,102,.55);border-radius:999px;padding:5px 9px}";
    var s = el("style"); s.id = "vseriesStyle"; s.textContent = css; document.head.appendChild(s);
  }

  function render(id) {
    var old = document.getElementById("dSeries"); if (old) old.remove();
    var info = bookInfo[id]; if (!info) return;
    addStyle();
    var s = info.series, box = el("section", "vseries"); box.id = "dSeries"; box.setAttribute("aria-label", "Series: " + s.title);
    var head = el("div", "vseries-head");
    head.appendChild(el("span", "vseries-tag", "Series"));
    head.appendChild(el("span", "vseries-title", s.title));
    if (info.position) head.appendChild(el("span", "vseries-pos", "Book " + info.position));
    box.appendChild(head);
    var next = null, seen = false;
    if (s.books.length > 1) {
      var list = el("div", "vseries-list");
      s.books.forEach(function (b) {
        var current = String(b.id) === String(id);
        var btn = el("button", "vseries-book"); btn.type = "button";
        // VELLORA 2027: each book of the series hangs by its cover
        var lib = window.VelloraLibrary, whole = lib && lib.books.find(function (x) { return String(x.id) === String(b.id); });
        if (document.documentElement.classList.contains("v27") && lib && lib.cover) { var cv = el("span", "vseries-cover"); cv.setAttribute("aria-hidden", "true"); cv.innerHTML = lib.cover(whole || b); btn.appendChild(cv); }
        if (b.series_position) btn.appendChild(el("span", "vseries-num", String(b.series_position)));
        btn.appendChild(el("span", "", b.title));
        if (current) { btn.setAttribute("aria-current", "true"); seen = true; }
        else { btn.setAttribute("data-id", b.id); btn.setAttribute("data-series-open", "1"); if (seen && !next) next = b; }
        list.appendChild(btn);
      });
      box.appendChild(list);
      if (next) {
        var nb = el("button", "btn secondary vseries-next", "Next in series: " + next.title + " \u2192");
        nb.type = "button"; nb.setAttribute("data-id", next.id); nb.setAttribute("data-series-open", "1"); box.appendChild(nb);
      }
    }
    var desc = document.getElementById("dDesc");
    if (desc && desc.parentNode) desc.parentNode.insertBefore(box, desc.nextSibling);
  }

  function badges() {
    var cards = document.querySelectorAll(".book-card .card[data-id]");
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], info = bookInfo[c.getAttribute("data-id")];
      if (!info || c.querySelector(".vseries-badge")) continue;
      addStyle();
      c.appendChild(el("span", "vseries-badge", info.series.title + (info.position ? " \u00b7 Book " + info.position : "")));
    }
  }

  // The app opens any element that carries data-id. Close the open window first so it can reopen on the other book.
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-series-open]");
    if (b && dlg.open) dlg.close();
  }, true);

  var current = function () { return dlg.open ? fav.getAttribute("data-fav-id") : ""; };
  new MutationObserver(function () { var id = current(); if (id) load().then(function () { render(id); }); })
    .observe(fav, { attributes: true, attributeFilter: ["data-fav-id"] });
  new MutationObserver(function () { var id = current(); if (id) load().then(function () { if (current() === id) render(id); }); })
    .observe(dlg, { attributes: true, attributeFilter: ["open"] });
  dlg.addEventListener("close", function () { if (dlg.open) return; var old = document.getElementById("dSeries"); if (old) old.remove(); });

  var timer = 0;
  load().then(function () {
    if (!Object.keys(bookInfo).length) return;
    badges(); var id = current(); if (id) render(id);
    var host = document.querySelector("main") || document.body;
    new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(badges, 120); }).observe(host, { childList: true, subtree: true });
  });
})();
