/* VELLORA cinematic opening: a short 3D film before the landing screen, on the first visit to this device.
   A book arrives out of the dark, its cover opens, pages take flight, then gather into the two halves of
   the VELLORA cover, which is the existing landing screen. "Open the World" and the split are untouched.
   Everything is real 3D layers moved by one timeline. No libraries, no network requests, no data. */
(() => {
  'use strict';
  const KEY = 'vellora.intro.v1';
  const landing = document.getElementById('landing'), openBtn = document.getElementById('open');
  if (!landing || !openBtn) return;

  /* Stage 3 lead-in: a soft light that blooms from the button when it is pressed (styled in vellora-intro.css). */
  if (!landing.querySelector('.vi-bloom')) { const b = document.createElement('div'); b.className = 'vi-bloom'; b.setAttribute('aria-hidden', 'true'); landing.insertBefore(b, openBtn); }

  const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } };
  const remember = () => { try { localStorage.setItem(KEY, '1'); } catch (_) {} };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Only on a first visit, only when the landing screen is the page being shown, and never with reduced motion. */
  /* For checking the film by hand: add ?vi-t=3.2 to the address to hold it still at that second. */
  const hold = /[?&]vi-t=([\d.]+)/.exec(location.search);
  if (landing.hidden || !('requestAnimationFrame' in window) || (!hold && (calm || seen()))) return;

  /* ---------- helpers ---------- */
  const cl = x => x < 0 ? 0 : x > 1 ? 1 : x, pr = (t, a, b) => cl((t - a) / (b - a));
  const io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, out = x => 1 - Math.pow(1 - x, 3);
  const lerp = (a, b, k) => a + (b - a) * k;
  /* A smooth path through key values: it starts and ends at rest and never changes speed abruptly in between. */
  const track = keys => t => {
    const n = keys.length; if (t <= keys[0][0]) return keys[0][1]; if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 1; while (t > keys[i][0]) i++;
    const p1 = keys[i - 1][1], p2 = keys[i][1], m1 = i - 1 === 0 ? 0 : (p2 - keys[i - 2][1]) / 2, m2 = i === n - 1 ? 0 : (keys[i + 1][1] - p1) / 2;
    const u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
  };
  const rnd = (seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(20270117);
  const el = (cls, parent, tag) => { const e = document.createElement(tag || 'div'); e.className = cls; if (parent) parent.appendChild(e); return e; };
  const slow = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);

  /* ---------- the scene ---------- */
  const root = el('', null); root.id = 'vintro'; root.setAttribute('role', 'img'); root.setAttribute('aria-label', 'VELLORA opening animation');
  if (slow) root.classList.add('vi-lite');
  const night = el('vi-night', root), light = el('vi-light', night), rays = el('vi-rays', night), dust = el('vi-dust', root), stage = el('vi-stage', root), cam = el('vi-cam', stage);
  const vig = el('vi-vig', root), sweep = el('vi-sweep', root), flood = el('vi-flood', root), ring = el('vi-ring', root);
  const skip = el('vi-skip', root, 'button'); skip.type = 'button'; skip.textContent = 'Skip'; skip.setAttribute('aria-label', 'Skip the opening animation');

  const book = el('vi-book', cam), back = el('vi-back', book), spine = el('vi-side vi-spine', book), fore = el('vi-side vi-edge', book), foot = el('vi-side vi-edge vi-foot', book), head = el('vi-side vi-edge vi-foot', book), ribbon = el('vi-ribbon', book), spill = el('vi-spill', book), block = el('vi-block', book);
  /* A turning page is a chain of narrow strips, each hinged on the one before, so the page arcs like paper. */
  const STRIPS = slow ? 1 : 5;
  const leaves = Array.from({ length: slow ? 3 : 5 }, () => { const root = el('vi-leaf', book), strips = []; let parent = root; for (let k = 0; k < STRIPS; k++) { const st = el('vi-strip' + (k === 0 ? ' vi-first' : '') + (k === STRIPS - 1 ? ' vi-last' : ''), parent); strips.push({ e: st, sh: el('vi-sh', st) }); parent = st; } return { root, strips }; });
  const motes = Array.from({ length: slow ? 0 : 22 }, () => ({ e: el('vi-mote', cam), fx: rnd() * 2 - 1, fy: rnd() * 2 - 1, fz: rnd() }));
  motes.forEach(m => { m.e.style.animationDelay = (-rnd() * 4).toFixed(2) + 's'; });
  const cover = el('vi-cover', book), outF = el('vi-face vi-out', cover), inF = el('vi-face vi-in', cover);
  const mark = el('', outF, 'img'); mark.src = 'icons/vellora-mark-128.png'; mark.alt = ''; mark.decoding = 'async';
  el('', outF, 'b').textContent = 'VELLORA'; const sheen = el('vi-sheen', outF);

  let W = 0, H = 0, bw = 0, bh = 0, pages = [];
  function layout() {
    W = innerWidth; H = innerHeight; const tall = H > W * 1.05;
    /* phone (tall): a larger book in a narrow frame. tablet and desktop: sized from the height. */
    bw = Math.round(tall ? Math.min(W * .46, H * .23) : Math.min(H * .34, W * .2)); bh = Math.round(bw * 1.44);
    stage.style.perspective = Math.round(Math.max(760, Math.min(1500, Math.max(W, H) * .95))) + 'px';
    const box = (e, w, h, x) => { e.style.width = w + 'px'; e.style.height = h + 'px'; e.style.left = (x == null ? -w / 2 : x) + 'px'; e.style.top = -h / 2 + 'px'; };
    const d = Math.max(6, Math.round(bw * .075));   /* the thickness of the book */
    box(back, bw, bh); back.style.transform = 'translateZ(-' + d + 'px)';
    box(block, bw * .965, bh * .962); block.style.transform = 'translateZ(-1px)';
    box(spine, d, bh); spine.style.transform = 'translate3d(' + (-bw / 2) + 'px,0,' + (-d / 2) + 'px) rotateY(90deg)';
    box(fore, d, bh * .962); fore.style.transform = 'translate3d(' + (bw * .4825).toFixed(1) + 'px,0,' + (-d / 2) + 'px) rotateY(90deg)';
    box(foot, bw * .965, d); foot.style.transform = 'translate3d(0,' + (bh * .481).toFixed(1) + 'px,' + (-d / 2) + 'px) rotateX(90deg)';
    box(head, bw * .965, d); head.style.transform = 'translate3d(0,' + (-bh * .481).toFixed(1) + 'px,' + (-d / 2) + 'px) rotateX(90deg)';
    box(spill, bw * 3.4, bw * 3.4); spill.style.transform = 'translateZ(' + (-d - 3) + 'px)';
    box(ribbon, bw * .05, bh * .15); ribbon.style.left = (bw * .14).toFixed(1) + 'px'; ribbon.style.top = (bh * .47).toFixed(1) + 'px';
    box(cover, bw, bh, -bw / 2); cover.style.transformOrigin = '0 50%';
    const sw = bw / STRIPS;
    leaves.forEach(l => { box(l.root, bw, bh, -bw / 2); l.root.style.transformOrigin = '0 50%'; l.strips.forEach((st, k) => { st.e.style.width = (sw + .7).toFixed(2) + 'px'; st.e.style.left = (k ? sw : 0).toFixed(2) + 'px'; }); });
    motes.forEach((m, i) => { m.e.style.display = i >= (W < 600 ? 10 : 22) ? 'none' : ''; m.e.style.transform = 'translate3d(' + (m.fx * W * .75).toFixed(0) + 'px,' + (m.fy * H * .62).toFixed(0) + 'px,' + lerp(-1000, 320, m.fz).toFixed(0) + 'px)'; });
    root.classList.toggle('vi-dof', !slow && W >= 900);
    outF.style.fontSize = Math.max(9, bw * .085) + 'px';
    const want = slow ? 6 : W < 600 ? 8 : W < 1100 ? 11 : 14;
    if (pages.length !== want) {
      pages.forEach(p => p.e.remove());
      pages = Array.from({ length: want }, (_, j) => { const e = el('vi-page', cam); el('vi-paper', e); const gl = el('vi-gl', e), ink = el('vi-ink', e);
        return { e, ink, gl, side: j % 2 ? 1 : -1, fx: rnd() * 2 - 1, fy: rnd() * 2 - 1, fz: rnd(), rx: rnd() * 50 - 25, ry: rnd() * 90 - 45, rz: rnd() * 44 - 22, ph: rnd() * 6.28, sc: .78 + rnd() * .2 }; });
    }
    const pw = Math.round(bw * .9), ph = Math.round(bh * .9);
    pages.forEach(p => { p.w = pw; p.h = ph; box(p.e, pw, ph); p.e.style.fontSize = (pw * .13).toFixed(1) + 'px'; p.e.classList.toggle('vi-far', p.fz < .3); });
  }
  for (let i = 0; i < (slow ? 12 : 26); i++) { const d = el('', dust, 'i'); d.style.cssText = 'left:' + (rnd() * 100).toFixed(1) + '%;top:' + (12 + rnd() * 82).toFixed(1) + '%;--s:' + (.5 + rnd() * 1.6).toFixed(2) + ';--o:' + (.25 + rnd() * .5).toFixed(2) + ';--dx:' + (rnd() * 50 - 25).toFixed(0) + 'px;animation-duration:' + (7 + rnd() * 8).toFixed(1) + 's;animation-delay:' + (-rnd() * 12).toFixed(1) + 's'; }

  /* ---------- the film: 7 seconds ---------- */
  const END = 7.55;
  const camZ = track([[0, -1650], [1.7, -330], [3.1, -20], [4.7, 190], [5.8, 0]]);
  const camRY = track([[0, -48], [1.7, -24], [3.1, -9], [4.7, 9], [5.8, 0]]);
  const camRX = track([[0, 17], [1.7, 9], [3.1, 13], [4.7, 4], [5.8, 0]]);
  const camY = track([[0, 40], [1.7, 0], [3.1, 6], [4.7, -10], [5.8, 0]]);
  const bookRZ = track([[0, -9], [2.2, -2], [3.4, 0]]);

  function frame(t) {
    const lit = pr(t, 2.6, 3.8) * (1 - io(pr(t, 5.1, 6))); light.style.opacity = lit.toFixed(3); rays.style.opacity = (lit * .9).toFixed(3);
    /* ivory first; then night spreads out from the open book */
    const dusk = io(pr(t, 2.85, 4.5)); night.style.clipPath = night.style.webkitClipPath = dusk >= 1 ? 'none' : 'circle(' + (dusk * 125).toFixed(2) + '% at 50% 47%)'; night.style.visibility = dusk <= 0 ? 'hidden' : 'visible';
    root.classList.toggle('vi-day', dusk < .55); vig.style.opacity = (lerp(.18, 1, dusk) * (1 - .85 * io(pr(t, 5.45, 6.02)))).toFixed(3);
    root.classList.toggle('vi-end', t > 5.3);
    cam.style.transform = 'translate3d(0,' + camY(t).toFixed(1) + 'px,' + camZ(t).toFixed(1) + 'px) rotateX(' + camRX(t).toFixed(2) + 'deg) rotateY(' + camRY(t).toFixed(2) + 'deg)';
    /* the book: turns to face us, opens, then sinks away as its pages leave */
    const sink = io(pr(t, 3.9, 5.3));
    book.style.transform = 'translate3d(' + (bw * .18 * io(pr(t, 2, 3.4))).toFixed(1) + 'px,' + (sink * H * 1.05).toFixed(1) + 'px,' + (-sink * 700).toFixed(1) + 'px) rotateZ(' + bookRZ(t).toFixed(2) + 'deg) rotateX(' + (sink * 26).toFixed(2) + 'deg)';
    book.style.visibility = sink >= 1 ? 'hidden' : 'visible';
    const open = io(pr(t, 2.05, 3.55)); spill.style.opacity = (open * (1 - sink) * .9).toFixed(3);   /* warm light spills out as the book opens */
     cover.style.transform = 'translateZ(' + (bw * .014 + 1).toFixed(1) + 'px) rotateY(' + (-158 * open).toFixed(2) + 'deg)';
    ribbon.style.transform = 'translateZ(' + (-bw * .03).toFixed(1) + 'px) rotateX(' + (Math.sin(t * 1.7) * 7).toFixed(2) + 'deg)';
    sheen.style.opacity = (Math.sin(pr(t, 1.1, 2.4) * Math.PI) * .9).toFixed(3); sheen.style.transform = 'translateX(' + (lerp(-60, 60, pr(t, 1.1, 2.4))).toFixed(1) + '%)';
    leaves.forEach((l, i) => { const k = io(pr(t, 2.55 + i * .17, 3.75 + i * .17)), curl = STRIPS > 1 ? 13 * Math.sin(Math.PI * k) : 0;   /* the free edge trails behind while the page turns */
      l.root.style.transform = 'translateZ(' + (bw * .0022 * (i + 1)).toFixed(2) + 'px) rotateY(' + (-150 * k + i * 1.2 - curl * .6).toFixed(2) + 'deg)';
      l.strips.forEach((st, q) => { if (q) st.e.style.transform = 'rotateY(' + curl.toFixed(2) + 'deg)'; st.sh.style.opacity = (q / STRIPS * curl / 13 * .26).toFixed(3); }); });
    /* the pages: out of the book, adrift, then together as the two halves of the cover */
    const n = pages.length;
    pages.forEach((p, j) => {
      const a = out(pr(t, 3.15 + j * .075, 4.35 + j * .075)), g = io(pr(t, 5.1 + j * .02, 5.82 + j * .01)), g2 = io(pr(t, 5.45, 6.02)), drift = t - 3.2;
      const sx = p.fx * W * .56, sy = p.fy * H * .44, sz = lerp(-1150, 240, p.fz);
      const x0 = bw * .2, wob = Math.sin(drift * .9 + p.ph);
      let x = lerp(x0, sx, a) + wob * 10 * a, y = lerp(0, sy, a) + Math.cos(drift * .7 + p.ph) * 12 * a - (1 - a) * 6, z = lerp(14, sz, a);
      let rx = p.rx * a + wob * 4 * a, ry = lerp(-96, p.ry, a) + drift * 6 * a * (p.side), rz = p.rz * a, scx = lerp(.5, p.sc, a), scy = scx;
      const gx = p.side * W / 4, gsx = (W / 2 + 1.5) / p.w, gsy = (H + 2) / p.h;
      x = lerp(x, gx, g); y = lerp(y, 0, g); z = lerp(z, -(n - j) * .4, g); rx = lerp(rx, 0, g); ry = lerp(ry, 0, g); rz = lerp(rz, 0, g); scx = lerp(lerp(scx, .9, g), gsx, g2); scy = lerp(lerp(scy, .9, g), gsy, g2); p.e.classList.toggle('vi-flat', g > .6); 
      p.e.style.visibility = a <= 0 ? 'hidden' : 'visible';
      p.e.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,' + z.toFixed(1) + 'px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) rotateZ(' + rz.toFixed(2) + 'deg) scale(' + scx.toFixed(4) + ',' + scy.toFixed(4) + ')';
      p.gl.style.opacity = (Math.pow(Math.max(0, Math.cos((ry - 22) * Math.PI / 110)), 6) * .75 * a * (1 - g)).toFixed(3);   /* light catches a page as it turns towards us */
      p.ink.style.opacity = ((1 - p.fz) * .42 * a * (1 - g)).toFixed(3);   /* far pages sit in shadow */
    });
    /* hand over to the landing screen: it starts to draw itself as the film dissolves */
    const sw = pr(t, 5.95, 6.62); sweep.style.opacity = (Math.sin(sw * Math.PI) * .9).toFixed(3); sweep.style.backgroundPosition = lerp(135, -35, sw).toFixed(1) + '% 0';   /* a band of gold light crosses the ivory */
    /* the first half-second rises out of the dark; at the end ink floods the two ivory halves from the centre */
    const rise = 1 - pr(t, 0, .55), fl = io(pr(t, 6.2, 6.92));
    flood.style.opacity = fl > 0 ? '1' : rise.toFixed(3); flood.style.clipPath = flood.style.webkitClipPath = fl > 0 && fl < 1 ? 'circle(' + (fl * 75).toFixed(2) + '% at 50% 50%)' : 'none'; flood.style.visibility = fl > 0 || rise > 0 ? 'visible' : 'hidden';
    /* a thin gold edge rides the front of the ink, both times it spreads */
    { const ref = Math.hypot(W, H) / Math.SQRT2, R = dusk > 0 && dusk < 1 ? dusk * 1.25 * ref : fl > 0 && fl < 1 ? fl * .75 * ref : 0, cy = dusk < 1 ? H * .47 : H * .5;
      if (R > 0) { ring.style.display = 'block'; ring.style.width = ring.style.height = (2 * R).toFixed(1) + 'px'; ring.style.left = (W / 2 - R).toFixed(1) + 'px'; ring.style.top = (cy - R).toFixed(1) + 'px'; } else ring.style.display = 'none'; }
    if (t >= 6.8 && landing.classList.contains('vi-wait')) landing.classList.remove('vi-wait');
    root.style.opacity = (1 - io(pr(t, 6.97, END))).toFixed(3);
  }

  /* ---------- running, pausing, ending ---------- */
  let clock = 0, last = 0, raf = 0, ended = false, slowFrames = 0, startedAt = 0;
  const modalOpen = () => !!document.querySelector('dialog[open]');          /* the safety check may be on screen: the film waits for it */
  function tick(now) {
    raf = 0; if (ended) return;
    if (!last) last = now; const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (!modalOpen()) { clock += dt; if (!startedAt) startedAt = now; if (dt > .034 && clock > .6) { if (++slowFrames === 24) root.classList.add('vi-lite'); } }
    frame(clock);
    if (clock >= END) return finish(false);
    if (startedAt && now - startedAt > 16000 && !modalOpen()) return finish(false);   /* never let the film hold the site */
    raf = requestAnimationFrame(tick);
  }
  function finish(skipped) {
    if (ended) return; ended = true; cancelAnimationFrame(raf); remember();
    landing.classList.remove('vi-wait'); removeEventListener('resize', onResize); removeEventListener('keydown', onKey, true);
    const gone = () => { root.remove(); if (!landing.hidden && !modalOpen()) { try { openBtn.focus({ preventScroll: true }); } catch (_) {} } };
    if (skipped) { root.classList.add('vi-out-now'); setTimeout(gone, 520); } else gone();
  }
  const onResize = () => { layout(); if (!ended) frame(clock); };
  const onKey = e => { if (e.key === 'Escape' && !modalOpen()) { e.preventDefault(); finish(true); } };

  landing.classList.add('vi-wait');
  document.body.appendChild(root); layout(); frame(0);
  skip.addEventListener('click', () => finish(true));
  if (!hold && !modalOpen()) { try { skip.focus({ preventScroll: true }); } catch (_) {} }   /* keyboard users land on Skip; Escape also skips */
  addEventListener('resize', onResize); addEventListener('keydown', onKey, true);
  /* if the landing is opened or hidden by something else, step aside at once */
  new MutationObserver(() => { if (landing.hidden || landing.classList.contains('opening')) finish(true); }).observe(landing, { attributes: true, attributeFilter: ['hidden', 'class'] });
  if (hold) { clock = Math.min(END - .01, +hold[1]); frame(clock); return; }
  raf = requestAnimationFrame(tick);
})();
