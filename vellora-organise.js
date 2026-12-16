/* VELLORA organised home page: the same sections, grouped into four chapters that follow the menu
   (Discover, Library, My Shelf and Activity, Readers and Authors). Nothing is removed from the page
   and no data changes: sections are only put in a clearer order and given chapter labels.
   Remove this file and vellora-organise.css and the page returns to its old order. */
(() => {
  'use strict';
  const main = document.getElementById('main'); if (!main || !document.getElementById('library')) return;

  /* The reading order of the page. "ch:" entries are the chapter labels. */
  const ORDER = [
    'discover', 'featured', 'continueHome', 'editorsSelection',
    'ch:discover', 'recentlyPublished', 'recommendedShelf', 'discoverStories',
    'ch:library', 'library',
    'ch:reading', 'vxToday', 'myShelf', 'readingActivity',
    'ch:community', 'readerReviews', 'submitInvite'
  ];
  const CHAPTERS = {
    discover: ['01', 'Discover', ['recentlyPublished', 'recommendedShelf', 'discoverStories']],
    library: ['02', 'The Library', ['library']],
    reading: ['03', 'Your Reading', ['vxToday', 'myShelf', 'readingActivity']],
    community: ['04', 'Readers & Authors', ['readerReviews', 'submitInvite']]
  };
  const SHELF = ['savedShelf', 'offlineShelf', 'readingLists', 'recentShelf', 'continue'];

  const labels = {};
  Object.keys(CHAPTERS).forEach(key => {
    const [no, name] = CHAPTERS[key], el = document.createElement('div');
    el.className = 'vo-chapter'; el.dataset.vo = key; el.setAttribute('role', 'presentation');
    const b = document.createElement('b'); b.textContent = no; const s = document.createElement('span'); s.textContent = name; el.append(b, s);
    labels[key] = el;
  });
  const shown = el => el && !el.hidden && el.getClientRects().length > 0;
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  let busy = false, queued = 0;
  function arrange() {
    queued = 0; if (busy) return; busy = true;
    try {
      /* 1. the sections of the page */
      const kids = [...main.children].filter(c => !c.classList.contains('vo-chapter'));
      let last = -1;
      const rank = new Map(kids.map((c, i) => { const r = ORDER.indexOf(c.id); if (c.id && r >= 0) { last = r; return [c, r]; } return [c, last + .5 + i / 1000]; }));   /* anything unknown stays beside its neighbour */
      const list = kids.slice().sort((a, b) => rank.get(a) - rank.get(b));
      Object.keys(CHAPTERS).forEach(key => {
        const first = CHAPTERS[key][2].map(id => document.getElementById(id)).find(shown), label = labels[key];
        if (!first) { label.hidden = true; return; }
        label.hidden = false; list.splice(list.indexOf(first), 0, label);
      });
      const want = list.concat(Object.values(labels).filter(l => l.hidden));
      if (!same(want, [...main.children])) main.append(...want);

      /* 2. inside My Shelf: saved books first, then offline, lists and recently read */
      const shelf = document.getElementById('myShelf');
      if (shelf) {
        const parts = SHELF.map(id => document.getElementById(id)).filter(e => e && e.parentElement === shelf);
        const now = [...shelf.children].filter(c => parts.includes(c));
        if (!same(parts, now)) parts.forEach(p => shelf.appendChild(p));
        const jump = shelf.querySelector('.shelf-jump');
        if (jump) {
          const links = SHELF.map(id => jump.querySelector('a[href="#' + id + '"]')).filter(Boolean);
          if (!same(links, [...jump.children].filter(c => links.includes(c)))) links.forEach(a => jump.appendChild(a));
        }
      }
    } catch (e) { console.warn('VELLORA organise:', e); }
    busy = false;
  }
  const soon = () => { if (!queued) queued = setTimeout(arrange, 60); };

  arrange();
  new MutationObserver(soon).observe(main, { childList: true, attributes: true, attributeFilter: ['hidden'], subtree: false });
  addEventListener('vellora:library', soon);
  [800, 2500, 6000].forEach(ms => setTimeout(arrange, ms));
  document.documentElement.classList.add('vo-on');
})();
