/* VELLORA 2.0 · Admin Hub workspace.
   Organises the existing Admin Hub (admin.js) into a publishing command
   centre: a sidebar of views, a live overview, badges, toasts and preview.
   It never calls the admin API itself and never changes a book: every action
   is one of admin.js's own buttons and forms. Views only show or hide the
   sections admin.js already renders (no element is moved or renamed). */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const dashboard = $('#dashboard'), login = $('#loginPanel');
  if (!dashboard || !login) return;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const VIEWS = [
    { id: 'overview', label: 'Overview', icon: 'M4 13h6V4H4zm10 7h6v-9h-6zM4 20h6v-4H4zm10-11h6V4h-6z', title: 'Publishing overview', note: 'Live totals from your catalogue and the queues that need you.' },
    { id: 'series', label: 'Series', icon: 'M4 5h16M4 12h16M4 19h16M8 5v14', title: 'Series management', note: 'Create connected book collections and set their reading order.' },
    { id: 'published', label: 'Published Books', icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11', title: 'Published books', note: 'Every edition readers can open in the Library.' },
    { id: 'drafts', label: 'Draft Studio', icon: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', title: 'Draft Studio', note: 'Private editions in progress. Nothing here is public until you publish it.' },
    { id: 'compose', label: 'Add New Book', icon: 'M12 5v14M5 12h14', title: 'Publishing Studio', note: 'Create a new VELLORA edition, or finish the one you are editing.' },
    { id: 'submissions', label: 'Submissions', icon: 'M4 7l8 6 8-6M4 7v10h16V7z', title: 'Reader submissions', note: 'Manuscripts sent by authors, waiting for your review.', count: '#submissionCount' },
    { id: 'ideas', label: 'Title Ideas', icon: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z', title: 'Story title ideas', note: 'Titles suggested by readers. Plan them, write them or decline them.', count: '#suggestionCount' },
    { id: 'reviews', label: 'Review Moderation', icon: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z', title: 'Review moderation', note: 'Reader reviews wait here until you approve them.', count: '#bookReviewCount' },
    { id: 'quality', label: 'Quality Reports', icon: 'M12 3l9 16H3zM12 10v4M12 17h.01', title: 'Book quality reports', note: 'Private reader reports about typos, missing chapters and formatting.', count: '#qualityReportCount' }
  ];
  const svg = d => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';

  /* ------------------------------------------------------------ shell */
  document.body.classList.add('av');
  const side = document.createElement('aside');
  side.className = 'av-side';
  side.setAttribute('aria-label', 'Admin Hub');
  side.innerHTML =
    '<div class="av-brand"><img src="icons/vellora-mark-64.png" alt="" width="36" height="36"><span><b>VELLORA</b><small>Publishing House</small></span></div>' +
    '<nav class="av-nav" aria-label="Admin sections">' + VIEWS.map(v => '<a href="#' + v.id + '" data-av-view="' + v.id + '">' + svg(v.icon) + '<span>' + v.label + '</span>' + (v.count ? '<em class="av-badge" data-av-badge="' + v.id + '" hidden></em>' : '') + '</a>').join('') + '</nav>' +
    '<div class="av-side-foot"><button type="button" class="av-foot-link av-install" data-av-install hidden>' + svg('M12 4v11M7 10l5 5 5-5M5 20h14') + '<span>Install Admin app</span></button><a href="index.html" class="av-foot-link">' + svg('M15 18l-6-6 6-6') + '<span>View the Library</span></a><button type="button" class="av-foot-link" data-av-lock>' + svg('M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3') + '<span>Lock Admin Hub</span></button></div>';
  document.body.insertBefore(side, document.body.firstChild);

  const head = document.createElement('header');
  head.className = 'av-head';
  head.innerHTML = '<div><span class="av-kicker" id="avKicker">VELLORA Admin Hub</span><h1 id="avTitle">Publishing overview</h1><p id="avNote"></p></div><div class="av-head-actions"><button type="button" class="av-btn ghost" data-av-refresh>' + svg('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7') + '<span>Refresh</span></button><button type="button" class="av-btn" data-av-go="compose">' + svg('M12 5v14M5 12h14') + '<span>New book</span></button></div>';
  dashboard.insertBefore(head, dashboard.firstChild);

  // Overview: a quick-glance panel built from the counts admin.js writes.
  const glance = document.createElement('section');
  glance.className = 'av-glance';
  glance.setAttribute('aria-label', 'Needs your attention');
  glance.innerHTML = '<h2>Needs your attention</h2><div class="av-glance-grid">' +
    VIEWS.filter(v => v.count).map(v => '<button type="button" class="av-glance-item" data-av-go="' + v.id + '"><span>' + v.label + '</span><strong data-av-glance="' + v.id + '">—</strong><small data-av-glance-text="' + v.id + '">Loading…</small></button>').join('') +
    '<button type="button" class="av-glance-item" data-av-go="drafts"><span>Draft Studio</span><strong data-av-glance="drafts">—</strong><small>private drafts</small></button>' +
    '</div><div class="av-quick"><button type="button" class="av-btn" data-av-open="normal">' + svg('M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z') + '<span>Create a normal book</span></button><button type="button" class="av-btn ghost" data-av-open="thought">' + svg('M12 3a7 7 0 0 0-4 12.7V19h8v-3.3A7 7 0 0 0 12 3z') + '<span>Create a thought collection</span></button></div>';
  const overview = dashboard.querySelector('.admin-overview');
  overview && overview.after(glance);

  // Overview chart: published vs drafts, featured, recommended (the existing totals).
  const bars = document.createElement('div');
  bars.className = 'av-split';
  bars.setAttribute('role', 'img');
  overview && overview.appendChild(bars);

  /* ------------------------------------------------------------ views */
  const sections = {
    overview: ['.admin-overview', '.av-glance'],
    series: ['#seriesManagement'],
    published: ['#bookManagement'],
    drafts: ['#bookManagement'],
    compose: ['.creation-type-chooser', '#bookForm', '#adminStatus', '#dashboard > .admin-top'],
    submissions: ['#submissionManagement'],
    ideas: ['#suggestionManagement'],
    reviews: ['#bookReviewManagement'],
    quality: ['#bookQualityManagement']
  };
  const all = [...new Set(Object.values(sections).flat())];
  let current = '';
  function show(view, { focus = false, fromHash = false } = {}) {
    if (!sections[view]) view = 'overview';
    current = view;
    all.forEach(sel => document.querySelectorAll(sel).forEach(el => el.classList.toggle('av-off', !sections[view].includes(sel))));
    const meta = VIEWS.find(v => v.id === view);
    $('#avTitle').textContent = meta.title;
    $('#avNote').textContent = meta.note;
    side.querySelectorAll('[data-av-view]').forEach(a => {
      const on = a.dataset.avView === view;
      a.classList.toggle('active', on);
      on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    });
    // Published / Draft Studio are the existing manager, filtered.
    const filter = $('#bookStatusFilter');
    if (filter && (view === 'published' || view === 'drafts')) {
      const want = view === 'published' ? 'published' : 'draft';
      if (filter.value !== want) { filter.value = want; filter.dispatchEvent(new Event('change')); }
    }
    document.body.dataset.avView = view;
    if (!fromHash && location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
    if (focus) { const h = $('#avTitle'); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    document.body.classList.remove('av-nav-open');
  }
  side.addEventListener('click', e => {
    const a = e.target.closest('[data-av-view]');
    if (a) { e.preventDefault(); show(a.dataset.avView, { focus: true }); }
    if (e.target.closest('[data-av-lock]')) { const out = $('#signOut'); out && out.click(); }
  });
  document.addEventListener('click', e => {
    const go = e.target.closest('[data-av-go]');
    if (go) { show(go.dataset.avGo, { focus: true }); return; }
    const open = e.target.closest('[data-av-open]');
    if (open) { const b = document.querySelector('[data-open-creation="' + open.dataset.avOpen + '"]'); b && b.click(); return; }
    if (e.target.closest('[data-av-refresh]')) {
      ({ overview: ['#refreshBooks', '#refreshSubmissions', '#refreshSuggestions', '#refreshBookReviews', '#refreshQualityReports'], published: ['#refreshBooks'], drafts: ['#refreshBooks'], compose: ['#refreshBooks'], submissions: ['#refreshSubmissions'], ideas: ['#refreshSuggestions'], reviews: ['#refreshBookReviews'], quality: ['#refreshQualityReports'] })[current]
        .forEach(sel => { const b = $(sel); b && b.click(); });
      toast('Refreshing…');
    }
  });
  window.addEventListener('hashchange', () => show(location.hash.slice(1), { fromHash: true }));

  // Whenever admin.js opens the book form (new book, edit, submission review), go to the studio.
  const form = $('#bookForm');
  if (form) new MutationObserver(() => { if (!form.hidden && current !== 'compose') show('compose'); })
    .observe(form, { attributes: true, attributeFilter: ['hidden'] });

  /* ------------------------------------------------------------ preview (the real reader) */
  $('#bookList') && $('#bookList').addEventListener('click', e => {
    const b = e.target.closest('[data-preview-book]');
    if (!b) return;
    if (b.dataset.published === '1') { window.open('reader.html?id=' + encodeURIComponent(b.dataset.previewBook), '_blank', 'noopener'); return; }
    // A draft is not public: load it into the studio, then use admin.js's own reader preview.
    const edit = b.closest('.book-row') && b.closest('.book-row').querySelector('[data-edit]');
    if (!edit) return;
    edit.click();
    setTimeout(() => { const p = $('#previewReader'); p && p.click(); }, 120);
  });

  /* ------------------------------------------------------------ live counts */
  const num = sel => { const el = $(sel); const m = el && el.textContent.match(/\d+/); return m ? Number(m[0]) : null; };
  function syncCounts() {
    VIEWS.filter(v => v.count).forEach(v => {
      const n = num(v.count), badge = side.querySelector('[data-av-badge="' + v.id + '"]');
      if (badge) { badge.hidden = !n; badge.textContent = n || ''; }
      const g = glance.querySelector('[data-av-glance="' + v.id + '"]'), t = glance.querySelector('[data-av-glance-text="' + v.id + '"]');
      if (g) g.textContent = n === null ? '—' : String(n);
      if (t) t.textContent = ($(v.count) && $(v.count).textContent.replace(/^\d+\s*/, '')) || '';
    });
    const drafts = num('#statDrafts'), total = num('#statTotal') || 0, pub = num('#statPublished') || 0, feat = num('#statFeatured') || 0, rec = num('#statRecommended') || 0;
    const d = glance.querySelector('[data-av-glance="drafts"]'); if (d) d.textContent = drafts === null ? '—' : String(drafts);
    const pct = v => total ? Math.round(v / total * 100) : 0;
    bars.setAttribute('aria-label', 'Catalogue: ' + pub + ' published, ' + (total - pub) + ' drafts, ' + feat + ' featured, ' + rec + ' recommended');
    bars.innerHTML = total ? '<div class="av-split-bar"><i class="pub" style="width:' + pct(pub) + '%"></i><i class="dra" style="width:' + (100 - pct(pub)) + '%"></i></div><div class="av-split-legend"><span class="pub">Published ' + pct(pub) + '%</span><span class="dra">Drafts ' + (100 - pct(pub)) + '%</span><span>Featured ' + feat + '</span><span>Recommended ' + rec + '</span></div>' : '';
  }
  ['#submissionCount', '#suggestionCount', '#bookReviewCount', '#qualityReportCount', '#statTotal', '#statDrafts', '#statPublished', '#statFeatured', '#statRecommended'].forEach(sel => {
    const el = $(sel); el && new MutationObserver(syncCounts).observe(el, { childList: true, characterData: true, subtree: true });
  });

  /* ------------------------------------------------------------ toasts: admin.js's own status messages */
  function toast(text, kind) {
    let box = $('.av-toasts');
    if (!box) { box = document.createElement('div'); box.className = 'av-toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'av-toast' + (kind ? ' ' + kind : '');
    t.textContent = text;
    box.appendChild(t);
    while (box.children.length > 3) box.firstElementChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), reduceMotion ? 0 : 240); }, kind === 'error' ? 5200 : 3200);
  }
  const statusBox = $('#adminStatus');
  if (statusBox) {
    let last = statusBox.textContent;
    new MutationObserver(() => {
      const text = statusBox.textContent.trim();
      if (!text || text === last) return;
      last = text;
      const kind = statusBox.classList.contains('error') ? 'error' : statusBox.classList.contains('success') ? 'success' : '';
      if (kind || current !== 'compose') toast(text, kind);
    }).observe(statusBox, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  /* ------------------------------------------------------------ unsaved changes */
  let dirty = false;
  form && form.addEventListener('input', () => { dirty = true; });
  form && form.addEventListener('submit', () => { dirty = false; });
  new MutationObserver(() => { if (form && form.hidden) dirty = false; }).observe(form || document.body, { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('beforeunload', e => { if (dirty && form && !form.hidden) { e.preventDefault(); e.returnValue = ''; } });

  /* ------------------------------------------------------------ lock state */
  const syncLock = () => {
    const unlocked = !dashboard.classList.contains('admin-hidden');
    document.body.classList.toggle('av-unlocked', unlocked);
    document.body.classList.toggle('av-locked', !unlocked);
    side.hidden = !unlocked;
    if (unlocked && !current) show(location.hash.slice(1) || 'overview', { fromHash: true });
    if (!unlocked) current = '';
  };
  new MutationObserver(syncLock).observe(dashboard, { attributes: true, attributeFilter: ['class'] });
  syncLock();
  syncCounts();

  // Phones: the sidebar becomes a menu.
  const menu = document.createElement('button');
  menu.type = 'button';
  menu.className = 'av-menu';
  menu.setAttribute('aria-label', 'Admin sections');
  menu.innerHTML = svg('M4 7h16M4 12h16M4 17h16');
  menu.addEventListener('click', () => document.body.classList.toggle('av-nav-open'));
  head.insertBefore(menu, head.firstChild);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('av-nav-open'); });

  // Cover picker: new design names, and each option previews the real title,
  // author and genre being edited. The saved cover key is unchanged.
  const coverNames = { nocturne: 'Leather & Gold', botanical: 'Emerald Arch', gilded: 'Royal Medallion', midnight: 'Midnight Moon', terracotta: 'Desert Sun' };
  const bookForm = document.getElementById('bookForm');
  const coverLabels = bookForm ? [...bookForm.querySelectorAll('.cover-options label')] : [];
  const escHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const legendNote = bookForm && bookForm.querySelector('.cover-picker legend small');
  if (legendNote) legendNote.textContent = 'Required · Five signature designs · Previews your book';
  coverLabels.forEach(l => {
    const r = l.querySelector('input'); const s = l.querySelector('strong');
    if (r && s && coverNames[r.value]) s.textContent = coverNames[r.value];
    const art = l.querySelector('.cover-art'); if (art) art.classList.add('cover-preview');
  });
  const drawCoverPreviews = () => {
    if (!bookForm) return;
    const val = n => { const el = bookForm.elements.namedItem(n); return el && el.value ? el.value.trim() : ''; };
    const title = val('title') || 'Your book title';
    const author = val('author') || 'Author name';
    const genre = val('genre') || 'VELLORA Editions';
    const n = title.length;
    const scale = n > 42 ? .66 : n > 30 ? .76 : n > 22 ? .86 : n > 14 ? .94 : 1;
    coverLabels.forEach(l => {
      const art = l.querySelector('.cover-art'); if (!art) return;
      art.style.setProperty('--title-scale', scale);
      art.innerHTML = '<em>' + escHtml(genre) + '</em><b>' + escHtml(title) + '</b><small>' + escHtml(author) + '</small>';
    });
  };
  if (bookForm) {
    bookForm.addEventListener('input', drawCoverPreviews);
    bookForm.addEventListener('change', drawCoverPreviews);
    bookForm.addEventListener('reset', () => setTimeout(drawCoverPreviews, 0));
    new MutationObserver(drawCoverPreviews).observe(bookForm, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('click', e => { if (e.target.closest('[data-edit], [data-review-submission], #newBook, #resetBook')) setTimeout(drawCoverPreviews, 60); });
    drawCoverPreviews();
  }
})();

/* Install the Admin Hub as its own app (VELLORA Admin). The button shows when
   the browser offers installation, always on phones, and hides once installed. */
(() => {
  const btn = document.querySelector('[data-av-install]');
  if (!btn) return;
  let prompt = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  /* Phones: the browser often never offers installation by itself (iPhone never
     does; Android may not when the main VELLORA app is already installed), so the
     button always shows there and falls back to a short how-to for that phone. */
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  if ((ios || android) && !standalone()) btn.hidden = false;
  const guide = () => {
    let d = document.getElementById('avInstallGuide');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'avInstallGuide';
      d.className = 'av-install-guide';
      d.setAttribute('aria-labelledby', 'avIgTitle');
      document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    }
    const notSafari = ios && /crios|fxios|edgios|opios/i.test(ua);
    const steps = ios
      ? (notSafari
        ? ['Open this page in <b>Safari</b>. iPhone only installs apps from Safari.', 'Tap the <b>Share</b> button at the bottom.', 'Choose <b>Add to Home Screen</b>, then <b>Add</b>.']
        : ['Tap the <b>Share</b> button at the bottom of Safari.', 'Scroll down and choose <b>Add to Home Screen</b>.', 'Keep the name <b>VELLORA Admin</b> and tap <b>Add</b>.'])
      : ['Tap the <b>&#8942;</b> menu at the top right of Chrome.', 'Choose <b>Add to Home screen</b> or <b>Install app</b>.', 'Tap <b>Install</b> and keep the name <b>VELLORA Admin</b>.'];
    d.innerHTML = '<div class="av-ig-card"><img src="icons/vellora-admin-192.png" alt="" width="76" height="76"><h2 id="avIgTitle">Install VELLORA Admin</h2><p>Add the Admin Hub to your home screen as its own app.</p><ol>' + steps.map(s => '<li><span>' + s + '</span></li>').join('') + '</ol><button type="button" data-close>Got it</button></div>';
    if (!d.open) d.showModal();
  };
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    prompt = e;
    if (!standalone()) btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!prompt) { guide(); return; }
    prompt.prompt();
    try { await prompt.userChoice; } catch (_) {}
    prompt = null;
    btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; prompt = null; });
})();
