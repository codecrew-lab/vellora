/* VELLORA liquid glass: liquid tabs, liquid rating, live download and magnetic buttons.
   Pure enhancement. Nothing here changes data, sign-in, the opening animation or how pages turn. */
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---- 1. Liquid tabs: a gold drop that follows the active section in the desktop navigation ---- */
  function tabs() {
    const nav = document.querySelector('.vn-links'); if (!nav) return;
    const links = [...nav.querySelectorAll('.tl[data-nav]')]; if (!links.length) return;
    const drop = document.createElement('span'); drop.className = 'vl-drop'; drop.setAttribute('aria-hidden', 'true');
    nav.prepend(drop); nav.classList.add('vl-on');
    let cur = null, timer = 0;
    const box = a => ({ l: a.offsetLeft, w: a.offsetWidth });
    const set = (l, w) => { drop.style.left = l + 'px'; drop.style.width = w + 'px'; };
    function go() {
      const a = links.find(x => x.classList.contains('active'));
      if (!a || !nav.offsetWidth) { drop.style.opacity = '0'; cur = null; return; }
      const t = box(a); drop.style.opacity = '1';
      if (!cur || calm || a === cur) { set(t.l, t.w); cur = a; return; }
      /* stretch across both tabs, then settle on the new one */
      const f = box(cur), l = Math.min(f.l, t.l), r = Math.max(f.l + f.w, t.l + t.w);
      cur = a; set(l, r - l); drop.style.transform = 'scaleY(.8)';
      clearTimeout(timer); timer = setTimeout(() => { const n = box(cur); set(n.l, n.w); drop.style.transform = ''; }, 230);
    }
    new MutationObserver(go).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', go);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
    go();
  }

  /* ---- 2. Liquid rating: the five stars of the review form fill with liquid gold ---- */
  function rating() {
    const group = document.querySelector('#reviewForm .review-stars'); if (!group) return;
    const labels = [...group.querySelectorAll('label')]; if (labels.length !== 5) return;
    const STAR = '50,6 62,36 95,38 69,58 78,91 50,72 22,91 31,58 5,38 38,36';
    group.classList.add('vl-stars');
    const fills = labels.map((lab, i) => {
      const span = lab.querySelector('span'); if (!span) return null;
      span.innerHTML = '<svg viewBox="0 0 100 100" focusable="false"><defs><clipPath id="vlc' + i + '"><polygon points="' + STAR + '"/></clipPath>' +
        '<linearGradient id="vlg' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e3ad"/><stop offset="1" stop-color="#b98d42"/></linearGradient></defs>' +
        '<g clip-path="url(#vlc' + i + ')"><rect width="100" height="100" fill="rgba(201,162,90,.14)"/><path fill="url(#vlg' + i + ')"/></g>' +
        '<polygon points="' + STAR + '" fill="none" stroke="#c9a25a" stroke-width="3.5" stroke-linejoin="round"/></svg>';
      return span.querySelector('g path');
    });
    if (fills.includes(null)) return;
    const chosen = () => { const c = group.querySelector('input:checked'); return c ? +c.value : 0; };
    const shown = [0, 0, 0, 0, 0]; let hover = 0, phase = 0, raf = 0;
    function tick() {
      raf = 0; phase += .1; const v = hover || chosen(); let moving = false;
      fills.forEach((f, i) => {
        const target = i < v ? 1 : 0;
        if (calm) shown[i] = target; else { shown[i] += (target - shown[i]) * .18; if (Math.abs(target - shown[i]) > .004) moving = true; else shown[i] = target; }
        const s = shown[i], y = 100 - s * 100, a = s > .02 && s < .98 ? 7 * Math.sin(phase + i) : 0;
        f.setAttribute('d', s <= 0 ? '' : 'M0 ' + y + ' Q 12 ' + (y - a) + ' 25 ' + y + ' T 50 ' + y + ' T 75 ' + y + ' T 100 ' + y + ' V100 H0Z');
      });
      if (moving) raf = requestAnimationFrame(tick);
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    labels.forEach((lab, i) => { lab.addEventListener('pointerenter', () => { hover = i + 1; kick(); }); lab.addEventListener('pointerleave', () => { hover = 0; kick(); }); });
    group.addEventListener('change', kick);
    const form = group.closest('form'); if (form) form.addEventListener('reset', () => setTimeout(kick, 0));
    kick();
  }

  /* ---- 3. Live download: the PDF button fills with gold and shows the percentage reported by vellora-pdf.js ---- */
  function download() {
    let go = null, base = null, top = null, target = 0, shown = 0, label = '', raf = 0, done = false, endTimer = 0;
    /* Animation frames stop in a background tab, so a timer backs them up and the count keeps moving. */
    const next = () => { if (raf) return; let ran = false; const run = () => { if (ran) return; ran = true; clearTimeout(t); frame(); }; raf = requestAnimationFrame(run) || 1; const t = setTimeout(run, 60); };
    const html = (n, text) => (n == null ? '' : '<b>' + n + '%</b>') + '<span>' + text + '</span>';
    function paint() {
      if (!go) return;
      if (!go.contains(base)) { go.textContent = ''; go.append(base, top); }           /* the PDF script may have rewritten the button's text */
      const n = Math.round(shown * 100), text = done && shown > .995 ? html(null, '✓ Saved to your device') : html(n, label);
      if (base.innerHTML !== text) { base.innerHTML = text; top.innerHTML = text; }
      go.style.setProperty('--vl-p', shown.toFixed(4)); top.style.clipPath = 'inset(0 ' + (100 - shown * 100).toFixed(2) + '% 0 0)';
    }
    function frame() {
      raf = 0; if (!go) return;
      shown += Math.max((target - shown) * (calm ? 1 : .09), Math.min(.004, target - shown)); if (shown > target) shown = target;
      paint();
      if (done && shown > .995) { go.classList.add('vl-done'); if (!endTimer) endTimer = setTimeout(reset, 2600); return; }
      next();
    }
    function reset() {
      clearTimeout(endTimer); endTimer = 0; raf = 0;
      if (go && go.classList.contains('vl-loading')) { go.classList.remove('vl-loading', 'vl-done'); go.style.removeProperty('--vl-p'); go.textContent = 'Download PDF'; }
      go = null; done = false; target = shown = 0;
    }
    addEventListener('vellora:pdf-progress', e => {
      const d = e.detail || {}; if (d.error) { reset(); return; }
      if (!go) {
        go = document.querySelector('.vpdf-go'); if (!go) return;
        base = document.createElement('span'); base.className = 'vl-t'; top = document.createElement('span'); top.className = 'vl-t vl-top'; top.setAttribute('aria-hidden', 'true');
        go.classList.add('vl-loading'); shown = 0; done = false;
        /* the words on the empty part of the button take whichever colour reads on its real background */
        const m = getComputedStyle(go).backgroundColor.match(/[\d.]+/g) || [], dark = m.length >= 3 && (m.length < 4 || +m[3] > .5) && (.299 * m[0] + .587 * m[1] + .114 * m[2]) < 128;
        base.style.color = dark ? '#f3e6c8' : '#24190d';
      }
      target = Math.max(target, Math.min(1, +d.p || 0)); if (d.label) label = d.label; if (d.done) { done = true; target = 1; }
      paint(); next();
    });
  }

  /* ---- 4. Magnetic buttons: every button leans a few pixels towards the pointer ---- */
  function magnet() {
    if (!fine || calm) return;
    const PICK = 'button, .btn, .tl, .tb, [role="button"], a.vn-submit, a.vn-submit-m';
    const SKIP = '#open, [data-no-magnet], .door';
    let el = null, tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    function frame() {
      raf = 0; if (!el) return;
      x += (tx - x) * .22; y += (ty - y) * .22; el.style.translate = x.toFixed(2) + 'px ' + y.toFixed(2) + 'px';
      if (Math.abs(tx - x) + Math.abs(ty - y) > .05) raf = requestAnimationFrame(frame);
    }
    function release() {
      if (!el) return; const e = el, from = x.toFixed(2) + 'px ' + y.toFixed(2) + 'px'; el = null; x = y = tx = ty = 0; e.style.translate = '';
      if (e.animate) e.animate([{ translate: from }, { translate: '0px 0px' }], { duration: 420, easing: 'cubic-bezier(.2, 1.7, .4, 1)' });
    }
    document.addEventListener('pointermove', e => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      let t = e.target && e.target.closest ? e.target.closest(PICK) : null;
      if (t && (t.disabled || t.closest(SKIP))) t = null;
      if (t && t !== el) { const r = t.getBoundingClientRect(); if (r.width > 440 || r.height > 130) t = null; }   /* leave big areas alone */
      if (t !== el) { release(); el = t; }
      if (!el) return;
      const r = el.getBoundingClientRect(), cx = r.left - x + r.width / 2, cy = r.top - y + r.height / 2;
      tx = Math.max(-8, Math.min(8, (e.clientX - cx) * .3)); ty = Math.max(-6, Math.min(6, (e.clientY - cy) * .3));
      if (!raf) raf = requestAnimationFrame(frame);
    }, { passive: true });
    document.addEventListener('pointerleave', release); addEventListener('blur', release); addEventListener('scroll', release, { passive: true });
  }

  /* ---- Save button: a small pop when a book is saved ---- */
  function savePop() {
    const b = document.getElementById('favoriteBook'); if (!b || calm) return;
    new MutationObserver(() => { if (b.getAttribute('aria-pressed') === 'true') { b.classList.remove('vl-pop'); void b.offsetWidth; b.classList.add('vl-pop'); } })
      .observe(b, { attributes: true, attributeFilter: ['aria-pressed'] });
  }

  function start() { [tabs, rating, download, magnet, savePop].forEach(f => { try { f(); } catch (e) { console.warn('VELLORA liquid:', e); } }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
