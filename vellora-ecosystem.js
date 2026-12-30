/* VELLORA 3.0 — reader & creator ecosystem.
   Reading lists and private submission tracking codes stay in this browser.
   Submission status and public author feedback are retrieved through the restricted
   submission_status RPC; the reader engine is not modified. */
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
    setTimeout(function () { wrap.classList.add('show'); var f = wrap.querySelector('[data-vx-autofocus]') || wrap.querySelector('.vx-sheet button,.vx-sheet input,.vx-sheet textarea'); if (f) f.focus(); }, 16);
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
    /* re-add list buttons whenever the library re-renders its cards. A timer, not
       requestAnimationFrame: a paused frame (background tab, dialog) must never block later updates. */
    var pending = null;
    new MutationObserver(function () {
      if (pending) return;
      pending = setTimeout(function () { pending = null; refreshCardButtons(); }, 60);
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('storage', function (e) { if (e.key === LISTS_KEY) { renderListsSection(); refreshCardButtons(); } });
  }

  /* ---------- Quote Cards (reader) ---------- */
  var TEMPLATES = {
    leather: { name: 'Leather & Gold', bg: ['#2a1810', '#140b07'], ink: '#f3e6c8', accent: '#c9a45c', sub: '#cdb48a', frame: '#c9a45c' },
    ivory: { name: 'Ivory Edition', bg: ['#f6efe0', '#e9dcc3'], ink: '#2b1d14', accent: '#7a2b22', sub: '#6b5643', frame: '#7a2b22', light: true },
    midnight: { name: 'Midnight', bg: ['#16213f', '#0a0f22'], ink: '#eef1fa', accent: '#b9c6e6', sub: '#9aa8c9', frame: '#8796be' },
    emerald: { name: 'Emerald', bg: ['#123a2e', '#08201a'], ink: '#f1ead6', accent: '#d8b86a', sub: '#bcc8b0', frame: '#d8b86a' },
    spotlight: { name: 'Featured Gold', bg: ['#21170e', '#0a0705'], ink: '#f6ead0', accent: '#e2c27e', sub: '#cbb489', frame: '#e2c27e', spot: true }
  };
  var SIZE_KEY = 'vellora.quote.size';
  function savedSize() { try { return localStorage.getItem(SIZE_KEY) === 'story' ? 'story' : 'post'; } catch (_) { return 'post'; } }
  /* A soft beam of light from the top centre, with a few motes of dust (the "Featured Gold" look). */
  function spotLight(ctx, W, H, top) {
    ctx.save();
    var beam = ctx.createLinearGradient(0, top, 0, H * .78);
    beam.addColorStop(0, 'rgba(255,228,170,.20)'); beam.addColorStop(1, 'rgba(255,228,170,0)');
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(W * .44, top); ctx.lineTo(W * .56, top); ctx.lineTo(W * .86, H * .78); ctx.lineTo(W * .14, H * .78); ctx.closePath(); ctx.fill();
    var pool = ctx.createRadialGradient(W / 2, H * .5, 20, W / 2, H * .5, W * .62);
    pool.addColorStop(0, 'rgba(226,194,126,.10)'); pool.addColorStop(1, 'rgba(226,194,126,0)');
    ctx.fillStyle = pool; ctx.fillRect(0, 0, W, H);
    var s = 11; for (var i = 0; i < 26; i++) { s = (s * 16807) % 2147483647; var x = W * .2 + (s % 1000) / 1000 * W * .6; s = (s * 16807) % 2147483647; var y = top + 80 + (s % 1000) / 1000 * H * .6; ctx.globalAlpha = .18 + (i % 5) * .08; ctx.fillStyle = '#f6e3b4'; ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  /* A round gold seal: the VELLORA mark in the middle, words set around the ring. */
  function seal(ctx, cx, cy, r, T, img, words) {
    ctx.save();
    ctx.fillStyle = T.light ? 'rgba(255,252,244,.75)' : 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = T.accent; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.globalAlpha = .55; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, r * .62, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = T.accent; ctx.font = '700 ' + Math.round(r * .2) + 'px "DM Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var chars = words.split(''), step = Math.PI * 2 / chars.length;
    chars.forEach(function (ch, i) { var a = -Math.PI / 2 + i * step; ctx.save(); ctx.translate(cx + Math.cos(a) * r * .8, cy + Math.sin(a) * r * .8); ctx.rotate(a + Math.PI / 2); ctx.fillText(ch, 0, 0); ctx.restore(); });
    if (img) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * .5, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(img, cx - r * .5, cy - r * .5, r, r); ctx.restore(); }
    else { ctx.font = '600 ' + Math.round(r * .6) + 'px "Cormorant Garamond", Georgia, serif'; ctx.fillText('V', cx, cy + 2); }
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.restore();
  }
  /* Instagram Story size (1080 x 1920). Everything important stays inside the area that the
     Story's own name bar (top) and reply bar (bottom) never cover. */
  function drawStory(canvas, q, T, live) {
    var W = 1080, H = 1920, ctx = canvas.getContext('2d'), serif = '"Cormorant Garamond", Georgia, serif';
    canvas.width = W; canvas.height = H;
    var g = ctx.createLinearGradient(0, 0, W * .35, H); g.addColorStop(0, T.bg[0]); g.addColorStop(1, T.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W / 2, H * .42, 60, W / 2, H * .42, W * 1.05); rg.addColorStop(0, 'rgba(255,255,255,0.07)'); rg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    if (T.spot) spotLight(ctx, W, H, 0);
    ctx.strokeStyle = T.frame; ctx.globalAlpha = .9; ctx.lineWidth = 3; ctx.strokeRect(56, 56, W - 112, H - 112);
    ctx.globalAlpha = .45; ctx.lineWidth = 1.5; ctx.strokeRect(74, 74, W - 148, H - 148); ctx.globalAlpha = 1;
    return loadMark().then(function (img) {
      if (live && !live()) return;
      seal(ctx, W / 2, 360, 82, T, img, 'A LINE FROM VELLORA · A LINE FROM VELLORA · ');
      ctx.textAlign = 'center';
      ctx.fillStyle = T.accent; ctx.font = '600 150px ' + serif; ctx.fillText('“', W / 2, 640);
      var maxW = 840, size = 76, lines, lh, box = 640;
      for (; size >= 36; size -= 2) { ctx.font = 'italic 500 ' + size + 'px ' + serif; lines = wrapLines(ctx, q.text, maxW); lh = size * 1.3; if (lines.length * lh <= box) break; }
      ctx.font = 'italic 500 ' + size + 'px ' + serif; ctx.fillStyle = T.ink;
      var y = 640 + Math.max(0, (box - lines.length * lh) / 2) + size * .9;
      lines.forEach(function (ln) { ctx.fillText(ln, W / 2, y); y += lh; });
      var fy = 1318;
      ctx.fillStyle = T.accent; ctx.fillRect(W / 2 - 45, fy, 90, 3);
      ctx.fillStyle = T.ink; ctx.font = '600 52px ' + serif;
      var title = q.title, tw = 860;
      while (ctx.measureText(title).width > tw && title.length > 4) title = title.slice(0, -2);
      if (title !== q.title) title = title.replace(/\s+\S*$/, '') + '…';
      ctx.fillText(title, W / 2, fy + 78);
      ctx.fillStyle = T.sub; ctx.font = '400 32px "Lora", Georgia, serif';
      var by = 'by ' + (q.author || 'Unknown author') + (q.page ? '  ·  page ' + q.page : '');
      while (ctx.measureText(by).width > tw && by.length > 4) by = by.slice(0, -2);
      ctx.fillText(by, W / 2, fy + 132);
      if (q.manual) { ctx.font = 'italic 400 25px "Lora", Georgia, serif'; ctx.globalAlpha = .8; ctx.fillText('Typed by a reader. Check the book for the exact wording.', W / 2, fy + 178); ctx.globalAlpha = 1; }
      // the invitation, inside the safe area above the reply bar
      var py = 1556, pw = 520, ph = 84;
      ctx.strokeStyle = T.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(W / 2 - pw / 2, py, pw, ph, ph / 2); else ctx.rect(W / 2 - pw / 2, py, pw, ph);
      ctx.stroke();
      ctx.fillStyle = T.accent; ctx.font = '600 36px ' + serif; ctx.fillText('Read it on  V E L L O R A', W / 2, py + 54);
      ctx.fillStyle = T.sub; ctx.font = '400 26px "Lora", Georgia, serif'; ctx.fillText((location.host + location.pathname.replace(/[^/]*$/, '')).replace(/\/$/, ''), W / 2, py + 136);
      ctx.textAlign = 'left';
    });
  }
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
  function drawCard(canvas, q, tplKey, size) {
    var gen = canvas._vxGen = (canvas._vxGen || 0) + 1, live = function () { return canvas._vxGen === gen; };
    var T = TEMPLATES[tplKey] || TEMPLATES.leather;
    if (size === 'story') return drawStory(canvas, q, T, live);
    var W = 1080, H = 1350, ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    var g = ctx.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, T.bg[0]); g.addColorStop(1, T.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W * .5, H * .38, 40, W * .5, H * .38, W * .9); rg.addColorStop(0, 'rgba(255,255,255,0.07)'); rg.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    if (T.spot) spotLight(ctx, W, H, 0);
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
      if (!live()) return;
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
      '<fieldset class="vx-tpl vx-size"><legend class="vx-lbl">Size</legend>' +
        '<label><input type="radio" name="vxSize" value="post"' + (savedSize() === 'post' ? ' checked' : '') + '><span class="vx-sz vx-sz-post" aria-hidden="true"></span>Post · 4:5</label>' +
        '<label><input type="radio" name="vxSize" value="story"' + (savedSize() === 'story' ? ' checked' : '') + '><span class="vx-sz vx-sz-story" aria-hidden="true"></span>Story · 9:16</label></fieldset>' +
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
    function size() { return (w.querySelector('input[name="vxSize"]:checked') || {}).value === 'story' ? 'story' : 'post'; }
    var drawing = null;
    function redraw() { var q = state(), sz = size(); canvas.classList.toggle('vx-story', sz === 'story'); drawing = drawCard(canvas, q.text ? q : Object.assign({}, q, { text: 'Your quote will appear here.' }), tpl(), sz); return drawing; }
    var fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 40px "Cormorant Garamond"'), document.fonts.load('400 20px "Lora"'), document.fonts.load('italic 400 20px "Lora"')]).catch(function () {}) : Promise.resolve();
    fontsReady.then(redraw);
    redraw();
    var t; ta.addEventListener('input', function () { clearTimeout(t); t = setTimeout(redraw, 120); });
    w.addEventListener('change', function (e) {
      if (e.target.name === 'vxSize') { try { localStorage.setItem(SIZE_KEY, size()); } catch (_) {} }
      if (e.target.name === 'vxTpl' || e.target.name === 'vxSize') redraw();
    });
    function blob() { return redraw().then(function () { return new Promise(function (r) { canvas.toBlob(r, 'image/png'); }); }); }
    function fileName() { return ('vellora-quote-' + ctx.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + (size() === 'story' ? '-story' : '') + '.png'; }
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

    /* Escape closes the reader's open panels, topmost first (keyboard accessibility) */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented || $('.vx-sheet-wrap')) return;
      var cp = $('#contentsPanel'), rs = $('#reviewSheet'), gear = $('#gear');
      if (cp && cp.classList.contains('show') && $('#contentsClose')) { $('#contentsClose').click(); return; }
      if (rs && !rs.hidden && $('#reviewClose')) { $('#reviewClose').click(); return; }
      if (gear && gear.getAttribute('aria-expanded') === 'true') { gear.click(); gear.focus(); }
    });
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
    var st, coarse = window.matchMedia('(pointer: coarse)');
    document.addEventListener('selectionchange', function () {
      clearTimeout(st);
      st = setTimeout(function () {
        var s = selectionInBook();
        if (!s) { pill.hidden = true; return; }
        pill.hidden = false;
        if (coarse.matches) {
          // Phones put their own Copy / Share menu right next to the selection, so the button
          // docks at the bottom of the screen (above the page controls), or at the top when the
          // selection itself is down there.
          pill.classList.add('vx-dock'); pill.textContent = '“ Make a quote card';
          var nav = $('#nav'), nr = nav && nav.offsetParent !== null ? nav.getBoundingClientRect() : null;
          var floor = nr && nr.top > window.innerHeight * .5 ? nr.top : window.innerHeight;
          var bottomY = floor - 14 - 46, head = $('#top'), hr = head ? head.getBoundingClientRect() : null;
          var topY = Math.max(12, (hr && hr.bottom > 0 ? hr.bottom : 0) + 12);
          pill.style.left = ''; pill.style.top = Math.round(s.rect.bottom > bottomY - 24 ? topY : bottomY) + 'px';
          return;
        }
        pill.classList.remove('vx-dock'); pill.textContent = '“ Quote card';
        var top = s.rect.top - 48; if (top < 64) top = s.rect.bottom + 12;
        pill.style.top = Math.round(top) + 'px';
        pill.style.left = Math.round(Math.max(12, Math.min(window.innerWidth - 160, s.rect.left + s.rect.width / 2 - 70))) + 'px';
      }, 180);
    });
    pill.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    pill.addEventListener('click', function () { var s = selectionInBook(); pill.hidden = true; if (s) openQuoteSheet(s.text, s.page); });
  }

  /* one read-only public client for this file (avoids several auth clients per page) */
  var _pub = null;
  function publicClient() {
    var cfg = window.VELLORA_CONFIG || {};
    if (_pub) return _pub;
    if (!window.supabase || !cfg.url || !cfg.publishableKey) return null;
    _pub = window.supabase.createClient(cfg.url, cfg.publishableKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'vellora-eco-readonly' } });
    return _pub;
  }

  /* ---------- My Submissions (private tracking code + public status) ---------- */
  function getSubs() { var d = read(SUBS_KEY, []); return Array.isArray(d) ? d : []; }
  function fmtDate(ts) { try { return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return ''; } }
  var publishedCache = null, statusRequest = 0;
  function findPublished(subs) {
    var legacy = subs;
    var cfg = window.VELLORA_CONFIG || {};
    if (!legacy.length || !window.supabase || !cfg.url || !cfg.publishableKey) return Promise.resolve({});
    if (publishedCache) return publishedCache;
    var client = publicClient(); if (!client) return Promise.resolve({});
    publishedCache = client.from('books').select('id,title,author').eq('is_published', true).limit(1000).then(function (r) {
      var map = {}, norm = function (s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); };
      (r.data || []).forEach(function (b) { map[norm(b.title) + '\\u0001' + norm(b.author)] = b.id; });
      var out = {}; legacy.forEach(function (s) { var id = map[norm(s.title) + '\\u0001' + norm(s.author)]; if (id) out[s.id] = id; });
      return out;
    }).catch(function () { publishedCache = null; return {}; });
    return publishedCache;
  }
  function readSubmissionStatuses(subs) {
    var client = publicClient();
    if (!client) return Promise.resolve({});
    var tracked = subs.filter(function (s) { return !!s.trackingCode; });
    return Promise.all(tracked.map(function (s) {
      return client.rpc('submission_status', { code: s.trackingCode }).then(function (r) {
        if (r.error) throw r.error;
        var row = Array.isArray(r.data) ? r.data[0] : r.data;
        return [s.id, row || null];
      }).catch(function () { return [s.id, null]; });
    })).then(function (pairs) { var out = {}; pairs.forEach(function (p) { out[p[0]] = p[1]; }); return out; });
  }
  function statusLabel(row) {
    if (!row) return 'Status unavailable · retry later';
    var s = String(row.status || '').toLowerCase();
    if (s === 'approved' || s === 'published') return 'Approved';
    if (s === 'rejected') return 'Decision received';
    if (s === 'pending' || s === 'in_review') return 'Under review';
    return s ? s.replace(/[_-]/g, ' ') : 'Under review';
  }
  function renderSubs() {
    var box = $('#vxSubs'); if (!box) return;
    var subs = getSubs();
    box.hidden = false; /* the tracking-code form must show even on a device with no saved submissions */
    var list = box.querySelector('.vx-sub-list'), version = ++statusRequest;
    list.hidden = !subs.length;
    if (!subs.length) { list.innerHTML = ''; return; }
    function row(s, pubId, statusRow) {
      var state = statusRow ? statusLabel(statusRow) : (pubId ? 'Published' : (s.trackingCode ? 'Checking status…' : 'Sent for review'));
      var feedback = statusRow && statusRow.author_feedback ? '<p class="vx-author-feedback"><b>Editor feedback:</b> ' + esc(statusRow.author_feedback) + '</p>' : '';
      var approved = statusRow && ['approved', 'published'].indexOf(String(statusRow.status || '').toLowerCase()) !== -1;
      var action = pubId && (!statusRow || approved) ? '<a class="vx-badge vx-badge-pub" href="reader.html?id=' + encodeURIComponent(pubId) + '">Published · Read</a>' :
        '<span class="vx-badge">' + esc(state) + '</span>';
      var code = s.trackingCode ? '<div class="vx-tracking"><small>Private tracking code</small><code>' + esc(s.trackingCode) + '</code><button type="button" data-vx-copy="' + esc(s.trackingCode) + '">Copy</button></div>' : '';
      return '<li><div><b>' + esc(s.title) + '</b><small>' + esc(s.author) + (s.genre ? ' · ' + esc(s.genre) : '') + ' · ' + (s.method === 'pdf' ? 'Original PDF' : 'Written chapters') + ' · sent ' + esc(fmtDate(s.at)) + '</small>' + code + feedback + '</div>' + action + '</li>';
    }
    list.innerHTML = subs.map(function (s) { return row(s, null, null); }).join('');
    Promise.all([findPublished(subs), readSubmissionStatuses(subs)]).then(function (results) {
      if (version !== statusRequest || !document.contains(list)) return;
      var published = results[0], statuses = results[1];
      list.innerHTML = subs.map(function (s) {
        var statusRow = statuses[s.id], pubId = published[s.id];
        return row(s, pubId, statusRow);
      }).join('');
    });
  }
  function initSubmit() {
    var landing = $('#asLanding'); if (!landing || !$('#submissionForm')) return;
    var sec = document.createElement('section');
    sec.id = 'vxSubs'; sec.className = 'vx-subs'; sec.hidden = true; sec.setAttribute('aria-labelledby', 'vxSubsT');
    sec.innerHTML = '<div class="vx-subs-head"><div><small>Private author tracking</small><h2 id="vxSubsT">Your submissions</h2></div></div><form class="vx-track-lookup" id="vxTrackLookup"><label for="vxTrackCode">Have a tracking code?</label><div><input id="vxTrackCode" name="code" autocomplete="off" spellcheck="false" minlength="16" maxlength="256" placeholder="Paste your private tracking code" required><button type="submit">Check status</button></div><p role="status" aria-live="polite"></p></form><ul class="vx-sub-list"></ul>' +
      '<p class="vx-note">Your tracking codes are saved in this browser. Keep a copy somewhere safe to check a submission from another device. Editor feedback shown here is the public author-facing note; private editorial notes are never displayed.</p>';
    landing.appendChild(sec);
    renderSubs();
    /* look up a submission by its private tracking code (works on any device) */
    sec.querySelector('#vxTrackLookup').addEventListener('submit', function (e) {
      e.preventDefault();
      var form = e.currentTarget, code = String(form.elements.code.value || '').trim(), note = form.querySelector('[role=status]'), client = publicClient();
      if (!client) { note.textContent = 'The submission status service is unavailable. Try again later.'; return; }
      var submit = form.querySelector('button[type=submit]'); submit.disabled = true; note.textContent = 'Checking your private code…';
      client.rpc('submission_status', { code: code }).then(function (r) {
        if (r.error) throw r.error;
        var row = Array.isArray(r.data) ? r.data[0] : r.data;
        if (!row) { note.textContent = 'No submission matches that code. Check it and try again.'; return; }
        var subs = getSubs();
        if (!subs.some(function (s) { return s.trackingCode === code; })) {
          subs.unshift({ id: uid(), title: row.title, author: '', genre: '', method: 'chapters', trackingCode: code, at: row.submitted_at ? new Date(row.submitted_at).getTime() : Date.now() });
          write(SUBS_KEY, subs.slice(0, 50));
        }
        note.textContent = 'Submission found. Current status: ' + statusLabel(row) + '.';
        form.reset(); renderSubs();
      }).catch(function () { note.textContent = 'Could not check this code right now. Please try again later.'; })
        .finally(function () { submit.disabled = false; });
    });
    sec.addEventListener('click', function (e) {
      var b = e.target.closest('[data-vx-copy]'); if (!b) return;
      var code = b.dataset.vxCopy;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { toast('Tracking code copied'); }).catch(function () { toast('Copy was blocked by your browser'); });
      else { var input = document.createElement('textarea'); input.value = code; input.style.position = 'fixed'; input.style.opacity = '0'; document.body.appendChild(input); input.select(); try { document.execCommand('copy'); toast('Tracking code copied'); } catch (_) { toast('Copy was blocked by your browser'); } input.remove(); }
    });
    window.addEventListener('vellora:submitted', function (e) {
      var d = e.detail || {}; if (!d.title || !d.trackingCode) return;
      var subs = getSubs(); subs.unshift({ id: uid(), title: String(d.title).slice(0, 200), author: String(d.author || '').slice(0, 120), genre: String(d.genre || '').slice(0, 60), method: d.method === 'pdf' ? 'pdf' : 'chapters', trackingCode: String(d.trackingCode), at: Date.now() });
      if (write(SUBS_KEY, subs.slice(0, 50))) { publishedCache = null; renderSubs(); }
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
    /* one streak everywhere: the badge streak (10 minutes a day) when it is available */
    var VBI = null; try { VBI = window.VelloraBadges && window.VelloraBadges.info ? window.VelloraBadges.info() : null; } catch (_) {}
    if (VBI) { var moreMin = Math.max(0, VBI.needMin - VBI.todayMin); s.streak = VBI.streak; streakNote = moreMin ? (VBI.streak ? 'Read ' + moreMin + ' more min today' : 'Read ' + VBI.needMin + ' min to start one') : 'Kept today ✓'; }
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
    window.addEventListener('vellora:badges', soon);
    new MutationObserver(soon).observe(lib, { childList: true, subtree: true });
  }

  /* ---------- Notification centre (home) ----------
     Every item is real and kept on this device:
     - pushes this device received (saved by sw.js in IndexedDB "vellora-inbox")
     - books published in the public Library since this device started following (max 30 days)
     - an optional reminder for the book you are reading, or a streak about to lapse
     Turning push off unsubscribes this browser only; the server is not changed. */
  var READ_KEY = 'vellora.notif.read', SINCE_KEY = 'vellora.notif.since', REMIND_KEY = 'vellora.notif.reminders';
  var notifItems = [], booksCache = null, booksAt = 0;
  function readSet() { var a = read(READ_KEY, []); return Array.isArray(a) ? a : []; }
  function markRead(ids) { var s = readSet(); ids.forEach(function (id) { if (s.indexOf(id) < 0) s.push(id); }); write(READ_KEY, s.slice(-400)); }
  function ago(ts) {
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 60) return 'Just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 172800) return 'Yesterday'; if (s < 604800) return Math.floor(s / 86400) + ' days ago';
    return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
  function inboxAll() {
    return new Promise(function (ok) {
      if (!window.indexedDB) return ok([]);
      var r; try { r = indexedDB.open('vellora-inbox', 1); } catch (_) { return ok([]); }
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('items')) r.result.createObjectStore('items', { keyPath: 'id' }); };
      r.onerror = function () { ok([]); };
      r.onsuccess = function () { try { var db = r.result, q = db.transaction('items', 'readonly').objectStore('items').getAll(); q.onsuccess = function () { db.close(); ok(q.result || []); }; q.onerror = function () { db.close(); ok([]); }; } catch (_) { ok([]); } };
    });
  }
  function newBooks() {
    var since = Number(read(SINCE_KEY, 0));
    if (!since) { since = Date.now() - 7 * 86400000; write(SINCE_KEY, since); }
    var from = Math.max(since, Date.now() - 30 * 86400000);
    var c = publicClient(); if (!c) return Promise.resolve([]);
    if (booksCache && Date.now() - booksAt < 10 * 60000) return Promise.resolve(filter(booksCache));
    return c.from('books').select('id,title,author,genre,cover_url,published_at,created_at').eq('is_published', true).order('published_at', { ascending: false, nullsFirst: false }).limit(15)
      .then(function (r) { if (r.error) throw r.error; booksCache = r.data || []; booksAt = Date.now(); return filter(booksCache); })
      .catch(function () { return []; });
    function filter(list) { return list.filter(function (b) { var t = Date.parse(b.published_at || b.created_at || ''); return t && t > from; }); }
  }
  /* the device's own clock for every reminder, nudge and group label */

  function localParts(t) { var o = {}; new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).forEach(function (p) { o[p.type] = p.value; }); return o; }
  function localKey(t) { var p = localParts(t); return p.year + '-' + p.month + '-' + p.day; }
  function localHour() { return +localParts(Date.now()).hour; }
  function localAt(key, h) { var a = key.split('-'); return new Date(+a[0], +a[1] - 1, +a[2], h).getTime(); }
  function shiftKey(k, n) { var d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function notLater(t) { return Math.min(Date.now(), t); }
  /* reader's choices: which kinds appear, and quiet hours (10 PM to 7 AM) */
  var PREF_KEY = 'vellora.notif.prefs', DISMISS_KEY = 'vellora.notif.dismissed';
  var PREFS = [['books', 'New books', 'New stories added to the Library.'], ['remind', 'Reading reminders', 'A nudge when you haven’t opened your current book for a day.'], ['streak', 'Streak nudges', 'An evening reminder when today’s 10 minutes aren’t done yet.'], ['badges', 'Badges & clues', 'Badges you earn, the daily mystery clue, and badges you’re close to.'], ['recap', 'Weekly recap', 'Every Sunday evening: your minutes, stories and badges.'], ['quiet', 'Quiet hours', 'No nudges between 10 PM and 7 AM.']];
  function prefs() {
    var d = { books: true, remind: read(REMIND_KEY, true) !== false, streak: true, badges: true, recap: true, quiet: true }, p = read(PREF_KEY, null);
    if (p && typeof p === 'object') Object.keys(d).forEach(function (k) { if (typeof p[k] === 'boolean') d[k] = p[k]; });
    return d;
  }
  function quietNow() { var h = localHour(); return prefs().quiet && (h >= 22 || h < 7); }
  function dismissedSet() { var a = read(DISMISS_KEY, []); return Array.isArray(a) ? a : []; }
  function dismiss(ids) { var s = dismissedSet(); ids.forEach(function (id) { if (s.indexOf(id) < 0) s.push(id); }); write(DISMISS_KEY, s.slice(-400)); }
  var CAT = { push: 'books', book: 'books', remind: 'remind', streak: 'remind', recap: 'remind', badge: 'badges', clue: 'badges', near: 'badges' };
  var PREF_OF = { push: 'books', book: 'books', remind: 'remind', streak: 'streak', recap: 'recap', badge: 'badges', clue: 'badges', near: 'badges' };
  var TABS = [['all', 'All'], ['books', 'New books'], ['remind', 'Reminders'], ['badges', 'Badges']];
  var ntTab = 'all';
  function reminderItems() {
    var out = [], s = todayStats(), ra = read(RA_KEY, null) || {}, today = localKey(Date.now());
    if (s.cur && !quietNow()) {
      var last = Date.parse(((ra.books || {})[s.cur.id] || {}).lastReadAt || '') || 0;
      if (last && Date.now() - last > 86400000) {
        var title = ((ra.books || {})[s.cur.id] || {}).title || 'your book';
        var left = s.cur.pct >= 5 && s.cur.ms >= 120000 ? Math.max(1, Math.round(s.cur.ms * (100 - s.cur.pct) / s.cur.pct / 60000)) : 0;
        out.push({ id: 'remind-' + s.cur.id + '-' + today, kind: 'remind', title: 'Continue “' + title + '”', body: 'You stopped on page ' + s.cur.page + ' of ' + s.cur.total + (left ? ', about ' + left + ' min left at your pace.' : '.'), url: 'reader.html?id=' + encodeURIComponent(s.cur.id), at: notLater(localAt(today, 9)) });
      }
    }
    return out;
  }
  /* badges, the 10-minute streak, today's clue, the nearest badge and the weekly recap (vellora-badges.js) */
  function badgeItems() {
    var VB = window.VelloraBadges; if (!VB || !VB.info) return [];
    var I; try { I = VB.info(); } catch (_) { return []; }
    var out = [], today = I.today, quiet = quietNow(), cur = todayStats().cur, now = Date.now();
    I.unlocked.filter(function (u) { return now - u.at < 30 * 86400000; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 12).forEach(function (u) {
      out.push({ id: 'badge-' + u.id, kind: 'badge', title: (u.t === 'secret' ? 'Secret badge found: ' : 'Badge unlocked: ') + u.n + ' ' + u.i, body: u.d, url: '#badges', at: u.at });
    });
    if (!quiet && localHour() >= 17 && I.streak >= 1 && I.todayMin < I.needMin) {
      var more = I.needMin - I.todayMin;
      out.push({ id: 'streak-' + today, kind: 'streak', title: 'Keep your ' + I.streak + '-day streak 🔥', body: 'Read ' + more + ' more minute' + (more === 1 ? '' : 's') + ' today. ' + I.needMin + ' minutes a day keeps it going.', url: cur ? 'reader.html?id=' + encodeURIComponent(cur.id) : '#library', at: notLater(localAt(today, 17)) });
    }
    if (!quiet && I.near) out.push({ id: 'near-' + I.near.id + '-' + today, kind: 'near', title: 'You’re ' + I.near.left + ' ' + I.near.unit + ' away from ' + I.near.n + ' ' + I.near.i, body: 'Keep reading to unlock it.', url: '#badges', at: notLater(localAt(today, 8)) });
    if (!quiet && I.clue) out.push({ id: 'clue-' + today, kind: 'clue', title: 'Today’s mystery clue 🔮', body: '“' + I.clue + '” Can you find the secret badge?', url: '#badges', at: notLater(localAt(today, 7)) });
    var sun = shiftKey(today, -new Date(today + 'T12:00:00Z').getUTCDay()), at = localAt(sun, 18);
    if (now < at) { sun = shiftKey(sun, -7); at = localAt(sun, 18); }
    var w = I.week(sun);
    if (w.min || w.stories || w.badges) out.push({ id: 'recap-' + sun, kind: 'recap', title: 'Your reading week 📊', body: w.min + ' min read · ' + w.stories + ' ' + (w.stories === 1 ? 'story' : 'stories') + ' finished · ' + w.badges + ' ' + (w.badges === 1 ? 'badge' : 'badges') + ' earned', url: '#badges', at: at });
    return out;
  }
  function gather() {
    return Promise.all([inboxAll(), newBooks()]).then(function (res) {
      var push = res[0].map(function (p) { return { id: p.id, kind: 'push', title: p.title, body: p.body, url: p.url, bookId: p.bookId, at: p.at }; });
      var pushed = {}; push.forEach(function (p) { if (p.bookId) pushed[p.bookId] = 1; });
      var books = res[1].filter(function (b) { return !pushed[String(b.id)]; }).map(function (b) {
        var key = String(b.cover_url || '').replace('vellora-cover://', '');
        return { id: 'book-' + b.id, kind: 'book', title: 'New in the Library: ' + (b.title || 'Untitled'), body: 'By ' + (b.author || 'VELLORA') + (b.genre ? ' · ' + b.genre : ''), bookId: String(b.id), url: 'reader.html?id=' + encodeURIComponent(b.id), at: Date.parse(b.published_at || b.created_at), cover: { id: b.id, title: b.title, author: b.author, genre: b.genre, cover: COVERS.test(key) ? key : 'manuscript' } };
      });
      var P = prefs(), D = dismissedSet();
      notifItems = push.concat(books, reminderItems(), badgeItems()).filter(function (i) { return P[PREF_OF[i.kind]] !== false && D.indexOf(i.id) < 0 && Number.isFinite(i.at); }).sort(function (a, b) { return b.at - a.at; }).slice(0, 50);
      return notifItems;
    });
  }
  function inTab(i, tab) { return tab === 'all' || CAT[i.kind] === tab; }
  function unreadCount(tab) { var s = readSet(); return notifItems.filter(function (i) { return inTab(i, tab || 'all') && s.indexOf(i.id) < 0; }).length; }
  function paintBadge() {
    var n = unreadCount(), b = $('#vxBellN'), bell = $('#vxBell');
    if (b) { b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n); }
    if (bell) bell.setAttribute('aria-label', n ? 'Notifications, ' + n + ' unread' : 'Notifications');
    try { if (navigator.setAppBadge) { if (n) navigator.setAppBadge(n); else navigator.clearAppBadge(); } } catch (_) {}
  }
  function pushState() {
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (ios && !standalone) return Promise.resolve({ k: 'ios', text: 'On iPhone or iPad, add VELLORA to your Home Screen first (Share → Add to Home Screen), then turn notifications on inside the installed app.' });
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return Promise.resolve({ k: 'na', text: 'This browser can’t receive notifications.' });
    if (Notification.permission === 'denied') return Promise.resolve({ k: 'blocked', text: 'Blocked in your browser settings. Allow notifications for this site there to turn them back on.' });
    if (Notification.permission !== 'granted' || read('vellora.pushOff', false)) return Promise.resolve({ k: 'off', text: 'Off on this device.' });
    return navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription(); }).then(function (sub) {
      return sub ? { k: 'on', text: 'On for this device. You’ll hear when the editors publish a new book.' } : { k: 'off', text: 'Off on this device.' };
    }).catch(function () { return { k: 'off', text: 'Off on this device.' }; });
  }
  var ICONS = {
    push: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    book: '<path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9"/>',
    remind: '<path d="M7 3h10v18l-5-4-5 4z"/>',
    streak: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1.5 1 3 2.5 3 4"/>',
    badge: '<circle cx="12" cy="9" r="5"/><path d="M9 13.5 7.5 21l4.5-2.5 4.5 2.5-1.5-7.5"/>',
    clue: '<circle cx="12" cy="11" r="7"/><path d="M8 21h8"/><path d="M10 9a2 2 0 1 1 2.5 1.9c-.4.1-.5.4-.5.8V13"/><path d="M12 15.5v.01"/>',
    near: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
    recap: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M21 20H3"/>'
  };
  function groupOf(at) { var k = localKey(at), t = localKey(Date.now()); if (k === t) return 'Today'; if (k >= shiftKey(t, -6)) return 'This week'; return 'Earlier'; }
  function renderPanel() {
    var p = $('#vxNotif'); if (!p) return;
    var s = readSet(), list = p.querySelector('.vx-nt-list'), tabs = p.querySelector('.vx-nt-tabs');
    if (tabs) tabs.innerHTML = TABS.map(function (t) { var n = unreadCount(t[0]); return '<button type="button" role="tab" data-nt-tab="' + t[0] + '" aria-selected="' + (ntTab === t[0]) + '">' + t[1] + (n ? '<i>' + (n > 9 ? '9+' : n) + '</i>' : '') + '</button>'; }).join('');
    var items = notifItems.filter(function (i) { return inTab(i, ntTab); });
    if (!items.length) {
      var empty = { all: ['You’re all caught up.', 'New books, reminders and badges will appear here.'], books: ['No new books yet.', 'New stories in the Library will appear here.'], remind: ['No reminders right now.', 'Reading reminders, streak nudges and your weekly recap appear here.'], badges: ['No badge news yet.', 'Read a little and your badges, clues and near-misses appear here.'] }[ntTab];
      list.innerHTML = '<div class="vx-nt-empty"><b>' + empty[0] + '</b><span>' + empty[1] + '</span></div>';
    } else {
      var lastGroup = '';
      list.innerHTML = items.map(function (i) {
        var unread = s.indexOf(i.id) < 0, g = groupOf(i.at), head = g !== lastGroup ? '<li class="vx-nt-group" role="presentation">' + g + '</li>' : ''; lastGroup = g;
        var art = i.cover ? '<span class="vx-nt-cover" aria-hidden="true">' + miniCover(i.cover) + '</span>' : '<span class="vx-nt-ic vx-nt-' + i.kind + '" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[i.kind] || ICONS.push) + '</svg></span>';
        return head + '<li class="vx-nt-li" data-li="' + esc(i.id) + '"><button type="button" class="vx-nt-item' + (unread ? ' unread' : '') + '" data-nt="' + esc(i.id) + '">' + art + '<span class="vx-nt-copy"><b>' + esc(i.title) + '</b><span>' + esc(i.body || '') + '</span><time>' + esc(ago(i.at)) + '</time></span>' + (unread ? '<i class="vx-nt-dot" aria-label="Unread"></i>' : '') + '</button><button type="button" class="vx-nt-x" data-nt-x="' + esc(i.id) + '" aria-label="Dismiss: ' + esc(i.title) + '">×</button></li>';
      }).join('');
    }
    p.querySelector('[data-nt-all]').disabled = !unreadCount(ntTab);
    var clr = p.querySelector('[data-nt-clear]'); if (clr) clr.disabled = !items.some(function (i) { return s.indexOf(i.id) >= 0; });
    pushState().then(function (st) {
      var box = p.querySelector('.vx-nt-pushbox'); if (!box) return;
      var btn = st.k === 'on' ? '<button type="button" data-nt-push="test">Send a test</button><button type="button" data-nt-push="off">Turn off</button>' : st.k === 'off' ? '<button type="button" class="vx-nt-on" data-nt-push="on">Turn on</button>' : '';
      box.innerHTML = '<div><b>Push notifications</b><span class="vx-nt-state vx-nt-state-' + st.k + '">' + esc(st.text) + '</span></div>' + btn;
    });
    var P = prefs(); p.querySelectorAll('[data-nt-pref]').forEach(function (c) { c.checked = P[c.dataset.ntPref] !== false; });
  }
  function refreshNotifs() { return gather().then(function () { paintBadge(); if ($('#vxNotif') && !$('#vxNotif').hidden) renderPanel(); }); }
  function initNotifications() {
    var actions = $('.vn-actions'); if (!actions || !$('#library')) return;
    try { if (!sessionStorage.getItem('vellora.visitCounted')) { sessionStorage.setItem('vellora.visitCounted', '1'); write('vellora.visits', Number(read('vellora.visits', 0)) + 1); } } catch (_) {}
    var bell = document.createElement('button');
    bell.type = 'button'; bell.id = 'vxBell'; bell.className = 'tb ic vx-bell';
    bell.setAttribute('aria-label', 'Notifications'); bell.setAttribute('aria-expanded', 'false'); bell.setAttribute('aria-controls', 'vxNotif');
    bell.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS.push + '</svg><span class="vx-bell-n" id="vxBellN" hidden></span>';
    actions.insertBefore(bell, $('#vnSearch') || actions.firstChild);
    var p = document.createElement('section');
    p.id = 'vxNotif'; p.className = 'vx-notif'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Notifications');
    p.innerHTML = '<div class="vx-nt-head"><h2>Notifications</h2><div><button type="button" data-nt-all>Mark all read</button><button type="button" data-nt-clear>Clear read</button><button type="button" class="vx-x" data-nt-close aria-label="Close notifications">×</button></div></div>' +
      '<div class="vx-nt-tabs" role="tablist" aria-label="Show"></div>' +
      '<ul class="vx-nt-list" aria-live="polite"></ul>' +
      '<div class="vx-nt-foot"><div class="vx-nt-pushbox"></div><details class="vx-nt-settings"><summary>Notification settings</summary>' +
      PREFS.map(function (x) { return '<label class="vx-nt-switch"><input type="checkbox" data-nt-pref="' + x[0] + '"><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></label>'; }).join('') +
      '</details><p class="vx-note">Your notification list and settings are kept on this device. Swipe a notification sideways to dismiss it.</p></div>';
    document.body.appendChild(p);
    var scrim = document.createElement('div'); scrim.className = 'vx-nt-scrim'; scrim.hidden = true; document.body.appendChild(scrim);
    function open() { p.hidden = false; scrim.hidden = false; bell.setAttribute('aria-expanded', 'true'); renderPanel(); setTimeout(function () { p.classList.add('show'); var f = p.querySelector('.vx-nt-item') || p.querySelector('[data-nt-close]'); if (f) f.focus(); }, 16); refreshNotifs(); }
    function close(focusBell) { if (p.hidden) return; p.classList.remove('show'); p.hidden = true; scrim.hidden = true; bell.setAttribute('aria-expanded', 'false'); if (focusBell) bell.focus(); }
    bell.addEventListener('click', function () { if (p.hidden) open(); else close(false); });
    scrim.addEventListener('click', function () { close(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !p.hidden && !$('.vx-sheet-wrap')) close(true); });
    /* swipe a notification sideways (touch or pen) to dismiss it */
    var sw = null, swallow = false;
    function dropItem(li) { var id = li.dataset.li; li.classList.add('vx-nt-gone'); setTimeout(function () { dismiss([id]); notifItems = notifItems.filter(function (i) { return i.id !== id; }); renderPanel(); paintBadge(); }, 220); }
    p.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') return; var li = e.target.closest('.vx-nt-li'); if (!li || e.target.closest('.vx-nt-x')) return; sw = { li: li, x: e.clientX, y: e.clientY, dx: 0, on: false }; });
    p.addEventListener('pointermove', function (e) {
      if (!sw) return; var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (!sw.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) > 10) sw.on = true; else return; }
      sw.dx = dx; sw.li.style.transform = 'translateX(' + dx + 'px)'; sw.li.style.opacity = String(Math.max(.2, 1 - Math.abs(dx) / 260));
    });
    function swEnd() { if (!sw) return; var s = sw; sw = null; if (!s.on) return; swallow = true; setTimeout(function () { swallow = false; }, 350); if (Math.abs(s.dx) > 90) { s.li.style.transform = 'translateX(' + (s.dx > 0 ? 110 : -110) + '%)'; dropItem(s.li); } else { s.li.style.transform = ''; s.li.style.opacity = ''; } }
    p.addEventListener('pointerup', swEnd); p.addEventListener('pointercancel', swEnd);
    p.addEventListener('click', function (e) { if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; } }, true);
    p.addEventListener('click', function (e) {
      if (e.target.closest('[data-nt-close]')) { close(true); return; }
      if (e.target.closest('[data-nt-all]')) { markRead(notifItems.filter(function (i) { return inTab(i, ntTab); }).map(function (i) { return i.id; })); renderPanel(); paintBadge(); return; }
      if (e.target.closest('[data-nt-clear]')) { var rs = readSet(), gone = notifItems.filter(function (i) { return inTab(i, ntTab) && rs.indexOf(i.id) >= 0; }).map(function (i) { return i.id; }); dismiss(gone); notifItems = notifItems.filter(function (i) { return gone.indexOf(i.id) < 0; }); renderPanel(); paintBadge(); toast(gone.length + ' read notification' + (gone.length === 1 ? '' : 's') + ' cleared'); return; }
      var tb = e.target.closest('[data-nt-tab]'); if (tb) { ntTab = tb.dataset.ntTab; renderPanel(); var again = p.querySelector('[data-nt-tab="' + ntTab + '"]'); if (again) again.focus(); return; }
      var xb = e.target.closest('[data-nt-x]'); if (xb) { dropItem(xb.closest('.vx-nt-li')); return; }
      var it = e.target.closest('[data-nt]');
      if (it) {
        var item = notifItems.find(function (i) { return i.id === it.dataset.nt; }); if (!item) return;
        markRead([item.id]); paintBadge(); close(false);
        if (item.url === '#badges') { if (window.VelloraBadges) window.VelloraBadges.open(); return; }
        if (item.bookId && document.querySelector('.card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(item.bookId) : item.bookId) + '"]')) { openBookById(item.bookId); return; }
        if (item.url && item.url.charAt(0) === '#') { location.hash = item.url; return; }
        var u; try { u = new URL(item.url || 'index.html', location.href); } catch (_) { return; }
        if (u.origin === location.origin) location.href = u.href;
        return;
      }
      var pb = e.target.closest('[data-nt-push]');
      if (pb && pb.dataset.ntPush === 'on') {
        write('vellora.pushOff', false); close(false);
        var d = $('#notificationInvite'), iosNote = $('#notificationIOSNote');
        if (iosNote) iosNote.hidden = true;
        if (d && d.showModal) { if (!d.open) d.showModal(); } else { var en = $('#enableNotifications'); if (en) en.click(); }
        return;
      }
      if (pb && pb.dataset.ntPush === 'test') {
        pb.disabled = true; pb.textContent = 'Sending…';
        window.VelloraPush.test().then(function () { toast('Test sent. It should appear now.'); }, function (err) { toast(err.message); })
          .then(function () { setTimeout(function () { pb.disabled = false; pb.textContent = 'Send a test'; }, 5000); });
        return;
      }
      if (pb && pb.dataset.ntPush === 'off') {
        pb.disabled = true; pb.textContent = 'Turning off…';
        window.VelloraPush.off()
          .then(function () { write('vellora.pushOff', true); write('vellora.pushEnabled', false); toast('Notifications turned off on this device'); renderPanel(); })
          .catch(function () { pb.disabled = false; pb.textContent = 'Turn off'; toast('Could not turn notifications off. Please try again.'); });
      }
    });
    p.addEventListener('change', function (e) {
      if (!e.target.matches('[data-nt-pref]')) return;
      var P = prefs(), k = e.target.dataset.ntPref; P[k] = !!e.target.checked; write(PREF_KEY, P);
      if (k === 'remind') write(REMIND_KEY, P.remind);
      refreshNotifs();
    });
    /* badges changed (unlock, minutes read, another tab): refresh the list and the bell */
    var bt = null; window.addEventListener('vellora:badges', function () { clearTimeout(bt); bt = setTimeout(refreshNotifs, 300); });
    /* time-based nudges (5 PM streak, Sunday recap, quiet hours) appear without a reload */
    setInterval(function () { if (document.visibilityState === 'visible') refreshNotifs(); }, 5 * 60000);
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) {
      if (e.data && e.data.type === 'vellora:inbox') { refreshNotifs(); if (e.data.item && e.data.item.title) toast(e.data.item.title); }
    });
    window.addEventListener('vellora:push-changed', function () { if (!p.hidden) renderPanel(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') refreshNotifs(); });
    var tries = 0, wait = setInterval(function () { tries++; if (window.supabase || tries > 20) { clearInterval(wait); refreshNotifs(); } }, 300);
  }

  function init() { initLists(); initToday(); initNotifications(); initReader(); initSubmit(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
