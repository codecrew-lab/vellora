/* VELLORA motion system: one coordinated layer for the library, the submit
   page and the admin hub (vellora-motion.css holds the styles).

   - Presentation only: never intercepts navigation, data or app events, and
     never touches the manuscript opening (#landing) or the reader.
   - If this script does not run, nothing is hidden: hiding for a reveal
     starts only once body.vm-motion-ready is set here.
   - Reduced motion: no reveals, no light sweeps; everything simply shows. */
(() => {
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------------------------------------------------------- book covers
     A soft light travels across a cover when the pointer arrives (desktop).
     The light layer is added to a cover the first time it is hovered, so it
     costs nothing until then and disappears with the cover when lists redraw. */
  if (!reduceMotion && finePointer) {
    document.addEventListener('pointerover', event => {
      const cover = event.target.closest && event.target.closest('.card .cover, .featured .cover');
      if (!cover || cover.closest('#landing, .reader, [data-reader]') || cover.querySelector(':scope > .vm-sheen')) return;
      const sheen = document.createElement('span');
      sheen.className = 'vm-sheen';
      sheen.setAttribute('aria-hidden', 'true');
      cover.appendChild(sheen);
    }, { passive: true });
  }

  /* ---------------------------------------------------------- submit page
     Drag-and-drop feedback on the upload box, and a gentle entrance for the
     chapter just added (only that one; the list itself is redrawn by the page). */
  document.addEventListener('dragenter', event => {
    const box = event.target.closest && event.target.closest('.upload-box');
    if (box) box.classList.add('vm-drag');
  });
  ['dragleave', 'drop'].forEach(type => document.addEventListener(type, event => {
    const box = event.target.closest && event.target.closest('.upload-box');
    if (box && (type === 'drop' || !box.contains(event.relatedTarget))) box.classList.remove('vm-drag');
  }));
  if (!reduceMotion && typeof Element.prototype.animate === 'function') {
    document.addEventListener('click', event => {
      if (!event.target.closest || !event.target.closest('#addChapter')) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const items = document.querySelectorAll('#chapterList .chapter-item');
        const added = items[items.length - 1];
        if (added) added.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,.75,.22,1)' });
      }));
    });
  }

  /* ---------------------------------------------------------- header
     A soft shadow under the header once the page has scrolled (vellora-2.css). */
  const top = document.querySelector('body > .top');
  if (top) {
    let queued = false;
    const update = () => { queued = false; top.classList.toggle('v2-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  /* ---------------------------------------------------------- notifications
     VelloraToast('Saved', { error }) shows a short message (vellora-2.css).
     Only called after the real operation has happened. */
  const toast = (text, { error = false } = {}) => {
    let box = document.querySelector('.v2-toasts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'v2-toasts';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    const item = document.createElement('div');
    item.className = 'v2-toast' + (error ? ' error' : '');
    item.textContent = text;
    box.appendChild(item);
    while (box.children.length > 3) box.firstElementChild.remove();
    setTimeout(() => { item.classList.add('leaving'); setTimeout(() => item.remove(), reduceMotion ? 0 : 230); }, 2600);
  };
  window.VelloraToast = toast;

  // Saving a book to the shelf happens on this device at once (app.js stores
  // it during the click); confirm what actually happened afterwards.
  document.addEventListener('click', event => {
    const button = event.target.closest && event.target.closest('[data-fav-id]');
    if (!button) return;
    const id = String(button.dataset.favId);
    setTimeout(() => {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('vellora.favorites') || '[]').map(String).includes(id); } catch (_) {}
      if (saved !== null) toast(saved ? 'Saved to your shelf' : 'Removed from your saved books');
    }, 0);
  });

  /* ---------------------------------------------------------- app updates and connection
     Real browser events only: a new version of VELLORA taking over (the
     service worker activates it), and the connection dropping or returning. */
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    let told = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!told) { told = true; toast('VELLORA has been updated to the latest version.'); }
    });
  }
  window.addEventListener('offline', () => toast('You are offline. Books saved for offline reading still open.', { error: true }));
  window.addEventListener('online', () => toast('Back online.'));

  if (reduceMotion || !('IntersectionObserver' in window)) return;

  /* ---------------------------------------------------------- scroll reveals */
  const selector = [
    'body > .top',
    'body > .wrap > .top',
    'body > .wrap > header',
    '.wrap > header.hero',
    '.featured',
    '.discovery-section',
    '.bar',
    '.grid > .card',
    '.cont > .card',
    '.empty-state',
    /* Authentication controls these panels; never opacity-hide them behind an observer. */
    '.admin-card > form',
    '.admin-overview',
    '.submission-management',
    '.studio-heading',
    '.part-card',
    '.chapter-card',
    '.index-preview',
    '.upload-box',
    'body > .wrap > footer'
  ].join(',');

  const eligible = el => !el.closest('#landing, .reader, [data-reader], [hidden], [aria-hidden="true"]');
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('vm-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -36px 0px' });

  // What is on screen when the library first appears settles in top to
  // bottom; anything further down reveals as it scrolls into view.
  let order = 0;
  let sequenceOpen = true;
  let baseDelay = 0; // after the manuscript opening: wait for the panels to part
  const attach = (root = document) => {
    const matches = [];
    if (root.nodeType === 1 && root.matches && root.matches(selector)) matches.push(root);
    if (root.querySelectorAll) matches.push(...root.querySelectorAll(selector));
    matches.forEach((el, index) => {
      if (!eligible(el) || el.classList.contains('vm-reveal')) return;
      el.classList.add('vm-reveal');
      const box = sequenceOpen ? el.getBoundingClientRect() : null;
      if (box && box.top < innerHeight && box.bottom > 0) {
        el.style.setProperty('--vm-delay', baseDelay + Math.min(order++ * 80, 640) + 'ms');
      } else if (index % 4) {
        el.style.setProperty('--vm-delay', (index % 4) * 70 + 'ms');
      }
      observer.observe(el);
    });
  };

  let mutations = null;
  const start = () => {
    if (document.body.classList.contains('vm-motion-ready')) return;
    document.body.classList.add('vm-motion-ready');
    attach();
    // The first screenful is sequenced; later content uses the scroll rhythm.
    setTimeout(() => { sequenceOpen = false; }, 1600);
    mutations = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType !== 1 || !eligible(node)) return;
        if (node.matches && node.matches(selector)) attach(node.parentElement || document);
        else if (node.querySelectorAll) attach(node);
      }));
    });
    mutations.observe(document.body, { childList: true, subtree: true });
  };

  /* While the manuscript opening covers the screen, nothing is hidden or
     moved underneath it. The library begins to settle the moment the panels
     start to part (app.js adds .opening), so it is ready as they clear. */
  const landing = document.getElementById('landing');
  if (landing && !landing.hidden && !landing.classList.contains('opening')) {
    const watch = new MutationObserver(() => {
      if (landing.hidden || landing.classList.contains('opening')) {
        watch.disconnect();
        // Prepared at once (still covered by the panels), shown as they part.
        if (!landing.hidden) baseDelay = 380;
        start();
      }
    });
    watch.observe(landing, { attributes: true, attributeFilter: ['class', 'hidden'] });
  } else {
    start();
  }

  window.addEventListener('pagehide', () => {
    mutations && mutations.disconnect();
    observer.disconnect();
  }, { once: true });
})();
