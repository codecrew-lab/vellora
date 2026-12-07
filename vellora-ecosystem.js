/* VELLORA 3.0 — reader & creator ecosystem (frontend only).
   - Reading Lists: saved in this browser only (localStorage). Never synced; the UI says so.
   - Quote Cards: drawn on a <canvas> in the browser. No external service. Attribution comes
     from the book the reader has open; typed (not selected) text is labelled as such.
   - My Submissions: a device-local record of manuscripts sent from this browser. Editors'
     decisions are not readable by authors yet, so only "Published" (visible in the public
     Library) is ever shown as a status. Nothing here writes to Supabase.
   This file only adds UI around existing pages; it does not touch the reader engine. */
(function () {
  'use strict';
  var LISTS_KEY = 'vellora.lists.v1', SUBS_KEY = 'vellora.mysubmissions.v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var read = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  var write = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { toast('This browser could not save that. Storage may be full or blocked.'); return false; } };
  var COVERS = /^(nocturne|botanical|gilded|midnight|terracotta|manuscript)$/;
  var uid = function () { return (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); };

  function toast(msg) {
    var t = $('#vxToast');
    if (!t) { t = document.createElement('div'); t.id = 'vxToast'; t.className = 'vx-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ---------- shared dialog ---------- */
  var lastFocus = null;
  function openSheet(id, title, bodyHtml, label) {
    closeSheet();
    lastFocus = document.activeElement;
    var wrap = document.createElement('div');
    wrap.className = 'vx-sheet-wrap'; wrap.id = id;
    wrap.innerHTML = '<section class="vx-sheet" role="dialog" aria-modal="true" aria-labelledby="' + id + 'T"><header class="vx-sheet-head"><div><small>' + esc(label || 'VELLORA') + '</small><h2 id="' + id + 'T">' + esc(title) + '</h2></div><button type="button" class="vx-x" data-vx-close aria-label="Close">×</button></header>' + bodyHtml + '</section>';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) { if (e.target === wrap || e.target.closest('[data-vx-close]')) closeSheet(); });
    wrap.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); closeSheet(); return; }
      if (e.key !== 'Tab') return;
      var f = wrap.querySelectorAll('button:not([disabled]),input,textarea,select,a[href]');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    requestAnimationFrame(function () { wrap.classList.add('show'); var f = wrap.querySelector('[data-vx-autofocus]') || wrap.querySelector('.vx-sheet button,.vx-sheet input,.vx-sheet textarea'); if (f) f.focus(); });
    return wrap;
  }
  function closeSheet() {
    var w = $('.vx-sheet-wrap'); if (!w) return;
    w.remove();
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
  }

  /* ---------- Reading Lists (device-local) ---------- */
  function getLists() { var d = read(LISTS_KEY, null); return d && Array.isArray(d.lists) ? d.lists : []; }
  function saveLists(lists) { return write(LISTS_KEY, { version: 1, lists: lists }); }
  function bookFromCard(cardEl) {
    var btn = cardEl.querySelector('.card[data-id]'); if (!btn) return null;
    var meta = (btn.querySelector('.meta') || {}).textContent || '';
    var parts = meta.split(' · ');
    var cv = btn.querySelector('.cover'), key = 'manuscript';
    if (cv) cv.classList.forEach(function (c) { var k = c.replace(/^cover-/, ''); if (c !== k && COVERS.test(k)) key = k; });
    return { id: btn.dataset.id, title: ((btn.querySelector('h3') || {}).textContent || 'Untitled').trim(), author: (parts[0] || '').trim(), genre: (parts[1] || '').trim(), cover: key };
  }
  function miniCover(b) {
    var key = COVERS.test(b.cover) ? b.cover : 'manuscript', n = String(b.title || '').length;
    var scale = n > 42 ? .66 : n > 30 ? .76 : n > 22 ? .86 : n > 14 ? .94 : 1;
    return '<div class="cover cover-' + key + '" style="--title-scale:' + scale + '"><em>' + esc(b.genre || 'VELLORA EDITIONS') + '</em><b>' + esc(b.title || 'Untitled') + '</b><small>' + esc(b.author || 'VELLORA') + '</small></div>';
  }
  function listPicker(book) {
    var lists = getLists();
    var rows = lists.map(function (l) {
      var on = l.books.some(function (b) { return String(b.id) === String(book.id); });
      return '<label class="vx-check"><input type="checkbox" data-vx-list="' + esc(l.id) + '"' + (on ? ' checked' : '') + '><span><b>' + esc(l.name) + '</b><small>' + l.books.length + (l.books.length === 1 ? ' book' : ' books') + '</small></span></label>';
    }).join('');
    var w = openSheet('vxListSheet', 'Add to a reading list',
      '<p class="vx-book-line"><b>' + esc(book.title) + '</b>' + (book.author ? ' · ' + esc(book.author) : '') + '</p>' +
      (rows ? '<div class="vx-checks">' + rows + '</div>' : '<p class="vx-muted">You have no reading lists yet. Name your first one below.</p>') +
      '<form class="vx-new" data-vx-new><label for="vxNewName">New list</label><div><input id="vxNewName" maxlength="60" placeholder="e.g. Summer reads" autocomplete="off"' + (rows ? '' : ' data-vx-autofocus') + '><button type="submit">Create</button></div></form>' +
      '<p class="vx-note">Saved in this browser only. Lists do not sync to your other devices.</p>', 'Reading lists');
    w.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-vx-list]'); if (!cb) return;
      var ls = getLists(), l = ls.find(function (x) { return x.id === cb.dataset.vxList; }); if (!l) return;
      l.books = l.books.filter(function (b) { return String(b.id) !== String(book.id); });
      if (cb.checked) l.books.unshift(book);
      l.updated = Date.now();
      if (saveLists(ls)) { toast(cb.checked ? 'Added to “' + l.name + '”' : 'Removed from “' + l.name + '”'); renderListsSection(); refreshCardButtons(); var s = cb.parentNode.querySelector('small'); if (s) s.textContent = l.books.length + (l.books.length === 1 ? ' book' : ' books'); }
    });
    w.querySelector('[data-vx-new]').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = w.querySelector('#vxNewName').value.trim(); if (!name) { w.querySelector('#vxNewName').focus(); return; }
      var ls = getLists();
      ls.push({ id: uid(), name: name, created: Date.now(), updated: Date.now(), books: [book] });
      if (saveLists(ls)) { toast('Created “' + name + '” and added this book'); renderListsSection(); refreshCardButtons(); listPicker(book); }
    });
  }
  function inAnyList(id) { return getLists().some(function (l) { return l.books.some(function (b) { return String(b.id) === String(id); }); }); }
  function refreshCardButtons() {
    document.querySelectorAll('.book-card').forEach(function (card) {
      var b = card.querySelector('.card[data-id]'); if (!b) return;
      var btn = card.querySelector('.vx-list-btn');
      if (!btn) {
        btn = document.createElement('button'); btn.type = 'button'; btn.className = 'vx-list-btn';
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h11M4 12h11M4 18h7M19 14v6M16 17h6"/></svg>';
        card.appendChild(btn);
      }
      var on = inAnyList(b.dataset.id), t = ((b.querySelector('h3') || {}).textContent || 'this book').trim();
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-label', (on ? 'Change reading lists for ' : 'Add to a reading list: ') + t);
      btn.title = on ? 'In your reading lists' : 'Add to a reading list';
    });
  }
  function openBookById(id) {
    var c = document.querySelector('.card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (c) c.click(); else location.href = 'reader.html?id=' + encodeURIComponent(id);
  }
  function renderListsSection() {
    var sec = $('#readingLists'); if (!sec) return;
    var lists = getLists(), box = sec.querySelector('.vx-lists');
    if (!lists.length) {
      box.innerHTML = '<div class="vx-empty"><p><b>Build your own collections.</b> Tap the list icon on any book cover to start a reading list: weekend reads, books to finish, gifts for a friend.</p></div>';
      return;
    }
    box.innerHTML = lists.map(function (l) {
      var books = l.books.map(function (b) {
        return '<div class="vx-li"><button type="button" class="vx-li-open" data-vx-open="' + esc(b.id) + '" aria-label="Open ' + esc(b.title) + '">' + miniCover(b) + '<span>' + esc(b.title) + '</span></button><button type="button" class="vx-li-rm" data-vx-rm="' + esc(b.id) + '" aria-label="Remove ' + esc(b.title) + ' from ' + esc(l.name) + '">×</button></div>';
      }).join('');
      return '<article class="vx-list" data-vx-id="' + esc(l.id) + '"><header><div><h3>' + esc(l.name) + '</h3><small>' + l.books.length + (l.books.length === 1 ? ' book' : ' books') + '</small></div><div class="vx-list-actions"><button type="button" data-vx-rename>Rename</button><button type="button" data-vx-del>Delete list</button></div></header>' +
        (books ? '<div class="vx-li-row">' + books + '</div>' : '<p class="vx-muted">This list is empty. Use the list icon on a book to add one.</p>') + '</article>';
    }).join('');
  }
  function initLists() {
    var shelf = $('#myShelf'); if (!shelf) return;
    var sec = document.createElement('section');
    sec.id = 'readingLists'; sec.className = 'discovery-section vx-lists-sec'; sec.setAttribute('aria-label', 'Reading Lists');
    sec.innerHTML = '<div class="shelf-heading"><div class="discovery-heading"><span class="eyebrow">Your collections · saved on this device</span><h2>Reading Lists</h2></div><button type="button" class="shelf-manage" data-vx-create>New list</button></div><div class="vx-lists"></div><p class="vx-note">Lists live in this browser only and do not sync to other devices. Clearing your browser data removes them.</p>';
    var saved = $('#savedShelf', shelf);
    if (saved && saved.parentNode === shelf) shelf.insertBefore(sec, saved.nextSibling); else shelf.appendChild(sec);
    var jump = $('.shelf-jump', shelf);
    if (jump) { var a = document.createElement('a'); a.href = '#readingLists'; a.textContent = 'Reading Lists'; jump.appendChild(a); }
    renderListsSection();

    sec.addEventListener('click', function (e) {
      if (e.target.closest('[data-vx-create]')) {
        var w = openSheet('vxCreate', 'New reading list', '<form class="vx-new" data-vx-new><label for="vxNewName">List name</label><div><input id="vxNewName" maxlength="60" placeholder="e.g. Books to finish" autocomplete="off" data-vx-autofocus><button type="submit">Create</button></div></form><p class="vx-note">Saved in this browser only.</p>', 'Reading lists');
        w.querySelector('form').addEventListener('submit', function (ev) { ev.preventDefault(); var n = w.querySelector('input').value.trim(); if (!n) return; var ls = getLists(); ls.push({ id: uid(), name: n, created: Date.now(), updated: Date.now(), books: [] }); if (saveLists(ls)) { closeSheet(); renderListsSection(); toast('Created “' + n + '”'); } });
        return;
      }
      var art = e.target.closest('[data-vx-id]'); if (!art) return;
      var ls = getLists(), l = ls.find(function (x) { return x.id === art.dataset.vxId; }); if (!l) return;
      var open = e.target.closest('[data-vx-open]'), rm = e.target.closest('[data-vx-rm]');
      if (open) { openBookById(open.dataset.vxOpen); return; }
      if (rm) { l.books = l.books.filter(function (b) { return String(b.id) !== rm.dataset.vxRm; }); l.updated = Date.now(); if (saveLists(ls)) { renderListsSection(); refreshCardButtons(); toast('Removed from “' + l.name + '”'); } return; }
      if (e.target.closest('[data-vx-rename]')) {
        var w2 = openSheet('vxRename', 'Rename list', '<form class="vx-new"><label for="vxNewName">List name</label><div><input id="vxNewName" maxlength="60" value="' + esc(l.name) + '" data-vx-autofocus><button type="submit">Save</button></div></form>', 'Reading lists');
        w2.querySelector('form').addEventListener('submit', function (ev) { ev.preventDefault(); var n = w2.querySelector('input').value.trim(); if (!n) return; l.name = n; l.updated = Date.now(); if (saveLists(ls)) { closeSheet(); renderListsSection(); } });
        return;
      }
      if (e.target.closest('[data-vx-del]')) {
        if (!confirm('Delete the list “' + l.name + '”? The books stay in the Library; only this list is removed.')) return;
        if (saveLists(ls.filter(function (x) { return x !== l; }))) { renderListsSection(); refreshCardButtons(); toast('List deleted'); }
      }
    });

    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.vx-list-btn'); if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      var b = bookFromCard(btn.closest('.book-card')); if (b) listPicker(b);
    }, true);
    refreshCardButtons();
    var pending = false;
    new MutationObserver(function () { if (pending) return; pending = true; requestAnimationFrame(function () { pending = false; refreshCardButtons(); }); }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('storage', function (e) { if (e.key === LISTS_KEY) { renderListsSection(); refreshCardButtons(); } });
  }

  /* ---------- Quote Cards (reader) ---------- */
  var TEMPLATES = {
    leather: { name: 'Leather & Gold', bg: ['#2a1810', '#140b07'], ink: '#f3e6c8', accent: '#c9a45c', sub: '#cdb48a', frame: '#c9a45c' },
    ivory: { name: 'Ivory Edition', bg: ['#f6efe0', '#e9dcc3'], ink: '#2b1d14', accent: '#7a2b22', sub: '#6b5643', frame: '#7a2b22' },
    midnight: { name: 'Midnight', bg: ['#16213f', '#0a0f22'], ink: '#eef1fa', accent: '#b9c6e6', sub: '#9aa8c9', frame: '#8796be' },
    emerald: { name: 'Emerald', bg: ['#123a2e', '#08201a'], ink: '#f1ead6', accent: '#d8b86a', sub: '#bcc8b0', frame: '#d8b86a' }
  };
  var markImg = null;
  function loadMark() { if (markImg) return markImg; markImg = new Promise(function (res) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = 'icons/vellora-mark-128.png'; }); return markImg; }
  function wrapLines(ctx, text, maxW) {
    var out = [];
    String(text).split(/\n+/).forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = '';
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; }
        else line = t;
        while (ctx.measureText(line).width > maxW && line.length > 1) { var cut = line.length - 1; while (cut > 1 && ctx.measureText(line.slice(0, cut) + '-').width > maxW) cut--; out.push(line.slice(0, cut) + '-'); line = line.slice(cut); }
      });
      if (line) out.push(line);
    });
    return out;
  }
  function drawCard(canvas, q, tplKey) {
    var T = TEMPLATES[tplKey] || TEMPLATES.leather, W = 1080, H = 1350, ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    var g = ctx.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, T.bg[0]); g.addColorStop(1, T.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W * .5, H * .38, 40, W * .5, H * .38, W * .9); rg.addColorStop(0, 'rgba(255,255,255,0.07)'); rg.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = T.frame; ctx.globalAlpha = .9; ctx.lineWidth = 3; ctx.strokeRect(54, 54, W - 108, H - 108);
    ctx.globalAlpha = .45; ctx.lineWidth = 1.5; ctx.strokeRect(70, 70, W - 140, H - 140); ctx.globalAlpha = 1;
    ctx.fillStyle = T.accent; ctx.font = '600 220px "Cormorant Garamond", Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('“', 120, 330);
    var maxW = W - 260, size = 64, lines, lh;
    var family = '"Cormorant Garamond", Georgia, serif';
    for (; size >= 32; size -= 2) { ctx.font = '500 ' + size + 'px ' + family; lines = wrapLines(ctx, q.text, maxW); lh = size * 1.32; if (lines.length * lh <= 640) break; }
    ctx.font = '500 ' + size + 'px ' + family; ctx.fillStyle = T.ink;
    var y = 360 + Math.max(0, (640 - lines.length * lh) / 2) + size;
    lines.forEach(function (ln) { ctx.fillText(ln, 130, y); y += lh; });
    var fy = H - 300;
    ctx.fillStyle = T.accent; ctx.fillRect(130, fy, 90, 3);
    ctx.fillStyle = T.ink; ctx.font = '600 40px ' + family;
    var title = q.title, tw = maxW;
    while (ctx.measureText(title).width > tw && title.length > 4) title = title.slice(0, -2);
    if (title !== q.title) title = title.replace(/\s+\S*$/, '') + '…';
    ctx.fillText(title, 130, fy + 62);
    ctx.fillStyle = T.sub; ctx.font = '400 30px "Lora", Georgia, serif';
    var by = 'by ' + (q.author || 'Unknown author') + (q.page ? '  ·  page ' + q.page : '');
    while (ctx.measureText(by).width > maxW && by.length > 4) by = by.slice(0, -2);
    ctx.fillText(by, 130, fy + 110);
    if (q.manual) { ctx.font = 'italic 400 24px "Lora", Georgia, serif'; ctx.globalAlpha = .8; ctx.fillText('Typed by a reader. Check the book for the exact wording.', 130, fy + 152); ctx.globalAlpha = 1; }
    return loadMark().then(function (img) {
      var by2 = H - 128;
      if (img) { ctx.save(); ctx.beginPath(); ctx.arc(W - 160, by2 - 14, 30, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(img, W - 190, by2 - 44, 60, 60); ctx.restore(); }
      ctx.fillStyle = T.accent; ctx.textAlign = 'right'; ctx.font = '600 30px "Cormorant Garamond", Georgia, serif';
      ctx.fillText('V E L L O R A', img ? W - 206 : W - 130, by2 - 4);
      ctx.textAlign = 'left';
    });
  }
  function quoteContext() {
    var c = window.VELLORA_QUALITY_CONTEXT || {}, title = String(c.bookTitle || '').trim();
    var ttl = (($('#ttl') || {}).textContent || '').trim(), author = '';
    if (title && ttl.indexOf(title + ' · ') === 0) author = ttl.slice(title.length + 3).trim();
    return { id: c.bookId || new URLSearchParams(location.search).get('id'), title: title, author: author };
  }
  function currentPageNumber() {
    var m = (($('#pl') || {}).textContent || '').match(/\d+/);
    return m ? Number(m[0]) : null;
  }
  function openQuoteSheet(text, page) {
    var ctx = quoteContext();
    if (!ctx.title) { toast('Open a book first to make a quote card.'); return; }
    var manual = !text;
    var w = openSheet('vxQuote', 'Make a quote card',
      '<div class="vx-q"><div class="vx-q-preview"><canvas id="vxCanvas" width="1080" height="1350" role="img" aria-label="Quote card preview"></canvas></div><div class="vx-q-side">' +
      '<label class="vx-lbl" for="vxQText">Quote</label><textarea id="vxQText" maxlength="420" rows="5"' + (manual ? ' data-vx-autofocus placeholder="Type a line from this book exactly as it appears"' : '') + '>' + esc(text || '') + '</textarea>' +
      '<p class="vx-src" id="vxQSrc"></p>' +
      '<fieldset class="vx-tpl"><legend class="vx-lbl">Style</legend>' + Object.keys(TEMPLATES).map(function (k, i) { return '<label><input type="radio" name="vxTpl" value="' + k + '"' + (i === 0 ? ' checked' : '') + '><span class="vx-sw vx-sw-' + k + '"></span>' + esc(TEMPLATES[k].name) + '</label>'; }).join('') + '</fieldset>' +
      '<p class="vx-attr">' + esc(ctx.title) + (ctx.author ? ' · ' + esc(ctx.author) : '') + '</p>' +
      '<div class="vx-q-actions"><button type="button" class="vx-primary" data-vx-dl>Download PNG</button><button type="button" data-vx-share hidden>Share</button><button type="button" data-vx-copy>Copy</button></div>' +
      '<p class="vx-note">Made on your device. Attribution is added automatically and can’t be edited.</p></div></div>', 'Quote cards');
    var canvas = w.querySelector('#vxCanvas'), ta = w.querySelector('#vxQText'), src = w.querySelector('#vxQSrc');
    var origin = text ? String(text) : null, pg = page || null;
    function state() {
      var v = ta.value.trim(), isManual = !origin || v !== origin.trim();
      src.textContent = !v ? 'Select text on a page, or type a line from this book.' : isManual ? (origin ? 'Edited: this card will be labelled as typed by a reader.' : 'Typed by you: this card will be labelled as typed by a reader.') : 'Selected from page ' + (pg || '—') + '.';
      return { text: v, title: ctx.title, author: ctx.author, page: isManual ? null : pg, manual: isManual };
    }
    function tpl() { return (w.querySelector('input[name="vxTpl"]:checked') || {}).value || 'leather'; }
    var drawing = null;
    function redraw() { var q = state(); drawing = drawCard(canvas, q.text ? q : Object.assign({}, q, { text: 'Your quote will appear here.' }), tpl()); return drawing; }
    var fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 40px "Cormorant Garamond"'), document.fonts.load('400 20px "Lora"'), document.fonts.load('italic 400 20px "Lora"')]).catch(function () {}) : Promise.resolve();
    fontsReady.then(redraw);
    redraw();
    var t; ta.addEventListener('input', function () { clearTimeout(t); t = setTimeout(redraw, 120); });
    w.addEventListener('change', function (e) { if (e.target.name === 'vxTpl') redraw(); });
    function blob() { return redraw().then(function () { return new Promise(function (r) { canvas.toBlob(r, 'image/png'); }); }); }
    function fileName() { return ('vellora-quote-' + ctx.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '.png'; }
    function plain() { var q = state(); return '“' + q.text + '”\n— ' + q.title + (q.author ? ', ' + q.author : '') + (q.page ? ' (page ' + q.page + ')' : '') + (q.manual ? ' [typed by a reader]' : '') + '\nRead on VELLORA: ' + location.origin + location.pathname + '?id=' + encodeURIComponent(ctx.id || ''); }
    function needText() { if (state().text) return false; toast('Add a quote first.'); ta.focus(); return true; }
    w.querySelector('[data-vx-dl]').addEventListener('click', function () {
      if (needText()) return;
      blob().then(function (b) { if (!b) { toast('Could not create the image on this device.'); return; } var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fileName(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); toast('Quote card saved'); });
    });
    var shareBtn = w.querySelector('[data-vx-share]');
    try { if (navigator.canShare && navigator.canShare({ files: [new File([new Blob([''], { type: 'image/png' })], 'x.png', { type: 'image/png' })] })) shareBtn.hidden = false; } catch (_) {}
    shareBtn.addEventListener('click', function () {
      if (needText()) return;
      blob().then(function (b) { var f = new File([b], fileName(), { type: 'image/png' }); return navigator.share({ files: [f], text: plain() }); }).catch(function (e) { if (e && e.name !== 'AbortError') toast('Sharing is not available here. Use Download instead.'); });
    });
    w.querySelector('[data-vx-copy]').addEventListener('click', function () {
      if (needText()) return;
      var txt = plain();
      var copyText = function () { return navigator.clipboard ? navigator.clipboard.writeText(txt).then(function () { toast('Quote and attribution copied as text'); }) : Promise.reject(); };
      if (navigator.clipboard && window.ClipboardItem) {
        blob().then(function (b) { return navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); }).then(function () { toast('Image copied'); }).catch(function () { copyText().catch(function () { toast('Copy is blocked in this browser. Use Download.'); }); });
      } else copyText().catch(function () { toast('Copy is blocked in this browser. Use Download.'); });
    });
    state();
  }
  function initReader() {
    var tools = $('#top .rtools'), book = $('#book');
    if (!tools || !book) return;
    window.VELLORA_QUOTE = function (text, page) { openQuoteSheet(String(text || '').slice(0, 420), page || null); };
    var qb = document.createElement('button');
    qb.type = 'button'; qb.id = 'vxQuoteBtn'; qb.className = 'vx-quote-trigger'; qb.innerHTML = '<span class="vx-qi" aria-hidden="true">&#8220;</span><span class="vx-qt">Quote card</span>'; qb.setAttribute('aria-label', 'Make a quote card'); qb.title = 'Make a quote card'; qb.setAttribute('aria-haspopup', 'dialog');
    tools.insertBefore(qb, $('#reportBookProblem') || $('#gear'));
    qb.addEventListener('click', function () { var s = selectionInBook(); openQuoteSheet(s ? s.text : '', s ? s.page : null); });

    var panel = $('#panel');
    if (panel) {
      var lb = document.createElement('button'); lb.type = 'button'; lb.className = 'mi'; lb.id = 'vxReaderList'; lb.textContent = 'Add this book to a reading list';
      panel.appendChild(lb);
      lb.addEventListener('click', function () {
        var c = quoteContext(); if (!c.title || !c.id) { toast('This book is still loading.'); return; }
        var known = null;
        getLists().some(function (l) { return l.books.some(function (b) { if (String(b.id) === String(c.id)) { known = b; return true; } }); });
        listPicker(known || { id: c.id, title: c.title, author: c.author, genre: '', cover: 'manuscript' });
      });
    }

    var pill = document.createElement('button');
    pill.type = 'button'; pill.className = 'vx-sel-pill'; pill.hidden = true; pill.textContent = '“ Quote card';
    document.body.appendChild(pill);
    function selectionInBook() {
      var sel = window.getSelection && window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
      var r = sel.getRangeAt(0), node = r.commonAncestorContainer; node = node.nodeType === 1 ? node : node.parentNode;
      if (!book.contains(node)) return null;
      var text = sel.toString().replace(/\s+/g, ' ').trim(); if (text.length < 3) return null;
      var pg = node.closest && node.closest('.pg[data-n]');
      return { text: text.slice(0, 420), page: pg ? Number(pg.dataset.n) + 1 : currentPageNumber(), rect: r.getBoundingClientRect() };
    }
    var st;
    document.addEventListener('selectionchange', function () {
      clearTimeout(st);
      st = setTimeout(function () {
        var s = selectionInBook();
        if (!s) { pill.hidden = true; return; }
        pill.hidden = false;
        var top = s.rect.top - 48; if (top < 64) top = s.rect.bottom + 12;
        pill.style.top = Math.round(top) + 'px';
        pill.style.left = Math.round(Math.max(12, Math.min(window.innerWidth - 160, s.rect.left + s.rect.width / 2 - 70))) + 'px';
      }, 180);
    });
    pill.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    pill.addEventListener('click', function () { var s = selectionInBook(); pill.hidden = true; if (s) openQuoteSheet(s.text, s.page); });
  }

  /* ---------- My Submissions (device-local) ---------- */
  function getSubs() { var d = read(SUBS_KEY, []); return Array.isArray(d) ? d : []; }
  function fmtDate(ts) { try { return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return ''; } }
  var publishedCache = null;
  function findPublished(subs) {
    var cfg = window.VELLORA_CONFIG || {};
    if (!subs.length || !window.supabase || !cfg.url || !cfg.publishableKey) return Promise.resolve({});
    if (publishedCache) return publishedCache;
    var client = window.supabase.createClient(cfg.url, cfg.publishableKey, { auth: { persistSession: false } });
    publishedCache = client.from('books').select('id,title,author').eq('is_published', true).limit(1000).then(function (r) {
      var map = {}, norm = function (s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); };
      (r.data || []).forEach(function (b) { map[norm(b.title) + '\u0001' + norm(b.author)] = b.id; });
      var out = {}; subs.forEach(function (s) { var id = map[norm(s.title) + '\u0001' + norm(s.author)]; if (id) out[s.id] = id; });
      return out;
    }).catch(function () { publishedCache = null; return {}; });
    return publishedCache;
  }
  function renderSubs() {
    var box = $('#vxSubs'); if (!box) return;
    var subs = getSubs();
    if (!subs.length) { box.hidden = true; return; }
    box.hidden = false;
    var list = box.querySelector('.vx-sub-list');
    var row = function (s, pubId) {
      return '<li><div><b>' + esc(s.title) + '</b><small>' + esc(s.author) + (s.genre ? ' · ' + esc(s.genre) : '') + ' · ' + (s.method === 'pdf' ? 'Original PDF' : 'Written chapters') + ' · sent ' + esc(fmtDate(s.at)) + '</small></div>' +
        (pubId ? '<a class="vx-badge vx-badge-pub" href="reader.html?id=' + encodeURIComponent(pubId) + '">Published · Read</a>' : '<span class="vx-badge">Sent for review</span>') + '</li>';
    };
    list.innerHTML = subs.map(function (s) { return row(s, null); }).join('');
    findPublished(subs).then(function (m) { list.innerHTML = subs.map(function (s) { return row(s, m[s.id]); }).join(''); });
  }
  function initSubmit() {
    var landing = $('#asLanding'); if (!landing || !$('#submissionForm')) return;
    var sec = document.createElement('section');
    sec.id = 'vxSubs'; sec.className = 'vx-subs'; sec.hidden = true; sec.setAttribute('aria-labelledby', 'vxSubsT');
    sec.innerHTML = '<div class="vx-subs-head"><div><small>On this device</small><h2 id="vxSubsT">Your submissions</h2></div></div><ul class="vx-sub-list"></ul>' +
      '<p class="vx-note">This is a record kept in this browser of manuscripts you sent from it. Editors’ review decisions are not shown here yet. A book shows as <b>Published</b> once it appears in the public Library. Clearing browser data removes this record but never your submission.</p>';
    landing.appendChild(sec);
    renderSubs();
    window.addEventListener('vellora:submitted', function (e) {
      var d = e.detail || {}; if (!d.title) return;
      var subs = getSubs(); subs.unshift({ id: uid(), title: String(d.title).slice(0, 200), author: String(d.author || '').slice(0, 120), genre: String(d.genre || '').slice(0, 60), method: d.method === 'pdf' ? 'pdf' : 'chapters', at: Date.now() });
      write(SUBS_KEY, subs.slice(0, 50)); publishedCache = null; renderSubs();
    });
  }

  /* ---------- Today's reading card (home) ----------
     Reads only what this browser already records: reading-analytics.js time per day and per
     book, and the reader's saved page progress. Nothing new is stored or sent. */
  var RA_KEY = 'vellora.reading-analytics.v1';
  function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtMin(ms) { var m = Math.floor(Math.max(0, ms) / 60000), h = Math.floor(m / 60); return h ? h + 'h ' + (m % 60) + 'm' : m + 'm'; }
  function todayStats() {
    var ra = read(RA_KEY, null) || {}, days = ra.days || {}, books = ra.books || {}, now = new Date();
    var week = [], i, d;
    for (i = 6; i >= 0; i--) { d = new Date(now); d.setDate(now.getDate() - i); week.push({ d: d, ms: Number(days[dayKey(d)]) || 0 }); }
    var MIN = 60000, streak = 0, start = (Number(days[dayKey(now)]) || 0) >= MIN ? 0 : 1;
    for (i = start; i < 3650; i++) { d = new Date(now); d.setDate(now.getDate() - i); if ((Number(days[dayKey(d)]) || 0) >= MIN) streak++; else break; }
    var recent = read('vellora.recent', []), cur = null;
    var ids = Object.keys(books).sort(function (a, b) { return String(books[b].lastReadAt || '').localeCompare(String(books[a].lastReadAt || '')); });
    (Array.isArray(recent) ? recent : []).concat(ids).some(function (id) {
      var p = read('vellora.progress.' + id, null); if (!p) return false;
      var page = Math.max(1, Number(p.page) || 1), total = Math.max(1, Number(p.totalPages) || Number(p.total) || 1), raw = Number(p.percent);
      var pct = Math.round(Number.isFinite(raw) && raw > 0 ? raw : page / total * 100);
      if (!(pct > 0 && pct < 100)) return false;
      cur = { id: String(id), pct: Math.min(99, pct), page: page, total: total, ms: Number((books[id] || {}).totalMs) || 0, title: (books[id] || {}).title || '' };
      return true;
    });
    return { today: week[6].ms, weekMs: week.reduce(function (a, x) { return a + x.ms; }, 0), week: week, streak: streak, readToday: start === 0, cur: cur };
  }
  var todayHtml = '';
  function renderToday() {
    var host = $('#vxToday'); if (!host) return;
    var s = todayStats(), peak = Math.max(60000, Math.max.apply(null, s.week.map(function (x) { return x.ms; })));
    var names = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    var bars = s.week.map(function (x, i) {
      var h = x.ms ? Math.max(8, Math.round(x.ms / peak * 100)) : 0;
      return '<li' + (i === 6 ? ' class="is-today"' : '') + '><i style="height:' + h + '%"></i><span aria-hidden="true">' + names[x.d.getDay()] + '</span><b class="vx-sr">' + esc(x.d.toLocaleDateString(undefined, { weekday: 'long' })) + ': ' + fmtMin(x.ms) + '</b></li>';
    }).join('');
    var streakNote = s.streak ? (s.readToday ? 'Kept today' : 'Read today to keep it') : 'Read a minute to start one';
    var book;
    if (s.cur) {
      var c = s.cur, card = document.querySelector('.card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(c.id) : c.id) + '"]');
      var title = c.title || (card && (card.querySelector('h3') || {}).textContent) || 'Your current book';
      var cv = card && card.querySelector('.cover');
      var left = c.pct >= 5 && c.ms >= 120000 ? Math.max(1, Math.round(c.ms * (100 - c.pct) / c.pct / 60000)) : 0;
      var leftTxt = left ? (left >= 60 ? 'about ' + Math.floor(left / 60) + 'h ' + (left % 60) + 'm left at your pace' : 'about ' + left + ' min left at your pace') : 'page ' + c.page + ' of ' + c.total;
      book = '<div class="vx-td-book">' + (cv ? '<span class="vx-td-cover" aria-hidden="true">' + cv.outerHTML + '</span>' : '') +
        '<div class="vx-td-bk"><small>Now reading</small><b>' + esc(title) + '</b><span class="vx-td-bar" aria-hidden="true"><i style="width:' + c.pct + '%"></i></span><em>' + c.pct + '% · ' + esc(leftTxt) + '</em></div>' +
        '<a class="vx-td-go" href="reader.html?id=' + encodeURIComponent(c.id) + '" aria-label="Continue reading ' + esc(title) + '">Continue</a></div>';
    } else {
      book = '<div class="vx-td-book vx-td-none"><div class="vx-td-bk"><small>Now reading</small><b>Nothing open yet</b><em>Open any book and your progress shows here.</em></div><a class="vx-td-go" href="#library">Browse</a></div>';
    }
    var html = '<div class="vx-td-head"><div><small>Your reading · on this device</small><h2>Today’s reading</h2></div><time>' + esc(new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })) + '</time></div>' +
      '<div class="vx-td-grid">' +
      '<div class="vx-td-tile vx-td-main"><span>Today</span><strong>' + fmtMin(s.today) + '</strong><ol class="vx-td-week" aria-label="Reading time, last 7 days">' + bars + '</ol></div>' +
      '<div class="vx-td-tile"><span>Streak</span><strong>' + s.streak + '<small>' + (s.streak === 1 ? ' day' : ' days') + '</small></strong><em>' + streakNote + '</em></div>' +
      '<div class="vx-td-tile"><span>This week</span><strong>' + fmtMin(s.weekMs) + '</strong><em>Last 7 days</em></div>' +
      book + '</div>';
    if (html === todayHtml) return;
    todayHtml = html; host.innerHTML = html;
  }
  function initToday() {
    var discover = $('#discover'), lib = $('#library'); if (!discover || !lib) return;
    var sec = document.createElement('section');
    sec.id = 'vxToday'; sec.className = 'vx-today'; sec.setAttribute('aria-label', 'Today’s reading');
    discover.parentNode.insertBefore(sec, discover.nextSibling);
    renderToday();
    var t = null, soon = function () { clearTimeout(t); t = setTimeout(renderToday, 250); };
    window.addEventListener('storage', function (e) { if (!e.key || e.key === RA_KEY || e.key === 'vellora.recent' || e.key.indexOf('vellora.progress.') === 0) soon(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') soon(); });
    window.addEventListener('pageshow', soon);
    setInterval(function () { if (document.visibilityState === 'visible') renderToday(); }, 60000);
    new MutationObserver(soon).observe(lib, { childList: true, subtree: true });
  }

  function init() { initLists(); initToday(); initReader(); initSubmit(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
