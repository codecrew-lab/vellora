/* VELLORA special feature: "Three True Stories", Featured by VELLORA.
   Presentation only. While it is on, it takes over the home hero (#discover): the three
   books stand on a lit stage, the chosen one comes forward, and the hero shows its title
   and a line from the book. The Editor's Selection hides, so no other story is featured.
   Titles and covers come from the live library; the quotes are copied exactly from the
   three published books. Nothing here writes to Supabase.
   To end the feature, set ON to false: the normal hero comes back. */
(() => {
  'use strict';
  if (window.VelloraSpotlight) return;
  const ON = true;
  const STORIES = [
    { id: '59839cfa-85ee-40f6-958e-3991ac05d29a', name: 'Zamin',
      quotes: [['I do not have to fit into one label.', 'Chapter 1 · More Than One Label'],
               ['One of my biggest dreams is to become a passenger-airline pilot.', 'Chapter 7 · A Dream Beyond the Clouds'],
               ['My story is still being written. And I am looking forward to the next page.', 'Chapter 8 · Still Becoming']] },
    { id: '62462abe-e333-4fe4-9e87-39bacb12c57b', name: 'Aysha Afrin',
      quotes: [['You may have your own little family now, Thatha, but you will always be my first home.', 'Chapter 6'],
               ['She looked like an angel.', 'Chapter 4'],
               ['I would just hold her a little longer.', 'Chapter 4']] },
    { id: 'bfc713e4-78ac-4b44-b573-7e7a4b045d4e', name: 'Zayan Nishad',
      quotes: [['I lost some people, but I never lost myself.', 'The final chapter · A New Beginning'],
               ['I failed an examination, but I didn’t want to fail in life.', 'Chapter 2'],
               ['Even one true friend who understands me is enough.', 'The final chapter · A New Beginning']] }
  ];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = s => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { i: 0, turns: [0, 0, 0], list: null, built: '', tok: 0 };
  const words = s => s.split(' ').map((w, k) => '<span style="--w:' + k + '">' + esc(w) + '</span>').join(' ');

  const pick = books => {
    if (!ON || !Array.isArray(books)) return null;
    const list = STORIES.map(s => ({ ...s, b: books.find(b => String(b.id) === s.id) }));
    return list.every(x => x.b) ? list : null;
  };

  function cleanup() {
    const d = $('#discover'); if (!d || !d.classList.contains('vsp-on')) return;
    d.classList.remove('vsp-on', 'vsp-hold'); d.removeAttribute('data-vsp');
    document.querySelectorAll('.vsp-tabs').forEach(el => el.remove());
    ['#vhTitle', '#vhDesc', '#vhEyebrow', '#vhBy'].forEach(s => { const el = $(s); if (el) el.style.minHeight = ''; });
    state.built = '';
  }

  function build(list, cover) {
    const stage = $('#vhStage');
    stage.innerHTML =
      '<div class="vsp" role="group" aria-label="Three true stories, featured by VELLORA">' +
        '<span class="vsp-beam" aria-hidden="true"></span><span class="vsp-dust" aria-hidden="true"></span>' +
        '<div class="vsp-seal" aria-hidden="true"><svg viewBox="0 0 120 120"><defs><path id="vspRing" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs><circle cx="60" cy="60" r="56"/><circle class="vsp-seal-in" cx="60" cy="60" r="33"/><text class="vsp-ring"><textPath href="#vspRing">FEATURED BY VELLORA · THREE TRUE STORIES ·</textPath></text><text class="vsp-v" x="60" y="72" text-anchor="middle">V</text></svg></div>' +
        '<div class="vsp-books">' + list.map((x, i) =>
          '<button type="button" class="vsp-book" data-vsp-i="' + i + '" aria-label="True story ' + (i + 1) + ' of 3: ' + esc(x.b.title) + ' by ' + esc(x.name) + '">' +
            '<span class="vsp-cover">' + cover(x.b) + '<span class="vsp-gloss" aria-hidden="true"></span></span>' +
            '<span class="vsp-plate" aria-hidden="true"><small>0' + (i + 1) + '</small>' + esc(x.name) + '</span>' +
          '</button>').join('') + '</div>' +
        '<span class="vsp-floor" aria-hidden="true"></span>' +
      '</div>';
    stage.removeAttribute('aria-hidden');

    let tabs = document.querySelector('.vsp-tabs');
    if (!tabs) { tabs = document.createElement('div'); tabs.className = 'vsp-tabs'; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Choose a true story'); }
    tabs.innerHTML = list.map((x, i) => '<button type="button" class="vsp-tab" data-vsp-i="' + i + '"><small>0' + (i + 1) + ' · True story</small><b>' + esc(x.b.title) + '</b><span>' + esc(x.name) + '</span><i aria-hidden="true"></i></button>').join('');
    $('#vhActions').insertAdjacentElement('afterend', tabs);
    state.built = list.map(x => x.id + x.b.title + x.b.cover_url).join('|');
  }

  // Each book's place on the stage: the chosen one in front, the other two turned in at the sides.
  function place(i) {
    document.querySelectorAll('.vsp-book').forEach(el => {
      const k = +el.dataset.vspI, rel = (k - i + 3) % 3;
      el.dataset.pos = rel === 0 ? 'front' : rel === 1 ? 'right' : 'left';
    });
  }

  function show(i, user) {
    const list = state.list; if (!list) return;
    const x = list[i], b = x.b, d = $('#discover');
    const q = x.quotes[state.turns[i] % x.quotes.length];
    state.i = i; d.dataset.vsp = String(i); place(i);
    document.querySelectorAll('[data-vsp-i]').forEach(el => { const on = +el.dataset.vspI === i; el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); });
    const mins = Number(b.reading_time_minutes) || 0;
    const fill = () => {
      $('#vhEyebrow').textContent = 'Featured by VELLORA · 0' + (i + 1) + ' / 03';
      $('#vhTitle').textContent = b.title || 'Untitled';
      $('#vhBy').innerHTML = 'by <b>' + esc(x.name) + '</b><span>A true story</span>' + (mins ? '<span>' + mins + ' min read</span>' : '');
      $('#vhDesc').innerHTML = '<q class="vsp-q">' + words(q[0]) + '</q><cite class="vsp-cite">From ' + esc(q[1]) + '</cite>';
      $('#vhActions').innerHTML = '<button type="button" class="btn" data-read-id="' + esc(b.id) + '"><span>Read now</span></button><button type="button" class="btn secondary" data-id="' + esc(b.id) + '">Discover more</button>';
    };
    const els = ['#vhEyebrow', '#vhTitle', '#vhBy', '#vhDesc'].map(s => $(s));
    const tok = ++state.tok;
    const drop = el => el.getAnimations().forEach(a => a.id === 'vsp' && a.cancel());
    if (reduce || !user) { els.forEach(drop); fill(); reserve(); return; }
    // The old story fades up and away, then the new one arrives line by line. The space is
    // reserved for the tallest title and quote, so nothing below the hero ever moves.
    els.forEach(el => { drop(el); const a = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 240, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }); a.id = 'vsp'; });
    setTimeout(() => {
      if (tok !== state.tok) return;
      els.forEach(drop); fill(); reserve();
      els.forEach((el, k) => { const a = el.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 640, delay: k * 70, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); a.id = 'vsp'; });
    }, 250);
  }

  // Reserve the height of the tallest title and quote, so switching stories never shifts the page.
  // Measured in one go and remembered: measuring at every change froze slower phones for seconds.
  let reserved = '';
  function reserve(force) {
    const list = state.list; if (!list || !$('#discover.vsp-on')) return;
    const key = innerWidth + '|' + state.built; if (force !== true && key === reserved) return;
    const sets = [['#vhTitle', list.map(x => esc(x.b.title || ''))],
     ['#vhDesc', list.flatMap(x => x.quotes.map(q => '<q class="vsp-q">' + esc(q[0]) + '</q><cite class="vsp-cite">From ' + esc(q[1]) + '</cite>'))],
     ['#vhEyebrow', [1, 2, 3].map(n => 'Featured by VELLORA · 0' + n + ' / 03')],
     ['#vhBy', list.map(x => { const m = Number(x.b.reading_time_minutes) || 0; return 'by <b>' + esc(x.name) + '</b><span>A true story</span>' + (m ? '<span>' + m + ' min read</span>' : ''); })]]
      .map(([sel, htmls]) => ({ el: $(sel), htmls })).filter(o => o.el && o.el.parentNode);
    sets.forEach(o => { const cs = getComputedStyle(o.el), pw = o.el.parentNode.clientWidth; o.mw = Math.min(pw, parseFloat(cs.maxWidth) || pw); });
    sets.forEach(o => { o.copies = o.htmls.map(h => {
      const c = o.el.cloneNode(false); c.removeAttribute('id'); c.innerHTML = h;
      c.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;min-height:0;animation:none;width:auto;max-width:' + o.mw + 'px';
      return c; }); o.el.parentNode.append(...o.copies); });
    sets.forEach(o => { o.m = Math.max(0, ...o.copies.map(c => c.getBoundingClientRect().height)); });
    sets.forEach(o => { o.copies.forEach(c => c.remove()); if (o.m) o.el.style.minHeight = Math.ceil(o.m) + 'px'; });
    reserved = key;
  }
  let rT = 0;
  addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(reserve, 160); }, { passive: true });
  if (document.fonts) { document.fonts.ready.then(() => reserve(true)); document.fonts.addEventListener('loadingdone', () => setTimeout(() => reserve(true), 50)); }

  function wire() {
    const d = $('#discover'); if (!d || d.dataset.vspWired) return; d.dataset.vspWired = '1';
    d.addEventListener('click', e => {
      if (!d.classList.contains('vsp-on')) return;
      const el = e.target.closest('[data-vsp-i]'); if (!el) return;
      const i = +el.dataset.vspI;
      if (i === state.i) { if (el.classList.contains('vsp-book')) { const r = d.querySelector('#vhActions [data-id]'); r && r.click(); } return; }
      state.turns[i]++; show(i, true);
    });
    // The gold line under the chosen tab is the timer: when it fills, the next story comes forward.
    d.addEventListener('animationend', e => {
      if (!e.target.matches('.vsp-tab.on i') || !d.classList.contains('vsp-on')) return;
      const n = (state.i + 1) % 3; state.turns[n]++; show(n, true);
    });
    const hold = on => d.classList.toggle('vsp-hold', on);
    d.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold(true); });
    d.addEventListener('pointerleave', () => hold(false));
    d.addEventListener('focusin', () => hold(true));
    d.addEventListener('focusout', () => setTimeout(() => hold(d.contains(document.activeElement)), 0));
  }

  window.VelloraSpotlight = {
    isOn: books => !!pick(books),
    drawHero(books, cover) {
      const list = pick(books);
      if (!list || typeof cover !== 'function') { cleanup(); return false; }
      const d = $('#discover'); if (!d) return false;
      state.list = list; d.classList.add('vsp-on'); d.classList.remove('vh-empty'); wire();
      const key = list.map(x => x.id + x.b.title + x.b.cover_url).join('|');
      if (state.built !== key || !document.querySelector('.vsp')) build(list, cover);
      show(state.i, false); reserve();
      return true;
    }
  };
})();
