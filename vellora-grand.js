/* VELLORA grand edition: pointer details for the homepage on large screens.
   Styles live in vellora-design2.css (section 20).

   - Presentation only: never intercepts clicks, navigation, data or app
     events, and never touches the opening (#landing) or the reader.
   - Runs only with a fine pointer, at least 900px wide, and without
     reduced motion. Otherwise it does nothing at all.
   - Every update is batched into one animation frame and moves layers
     with transform/translate only. */
(() => {
  const mq = q => window.matchMedia && window.matchMedia(q).matches;
  if (mq('(prefers-reduced-motion: reduce)')) return;
  const big = () => mq('(min-width: 900px)') && mq('(hover: hover) and (pointer: fine)');

  /* the lamp that travels down the page (CSS moves it with the scroll) */
  if (document.getElementById('discover') && !document.querySelector('.d2-lamp')) {
    const lamp = document.createElement('div');
    lamp.className = 'd2-lamp';
    lamp.setAttribute('aria-hidden', 'true');
    document.body.prepend(lamp);
  }

  if (!mq('(hover: hover) and (pointer: fine)')) return;

  const hero = document.getElementById('discover');
  let frame = 0, px = 0, py = 0, sx = 0, sy = 0, inHero = false;

  /* ---------------------------------------------------------- hero */
  if (hero) {
    const atmos = hero.querySelector('.vh-atmos') || hero;
    const spot = document.createElement('span');
    spot.className = 'd2-spot';
    spot.setAttribute('aria-hidden', 'true');
    atmos.appendChild(spot);
    const mark = hero.querySelector('.vh-v');

    const paint = () => {
      frame = 0;
      // ease the light toward the pointer so it glides rather than jumps
      sx += (px - sx) * .18; sy += (py - sy) * .18;
      const r = atmos.getBoundingClientRect();
      spot.style.transform = `translate3d(${(sx - r.left).toFixed(1)}px, ${(sy - r.top).toFixed(1)}px, 0)`;
      if (mark) {
        const h = hero.getBoundingClientRect();
        const nx = (px - h.left) / h.width - .5, ny = (py - h.top) / h.height - .5;
        mark.style.translate = `${(nx * -34).toFixed(1)}px ${(ny * -22).toFixed(1)}px`;
      }
      if (inHero && (Math.abs(px - sx) > .5 || Math.abs(py - sy) > .5)) frame = requestAnimationFrame(paint);
    };
    hero.addEventListener('pointermove', e => {
      if (!big() || e.pointerType !== 'mouse') return;
      px = e.clientX; py = e.clientY;
      if (!inHero) { sx = px; sy = py; inHero = true; hero.classList.add('d2-lit'); }
      if (!frame) frame = requestAnimationFrame(paint);
    }, { passive: true });
    hero.addEventListener('pointerleave', () => {
      inHero = false;
      hero.classList.remove('d2-lit');
      if (mark) mark.style.translate = '';
    }, { passive: true });

    /* magnetic buttons: each pulls a few pixels toward the pointer */
    hero.querySelectorAll('.vh-actions .btn').forEach(btn => {
      btn.addEventListener('pointermove', e => {
        if (!big()) return;
        const r = btn.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / r.width, dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        btn.style.translate = `${(dx * 10).toFixed(1)}px ${(dy * 8).toFixed(1)}px`;
      }, { passive: true });
      btn.addEventListener('pointerleave', () => { btn.style.translate = ''; }, { passive: true });
    });
  }

  /* ---------------------------------------------------------- editor's cards
     The grid is redrawn by the page, so listen once on the document and add
     the glare layer to a card the first time it is hovered. */
  let tiltFrame = 0, tiltCard = null, tx = 0, ty = 0;
  const tilt = () => {
    tiltFrame = 0;
    if (!tiltCard) return;
    const r = tiltCard.getBoundingClientRect();
    const nx = (tx - r.left) / r.width, ny = (ty - r.top) / r.height;
    tiltCard.style.transform = `perspective(1000px) rotateX(${((.5 - ny) * 7).toFixed(2)}deg) rotateY(${((nx - .5) * 9).toFixed(2)}deg) translateY(-6px)`;
    tiltCard.style.setProperty('--gx', (nx * 100).toFixed(1) + '%');
    tiltCard.style.setProperty('--gy', (ny * 100).toFixed(1) + '%');
  };
  const release = card => {
    card.classList.remove('d2-tilt');
    card.style.transform = '';
  };
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const card = big() && e.target.closest ? e.target.closest('.ve-grid .ve-card') : null;
    if (card !== tiltCard) {
      if (tiltCard) release(tiltCard);
      tiltCard = card;
      if (card) {
        if (!card.querySelector(':scope > .d2-glare')) {
          const g = document.createElement('span');
          g.className = 'd2-glare';
          g.setAttribute('aria-hidden', 'true');
          card.appendChild(g);
        }
        card.classList.add('d2-tilt');
      }
    }
    if (!card) return;
    tx = e.clientX; ty = e.clientY;
    if (!tiltFrame) tiltFrame = requestAnimationFrame(tilt);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (tiltCard) { release(tiltCard); tiltCard = null; } }, { passive: true });
})();
