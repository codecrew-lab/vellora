/* VELLORA 2.0 homepage composition.
   Presentation only. Every section is drawn from the books app.js already
   loaded (window.VelloraLibrary, sent with the "vellora:library" event) and
   from this device's own reading data. Nothing here writes to Supabase; the
   only network call is the existing public review RPC that the book dialog
   already uses, to quote real approved reviews. Empty data hides a section
   rather than inventing content. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  };
  let lib = null;

  /* ------------------------------------------------------------ navigation */
  const drawer = $('#vnDrawer'), burger = $('#vnMenu');
  let lastFocus = null;
  const setDrawer = open => {
    if (!drawer || !burger) return;
    if (open) {
      lastFocus = document.activeElement;
      drawer.hidden = false;
      requestAnimationFrame(() => drawer.classList.add('open'));
      burger.setAttribute('aria-expanded', 'true');
      document.documentElement.classList.add('vn-locked');
      const first = drawer.querySelector('a, button');
      first && first.focus();
    } else {
      drawer.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
      document.documentElement.classList.remove('vn-locked');
      setTimeout(() => { if (!drawer.classList.contains('open')) drawer.hidden = true; }, reduceMotion ? 0 : 320);
      lastFocus && lastFocus.focus && lastFocus.focus();
    }
  };
  burger && burger.addEventListener('click', () => setDrawer(burger.getAttribute('aria-expanded') !== 'true'));
  drawer && drawer.addEventListener('click', e => { if (e.target.closest('[data-close-drawer]')) setDrawer(false); });
  document.addEventListener('keydown', e => {
    if (!drawer || drawer.hidden) return;
    if (e.key === 'Escape') { setDrawer(false); return; }
    if (e.key === 'Tab') { // keep focus inside the open drawer
      const items = [...drawer.querySelectorAll('a, button')];
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // Search: jump to the library's search field.
  const search = $('#vnSearch');
  search && search.addEventListener('click', () => {
    const field = $('#search');
    $('#library').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    setTimeout(() => field && field.focus({ preventScroll: true }), reduceMotion ? 0 : 450);
  });

  // Theme: the same two themes and the same saved setting app.js uses.
  const themeButton = $('#vnTheme');
  const syncThemeButton = () => {
    if (!themeButton) return;
    const dark = document.documentElement.dataset.theme === 'heritage';
    themeButton.setAttribute('aria-label', dark ? 'Switch to manuscript (light) mode' : 'Switch to dark mode');
    themeButton.setAttribute('aria-pressed', String(dark));
  };
  themeButton && themeButton.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'heritage' ? 'manuscript' : 'heritage';
    document.documentElement.dataset.theme = next;
    store.set('vellora.theme', next);
    const picker = $('#readerTheme'); if (picker) picker.value = next;
    syncThemeButton();
  });
  new MutationObserver(syncThemeButton).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  syncThemeButton();

  // Active section in the navigation.
  if ('IntersectionObserver' in window) {
    const links = [...document.querySelectorAll('.vn-links [data-nav]')];
    const seen = new Map();
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => seen.set(en.target.id, en.isIntersecting ? en.intersectionRatio : 0));
      let best = null, ratio = 0;
      seen.forEach((r, id) => { if (r > ratio) { ratio = r; best = id; } });
      links.forEach(a => a.classList.toggle('active', a.dataset.nav === best));
      links.forEach(a => a.dataset.nav === best ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    }, { threshold: [0, .15, .35, .6], rootMargin: '-64px 0px -35% 0px' });
    const watch = () => links.forEach(a => { const el = document.getElementById(a.dataset.nav); if (el && !el.dataset.vnWatched) { el.dataset.vnWatched = '1'; io.observe(el); } });
    watch();
    setTimeout(watch, 1500); // Reading Activity is added by its own script.
    window.addEventListener('vellora:library', watch);
  }

  /* ------------------------------------------------------------ helpers */
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cover = b => (lib && lib.cover ? lib.cover(b) : '<div class="cover cover-nocturne"><b>' + esc(b.title) + '</b></div>');
  const minutes = b => { const m = Number(b.reading_time_minutes) || 0; return m ? m + ' min read' : ''; };
  const date = v => { const d = new Date(v); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  const stars = n => { const f = Math.max(0, Math.min(5, Math.round(Number(n) || 0))); return '★'.repeat(f) + '☆'.repeat(5 - f); };
  const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s; };
  const byId = id => lib.books.find(b => String(b.id) === String(id));
  const head = (kicker, title, id, note) => '<header class="vs-head"><span class="vs-kicker">' + kicker + '</span><h2' + (id ? ' id="' + id + '"' : '') + '>' + title + '</h2>' + (note ? '<p>' + note + '</p>' : '') + '</header>';

  /* ------------------------------------------------------------ hero */
  function drawHero() {
    const books = lib.books;
    // A special feature (vellora-spotlight.js) can take over the hero while it is on.
    if (window.VelloraSpotlight && window.VelloraSpotlight.drawHero(books, cover)) return;
    const f = books.find(b => b.is_featured) || books[0];
    const stage = $('#vhStage');
    if (!f) { // an empty library keeps the welcoming default copy
      stage.innerHTML = '<div class="vh-plinth"></div>';
      $('#discover').classList.add('vh-empty');
      return;
    }
    $('#discover').classList.remove('vh-empty');
    $('#vhEyebrow').textContent = (lib.offline ? 'Saved edition' : 'Featured edition') + (f.genre ? ' · ' + f.genre : '');
    $('#vhTitle').textContent = f.title || 'Untitled';
    $('#vhBy').innerHTML = 'by <b>' + esc(f.author || 'VELLORA') + '</b>' + (minutes(f) ? '<span>' + minutes(f) + '</span>' : '') + (f.language ? '<span>' + esc(f.language) + '</span>' : '');
    $('#vhDesc').textContent = clip(f.description || 'A new story waiting to be discovered.', 260);
    $('#vhActions').innerHTML = '<button type="button" class="btn" data-read-id="' + esc(f.id) + '"><span>Read now</span></button><button type="button" class="btn secondary" data-id="' + esc(f.id) + '">Discover more</button>';
    const others = books.filter(b => b !== f).slice(0, 2);
    stage.innerHTML = '<div class="vh-plinth"></div>' +
      others.map((b, i) => '<div class="vh-book vh-back b' + (i + 1) + '">' + cover(b) + '</div>').join('') +
      '<button type="button" class="vh-book vh-front" data-id="' + esc(f.id) + '" aria-label="About ' + esc(f.title) + '">' + cover(f) + '</button>';
    stage.removeAttribute('aria-hidden');
    stage.querySelectorAll('.vh-back').forEach(el => el.setAttribute('aria-hidden', 'true'));
  }

  // Gentle depth on the hero stage under a fine pointer.
  const stageEl = $('#vhStage');
  if (stageEl && !reduceMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let raf = 0;
    $('#discover').addEventListener('pointermove', e => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = stageEl.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / r.width, y = (e.clientY - (r.top + r.height / 2)) / r.height;
        stageEl.style.setProperty('--tx', Math.max(-1, Math.min(1, x)).toFixed(3));
        stageEl.style.setProperty('--ty', Math.max(-1, Math.min(1, y)).toFixed(3));
      });
    }, { passive: true });
    $('#discover').addEventListener('pointerleave', () => { stageEl.style.setProperty('--tx', 0); stageEl.style.setProperty('--ty', 0); });
  }

  /* ------------------------------------------------------------ continue reading */
  function drawContinue() {
    const host = $('#continueHome');
    const items = lib.recentIds().map(byId).filter(Boolean)
      .map(b => ({ b, p: lib.progress(b.id) })).filter(x => x.p && x.p.percent < 100);
    if (!items.length) { host.hidden = true; host.innerHTML = ''; return; }
    const [main, ...rest] = items;
    const ring = p => '<span class="vr-ring" style="--p:' + p.percent + '" aria-hidden="true"><b>' + p.percent + '%</b></span>';
    host.hidden = false;
    host.innerHTML = head('Pick up where you left off', 'Continue Reading') +
      '<div class="vr-grid"><article class="vr-main"><div class="vr-cover">' + cover(main.b) + '</div><div class="vr-copy">' + ring(main.p) +
      '<h3>' + esc(main.b.title) + '</h3><p class="vr-meta">' + esc(main.b.author || 'VELLORA') + ' · Page ' + main.p.page + ' of ' + main.p.total + '</p>' +
      '<div class="vr-bar" aria-label="Reading progress ' + main.p.percent + ' percent"><i style="width:' + main.p.percent + '%"></i></div>' +
      '<div class="vr-actions"><button type="button" class="btn" data-read-id="' + esc(main.b.id) + '">Resume reading</button><button type="button" class="btn secondary" data-id="' + esc(main.b.id) + '">Book details</button></div></div></article>' +
      (rest.length ? '<ul class="vr-list">' + rest.slice(0, 3).map(x => '<li><button type="button" data-read-id="' + esc(x.b.id) + '"><span class="vr-mini">' + cover(x.b) + '</span><span class="vr-li-copy"><b>' + esc(x.b.title) + '</b><small>Page ' + x.p.page + ' of ' + x.p.total + '</small><span class="vr-bar"><i style="width:' + x.p.percent + '%"></i></span></span><em>' + x.p.percent + '%</em></button></li>').join('') + '</ul>' : '') +
      '</div>';
  }

  /* ------------------------------------------------------------ editor's selection */
  function drawEditors() {
    const host = $('#editorsSelection');
    // While the special feature is on, it is the only featured story.
    if (window.VelloraSpotlight && window.VelloraSpotlight.isOn(lib.books)) { host.hidden = true; host.innerHTML = ''; return; }
    const hero =lib.books.find(b => b.is_featured) || lib.books[0];
    const picks = lib.books.filter(b => b.is_featured && b !== hero).slice(0, 3);
    if (!picks.length) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = head("Chosen by the VELLORA editors", "Editor’s Selection", 'editorsTitle') +
      '<div class="ve-grid ve-n' + picks.length + '">' + picks.map((b, i) =>
        '<article class="ve-card"><span class="ve-num">' + String(i + 1).padStart(2, '0') + '</span><button type="button" class="ve-cover" data-id="' + esc(b.id) + '" aria-label="About ' + esc(b.title) + '">' + cover(b) + '</button>' +
        '<div class="ve-copy"><span class="ve-genre">' + esc(b.genre || 'VELLORA Editions') + '</span><h3>' + esc(b.title) + '</h3><p class="ve-by">by ' + esc(b.author || 'VELLORA') + '</p><p>' + esc(clip(b.description, 170)) + '</p>' +
        '<div class="ve-actions"><button type="button" class="ve-link" data-read-id="' + esc(b.id) + '">Read now →</button><button type="button" class="ve-link muted" data-id="' + esc(b.id) + '">Details</button></div></div></article>').join('') + '</div>';
  }

  /* ------------------------------------------------------------ recently published */
  function drawPublished() {
    const host = $('#recentlyPublished');
    const list = lib.books.slice().sort((x, y) => new Date(y.published_at || y.created_at || 0) - new Date(x.published_at || x.created_at || 0)).slice(0, 5);
    if (!list.length) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    host.innerHTML = head('New in the collection', 'Recently Published', 'publishedTitle') +
      '<ol class="vp-list">' + list.map((b, i) => '<li><button type="button" class="card" data-id="' + esc(b.id) + '"><span class="vp-n">' + String(i + 1).padStart(2, '0') + '</span><span class="vp-hang">' + cover(b) + '</span><span class="vp-copy"><b>' + esc(b.title) + '</b><small>' + esc(b.author || 'VELLORA') + (b.genre ? ' · ' + esc(b.genre) : '') + '</small></span><span class="vp-meta">' + (date(b.published_at || b.created_at) ? '<time>' + date(b.published_at || b.created_at) + '</time>' : '') + (minutes(b) ? '<small>' + minutes(b) + '</small>' : '') + '</span><span class="vp-arrow" aria-hidden="true">→</span></button></li>').join('') + '</ol>';
  }

  /* ------------------------------------------------------------ discover stories (genre tiles from app.js) */
  function placeGenres() {
    const host = $('#discoverStories'), shelf = document.getElementById('genreShelf');
    if (!host || !shelf) return;
    if (shelf.parentElement !== host) host.appendChild(shelf);
    const eyebrow = shelf.querySelector('.eyebrow'), h2 = shelf.querySelector('h2');
    if (eyebrow) eyebrow.textContent = 'Find your next world';
    if (h2) h2.textContent = 'Discover Stories';
    // Several loads would create more than one; keep the newest only.
    document.querySelectorAll('#genreShelf').forEach(el => { if (el !== shelf) el.remove(); });
  }

  /* ------------------------------------------------------------ saved books (my shelf) */
  function drawSaved() {
    const row = $('#savedRow');
    if (!row || !lib) return;
    const ids = store.get('vellora.favorites', []).map(String);
    const saved = ids.map(byId).filter(Boolean);
    row.innerHTML = saved.length ? saved.map(b => '<div class="book-card vs-saved"><button class="card" data-id="' + esc(b.id) + '">' + cover(b) + '<h3>' + esc(b.title) + '</h3><div class="meta">' + esc(b.author || 'VELLORA') + '</div></button><button type="button" class="fav-toggle" data-fav-id="' + esc(b.id) + '" aria-pressed="true" aria-label="Remove ' + esc(b.title) + ' from saved books" title="Remove from saved books">♥</button></div>').join('')
      : '<div class="empty-state"><h3>No saved books yet</h3><p>Tap the heart on any book to keep it here.</p></div>';
  }

  /* ------------------------------------------------------------ reader reviews (approved, public) */
  let reviewsDrawn = false;
  async function drawReviews() {
    const host = $('#readerReviews');
    const rated = Object.values(lib.reviews || {}).filter(s => Number(s.review_count) > 0 && byId(s.book_id))
      .sort((a, b) => (Number(b.average_rating) - Number(a.average_rating)) || (Number(b.review_count) - Number(a.review_count))).slice(0, 3);
    if (!rated.length) { host.hidden = true; return; }
    if (reviewsDrawn) return;
    reviewsDrawn = true;
    const quotes = {};
    if (lib.db && !lib.offline) {
      await Promise.all(rated.map(async s => {
        try {
          const { data, error } = await lib.db.rpc('get_public_book_reviews', { p_book_id: s.book_id, p_limit: 3 });
          if (!error && data && data.length) quotes[String(s.book_id)] = data.slice().sort((a, b) => String(b.review_text || '').length - String(a.review_text || '').length)[0];
        } catch (_) { /* the quote is optional; the rating still shows */ }
      }));
    }
    host.hidden = false;
    host.innerHTML = head('In their own words', 'Reader Reviews', 'reviewsTitle', 'Approved reviews from VELLORA readers.') +
      '<div class="vrv-grid">' + rated.map(s => {
        const b = byId(s.book_id), q = quotes[String(s.book_id)], avg = Number(s.average_rating) || 0;
        return '<article class="vrv-card">' + (q ? '<blockquote><p>“' + esc(clip(q.review_text, 240)) + '”</p><footer>' + esc(q.display_name || 'Reader') + ' <span aria-label="' + Number(q.rating) + ' out of 5 stars">' + stars(q.rating) + '</span></footer></blockquote>' : '<p class="vrv-none">Rated by ' + Number(s.review_count) + ' ' + (Number(s.review_count) === 1 ? 'reader' : 'readers') + '.</p>') +
          '<button type="button" class="vrv-book" data-id="' + esc(b.id) + '"><span class="vrv-cover">' + cover(b) + '</span><span><b>' + esc(b.title) + '</b><small><span class="vrv-stars" aria-label="' + avg.toFixed(1) + ' out of 5 stars">' + stars(avg) + '</span> ' + avg.toFixed(1) + ' · ' + Number(s.review_count) + ' ' + (Number(s.review_count) === 1 ? 'review' : 'reviews') + '</small></span></button></article>';
      }).join('') + '</div>';
  }

  /* ------------------------------------------------------------ actions */
  document.addEventListener('click', e => {
    const read = e.target.closest('[data-read-id]');
    if (read && lib) { e.preventDefault(); lib.read(read.dataset.readId); }
  });
  // A heart was toggled (app.js saves it during the click): refresh the shelves that show it.
  document.addEventListener('click', e => { if (e.target.closest('[data-fav-id]')) setTimeout(drawSaved, 0); });
  window.addEventListener('storage', e => { if (lib && e.key && /^vellora\.(favorites|recent|progress)/.test(e.key)) { drawSaved(); drawContinue(); } });
  window.addEventListener('pageshow', e => { if (e.persisted && lib) { drawSaved(); drawContinue(); } });

  function render(detail) {
    lib = detail;
    const grid = $('#grid'); if (grid) grid.removeAttribute('aria-busy');
    drawHero(); drawContinue(); drawEditors(); drawPublished(); placeGenres(); drawSaved();
    drawReviews();
  }
  window.addEventListener('vellora:library', e => render(e.detail));
  if (window.VelloraLibrary) render(window.VelloraLibrary);
})();
