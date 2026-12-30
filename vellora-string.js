/* VELLORA 2027: the string. Every row of books hangs from a string and swings when it is moved.
   Decoration only: no data, no network, no change to what a tap does. The browser does the scrolling,
   each book is moved with one transform, and the whole engine sleeps when nothing is moving. */
(() => {
  'use strict';
  const root = document.documentElement, $ = id => document.getElementById(id);
  // the pages and windows that hold strings: the library, the book window and the Author Studio
  const hosts = ['main', 'dlg', 'studio'].map($).filter(Boolean);
  if (!hosts.length || !root.classList.contains('v27')) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // where books hang: the row, the thing that hangs, and how freely it swings
  const PLACES = [
    ['.vsp-books', '.vsp-book', 1, 'hero'], ['#vhStage', '.vh-book', 1, 'hero'],
    ['.vp-list', 'li', 1], ['.cont', '.book-card', 1], ['#grid', '.book-card', .45],
    ['.genre-tiles', '.genre-tile', .6], ['.ve-grid', '.ve-card', .3], ['.vr-main', '.vr-cover', .8],
    ['#readingDiaryEntries', '.vd-page', .3], ['.vx-li-row', '.vx-li', .9],
    ['#dCover', '.cover', 1, 'again'], ['.vseries-list', '.vseries-book', .8, 'again'],
    ['.as-covers .covers', 'label', .8], ['.sg-book', '.cover', 1], ['#vsDone', '.vs-book, .vstr-loose', 1, 'again'],
    ['.vbg-grid', '.vbg-medal', 1], ['.vstr-none', '.vstr-loose', 1.5]
  ];
  const H = 1 / 120, cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const TOP = 70, LH = 230; // the canvas leaves room for the string to jump up and be pulled down
  const matte = document.createElement('div'); matte.className = 'vmatte'; matte.setAttribute('aria-hidden', 'true'); document.body.prepend(matte); // the drifting matte colour behind the page
  let ink = {}; const colours = () => { const s = getComputedStyle(root), g = n => s.getPropertyValue(n).trim(); ink = { shade: g('--rope-shade'), edge: g('--rope-edge'), rope: g('--rope'), lit: g('--rope-lit'), pin: g('--peg-line') }; };
  const all = new Set(), byBox = new Map();
  let quality = 0, raf = 0, last = 0, acc = 0, frames = 0, slow = 0, pageV = 0, pageY = scrollY, pageT = 0;

  class Row {
    constructor(box, sel, free, kind) {
      const hero = kind === 'hero'; this.again = kind === 'again'; // again: the drop plays each time it is opened
      Object.assign(this, { box, sel, free, hero, items: [], lines: [], vis: false, awake: false, fresh: true, v: 0, sx: 0, st: 0, stale: true });
      box.classList.add('vstr'); if (hero) box.classList.add('vstr-hero');
      io.observe(box); ro.observe(box);
      if (!hero) box.addEventListener('scroll', () => {
        const t = performance.now(), x = box.scrollLeft, dt = Math.max(8, t - this.st);
        if (t - this.st < 120) this.v = this.v * .5 + cl((this.sx - x) / dt * 1000, -4200, 4200) * .5;
        this.sx = x; this.st = t; this.wake();
      }, { passive: true });
      box.addEventListener('pointerdown', e => this.down(e));
      box.addEventListener('pointermove', e => this.pluck(e), { passive: true });
      box.addEventListener('touchmove', e => { if (pull && e.cancelable) e.preventDefault(); }, { passive: false });
    }
    low() { for (const i of this.items) i.lo = i.el.getAttribute('aria-current') === 'true' || i.el.querySelector(':scope > input:checked') ? (innerWidth < 700 ? 11 : 15) : 0; } // the chosen one hangs lower
    sync() { // the books in this row changed
      const els = [...this.box.querySelectorAll(this.sel)].filter(e => e.closest('.vstr') === this.box);
      if (els.length === this.items.length && els.every((e, i) => e === this.items[i].el) && this.lines.every(l => l.svg.isConnected)) return;
      const old = new Map(this.items.map(i => [i.el, i]));
      this.items = els.map((el, i) => old.get(el) || { el, i, lo: 0, x: 0, w: 0, top: 0, rest: 0, y: 0, vy: 0, a: 0, va: 0, dx: 0, vx: 0, tw: 0, vt: 0, h: 0, xv: 0, s: 1, sv: 0, k: 5.6 + (i * 37 % 7) * .16 });
      els.forEach(el => { el.classList.add('vstr-item'); if (!el.querySelector(':scope>.vstr-peg')) { const p = document.createElement('i'); p.className = 'vstr-peg'; p.setAttribute('aria-hidden', 'true'); el.append(p); } });
      this.low(); if (this.again) this.fresh = true;
      this.stale = true; if (this.vis) this.show();
    }
    measure() {
      this.stale = false; this.lines.forEach(l => l.svg.remove()); this.lines = [];
      if (!this.items.length) return;
      const phone = this.phone = innerWidth < 700, box = this.box, W = this.hero ? box.clientWidth : Math.max(box.clientWidth, box.scrollWidth);
      this.W = W; this.cw = box.clientWidth; this.sx = box.scrollLeft; this.rail = !this.hero && box.scrollWidth > box.clientWidth + 4; box.classList.toggle('vstr-rail', this.rail);
      const rows = [];
      if (this.hero) {
        this.items.forEach(i => { i.w = i.el.offsetWidth; i.h = i.w * 1.5; i.top = phone ? 26 : 40; i.x = i.x || W / 2; });
        rows.push(this.items.slice());
      } else {
        const pos = this.items.map(i => [i.el.offsetLeft + i.el.offsetWidth / 2, i.el.offsetTop, i.el.offsetWidth]);
        this.items.forEach((i, n) => { [i.x, i.top, i.w] = pos[n]; i.h = Math.min(i.el.offsetHeight, i.w * 1.5); const r = rows[rows.length - 1]; if (r && Math.abs(r[0].top - i.top) < 12) r.push(i); else rows.push([i]); });
      }
      const sagMax = this.rail ? 0 : cl(W * .012, 4, 14);
      rows.forEach(items => {
        const up = phone ? 7 : 10, y0 = items[0].top - up, svg = document.createElement('canvas'), R = Math.min(phone ? 2 : 1.5, devicePixelRatio || 1, 4000 / W);
        svg.className = 'vstr-line'; svg.setAttribute('aria-hidden', 'true'); svg.width = Math.round(W * R); svg.height = Math.round(LH * R);
        svg.style.cssText = 'width:' + W + 'px;height:' + LH + 'px;top:' + (y0 - TOP) + 'px';
        const line = { items, svg, c: svg.getContext('2d'), R, y0, mid: new Float32Array(items.length + 1), mv: new Float32Array(items.length + 1) };
        items.forEach(i => { i.rest = this.hero ? 0 : sagMax * 4 * cl(i.x / W, 0, 1) * (1 - cl(i.x / W, 0, 1)); });
        this.sag = sagMax; box.append(svg); this.lines.push(line);
      });
      if (this.hero) this.aim(this.fresh || calm.matches);
      this.paint();
    }
    aim(now) { // featured books: the chosen one in the middle, the others beside it on the same string
      const W = this.W, gap = Math.min(W * .345, (this.items[0].w || 200) * 1.02);
      this.items.forEach(i => {
        const d = i.el.dataset.pos || (i.el.classList.contains('b1') ? 'left' : i.el.classList.contains('b2') ? 'right' : 'front');
        i.tx = W / 2 + (d === 'left' ? -gap : d === 'right' ? gap : 0); i.ts = d === 'front' ? 1 : .72;
        if (now) { i.x = i.tx; i.s = i.ts; i.xv = i.sv = 0; }
      });
    }
    show() {
      if (this.stale) this.measure();
      if (!this.items.length) return;
      if (this.fresh) { this.fresh = false; if (!calm.matches) this.items.forEach(i => { const d = (i.i % 2) * 2 - 1, big = this.again && this.items.length < 4; i.y = big ? -110 : -34 - (i.i % 3) * 14; i.a = d * (big ? .3 : .2) * this.free; i.vt = d * 2.4 * this.free; }); this.arrive(); }
      this.wake();
    }
    arrive() { // something new since last time comes down from higher up: a finished book, a fresh badge
      if (calm.matches) return; let i = null;
      if (this.box.id === 'readingDiaryEntries') { try { const n = window.VelloraDiary.all().sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at))[0], id = String(n.book_id), k = 'vellora.string.diary'; if (localStorage.getItem(k) !== id) { localStorage.setItem(k, id); i = [this.items[0]]; } } catch (_) {} }
      else if (this.box.classList.contains('vbg-grid')) i = this.items.filter(o => o.el.closest('.vbg-new'));
      if (i) i.forEach(o => { o.y = -170; o.a = .34 * this.free; o.vt = 3; });
    }
    kick(y, a) { this.items.forEach((i, n) => { i.vy += y; i.va += (n % 2 ? -a : a); }); this.wake(); }
    wake() { if (calm.matches) { if (this.hero) { this.aim(true); this.paint(); } else this.rest(); return; } if (!this.vis) return; if (!this.awake) { this.awake = true; } if (!raf) { last = performance.now(); acc = 0; raf = requestAnimationFrame(loop); } }
    rest() { this.awake = false; this.v = 0; this.items.forEach(i => { i.y = i.lo; i.vy = i.a = i.va = i.dx = i.vx = i.tw = i.vt = 0; if (this.hero) { i.x = i.tx; i.s = i.ts; i.xv = i.sv = 0; } }); this.lines.forEach(l => { l.mid.fill(0); l.mv.fill(0); }); this.paint(true); }
    near(i) { return !this.rail || (i.x + i.w > this.sx - 160 && i.x - i.w < this.sx + this.cw + 160); }
    step() { // one 1/120 s step: springs along the string, a pendulum and a twist for every book, and books that knock together
      const u = this.v, f = this.free, held = pull && pull.row === this ? pull : null;
      let e = held || Math.abs(u) > 12 || (!quality && Math.abs(pageV) > 40) ? 1 : 0;
      const lift = quality ? 0 : cl(pageV * .013, -30, 30) * (f > .5 ? 1 : .55), sway = quality ? 0 : cl(pageV * .00009, -.13, .13);
      for (const l of this.lines) {
        const it = l.items, n = it.length;
        for (let j = 0; j < n; j++) {
          const i = it[j]; if (!this.near(i)) { if (i.vy || i.a || i.dx || i.tw) i.y = i.lo, i.vy = i.a = i.va = i.dx = i.vx = i.tw = i.vt = 0; continue; }
          let mv = u;
          if (this.hero) { i.xv += ((i.tx - i.x) * 38 - i.xv * 8.6) * H; i.x += i.xv * H; i.sv += ((i.ts - i.s) * 38 - i.sv * 10) * H; i.s += i.sv * H; mv = i.xv * 1.5; if (Math.abs(i.xv) > 2 || Math.abs(i.tx - i.x) > .3) e = 1; }
          const p = j ? it[j - 1] : null, q = j < n - 1 ? it[j + 1] : null, y = i.y - i.lo, ny = ((p ? p.y - p.lo : 0) + (q ? q.y - q.lo : 0)) / 2, nx = ((p ? p.dx : 0) + (q ? q.dx : 0)) / 2;
          if (held && held.i === i) {
            i.vy += ((held.ty - i.y) * 520 - i.vy * 34) * H; i.vx += ((held.tx - i.dx) * 520 - i.vx * 34) * H;
          } else {
            i.vy += ((lift - y) * 78 + (ny - y) * 230 - i.vy * 3.5) * H; i.vx += (-i.dx * 90 + (nx - i.dx) * 150 - i.vx * 3.8) * H;
          }
          i.y += i.vy * H; i.dx += i.vx * H;
          const side = (i.i % 2) * 2 - 1, want = cl((mv + i.vx * 1.4) * .0003, -.62, .62) * f + sway * side * f;
          i.va += ((want - i.a) * i.k * i.k - i.va * 1.35) * H; i.a += i.va * H;
          i.vt += ((cl(-mv * .0005, -.85, .85) * f - i.tw) * 46 - i.vt * 1.9) * H; i.tw += i.vt * H;
          if (Math.abs(i.y - i.lo) > .3 || Math.abs(i.vy) > 4 || Math.abs(i.a) > .003 || Math.abs(i.va) > .016 || Math.abs(i.dx) > .15 || Math.abs(i.vx) > 2 || Math.abs(i.tw) > .006 || Math.abs(i.vt) > .03) e = 1;
        }
        for (let j = 1; j < n; j++) { // neighbours that touch push each other away
          const a = it[j - 1], b = it[j]; if (this.hero ? Math.abs(b.xv) > 60 || Math.abs(a.xv) > 60 : !this.near(b)) continue;
          const L = b.x > a.x ? a : b, R = L === a ? b : a, min = (L.w * L.s + R.w * R.s) / 2 + 3, base = R.x - L.x;
          if (base < min) continue; // side by side only
          const o = min - (base + R.dx - L.dx - (Math.sin(R.a) * R.h - Math.sin(L.a) * L.h) * .62);
          if (o > 0) { const h = Math.max(80, (L.h + R.h) / 2), k = Math.min(o, 60) / h * 520 * H, hit = (L.va - R.va) < 0 ? (R.va - L.va) * .16 : 0; L.va += k + hit; R.va -= k + hit; L.vt += k * 1.1; R.vt -= k * 1.1; }
        }
        for (let j = 0; j <= n; j++) { l.mv[j] += (-l.mid[j] * 700 + ((j ? l.mid[j - 1] : 0) + (j < n ? l.mid[j + 1] : 0)) * 190 - l.mv[j] * 4.2) * H; l.mid[j] += l.mv[j] * H; if (Math.abs(l.mid[j]) > .2 || Math.abs(l.mv[j]) > 8) e = 1; }
      }
      this.v *= .972; return e;
    }
    paint(all) {
      for (const l of this.lines) {
        const it = this.hero ? l.items.slice().sort((a, b) => a.x - b.x) : l.items;
        for (const i of it) {
          const on = this.vis && this.near(i); if (on !== i.on) { i.on = on; i.el.style.willChange = on ? 'transform' : ''; } if (!all && i.done && !on) continue; i.done = true;
          const x = this.hero ? i.x - i.w / 2 + i.dx : i.dx, y = (this.hero ? i.top : i.rest) + i.y;
          let t = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; if (this.hero) t += ' scale(' + i.s.toFixed(3) + ')';
          if (i.a) t += ' rotate(' + i.a.toFixed(4) + 'rad)'; if (Math.abs(i.tw) > .004) t += ' perspective(900px) rotateY(' + cl(i.tw, -1, 1).toFixed(3) + 'rad)';
          i.el.style.transform = t;
        }
        this.rope(l, it);
      }
    }
    rope(l, it) { // the string itself, drawn on a small canvas: no page layout, no style work
      const c = l.c, R = l.R, W = this.W, m = this.phone ? .64 : 1, rail = this.rail;
      const a = rail ? Math.max(0, this.sx - 180) : 0, b = rail ? Math.min(W, this.sx + this.cw + 180) : W;
      c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, LH);
      const line = oy => {
        let px = rail ? -60 : 5, py = rail ? 0 : -4; c.beginPath(); c.moveTo(px, TOP + py + oy);
        const to = (x, y, k) => { if (x >= a - 260 && px <= b + 260) c.quadraticCurveTo((px + x) / 2, TOP + (py + y) / 2 + 2.5 + l.mid[k] + oy, x, TOP + y + oy); else c.moveTo(x, TOP + y + oy); px = x; py = y; };
        for (let k = 0; k < it.length; k++) to(it[k].x + it[k].dx, it[k].rest + it[k].y, k);
        to(rail ? W + 60 : W - 5, rail ? 0 : -4, it.length); c.stroke();
      };
      c.lineJoin = c.lineCap = 'round';
      if (quality < 2 || !this.awake) { c.strokeStyle = ink.shade; c.lineWidth = 4 * m; line(8 * m); }
      c.strokeStyle = ink.edge; c.lineWidth = 4.4 * m; line(0); c.strokeStyle = ink.rope; c.lineWidth = 2.8 * m; line(0);
      if (quality < 3 || !this.awake) { c.lineCap = 'butt'; c.strokeStyle = ink.lit; c.lineWidth = 1.7 * m; c.setLineDash([4.5 * m, 5 * m]); line(-.3); c.setLineDash([]); }
      if (!rail) for (const x of [5, W - 5]) { c.beginPath(); c.arc(x, TOP - 4, 4 * m + .4, 0, 7); c.fillStyle = ink.lit; c.fill(); c.strokeStyle = ink.pin; c.lineWidth = 1.5; c.stroke(); }
    }
    hit(e) { // which gap of which string is the pointer near
      const r = this.box.getBoundingClientRect(), x = e.clientX - r.left + this.box.scrollLeft, y = e.clientY - r.top;
      return { x, y, r };
    }
    pluck(e) {
      if (e.pointerType !== 'mouse' || calm.matches || drag) return;
      const { x, y } = this.hit(e), was = this.my; this.my = y; if (was === undefined) return;
      for (const l of this.lines) if ((was - l.y0) * (y - l.y0) < 0) { let k = 0; while (k < l.items.length && l.items[k].x < x) k++; l.mv[k] += cl(e.movementY * 60, -900, 900); this.wake(); }
      const el = e.target.closest?.('.vstr-item'); if (el !== this.over) { this.over = el; const i = el && this.items.find(o => o.el === el); if (i) { i.va += cl(e.movementX * .07, -1.1, 1.1) * this.free; i.vt += cl(e.movementX * .1, -1.6, 1.6) * this.free; this.wake(); } }
    }
    down(e) {
      if (e.button) return;
      const el = e.target.closest('.vstr-item'), i = el && this.items.find(o => o.el === el), touch = e.pointerType !== 'mouse';
      if (i && !calm.matches) { const r = el.getBoundingClientRect(), k = (r.left + r.width / 2 - e.clientX) / r.width; i.vy += 170; i.va += k * 2.2 * this.free; i.vt -= k * 4 * this.free; this.wake(); }
      drag = { row: this, i, touch, id: e.pointerId, x: e.clientX, y: e.clientY, s: this.box.scrollLeft, lx: e.clientX, lt: performance.now(), v: 0, on: false };
      // a finger holds a book for a moment, then can pull it; a quick swipe still scrolls the page
      if (touch && i && !calm.matches) drag.hold = setTimeout(() => { if (drag && !drag.on && drag.i === i) { grab(drag); try { navigator.vibrate && navigator.vibrate(12); } catch (_) {} } }, 230);
    }
  }

  /* ---- holding a book: it pulls the string with it, and snaps back when let go */
  let pull = null;
  const rubber = (v, m) => m * Math.tanh(v / m);
  function grab(d) { d.on = true; pull = { row: d.row, i: d.i, tx: 0, ty: 0, x: d.lx, y: d.ly || d.y }; d.row.box.classList.add('vstr-drag'); d.row.wake(); }

  /* ---- dragging with a mouse (touch uses the phone's own scrolling), and swiping the featured books */
  let drag = null, coast = 0, block = 0;
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, row = d.row, dx = e.clientX - d.x, dy = e.clientY - d.y, t = performance.now(); d.ly = e.clientY;
    if (pull) { pull.tx = rubber(e.clientX - pull.x, 120); pull.ty = rubber(e.clientY - pull.y, 135); pull.i.va += cl(-e.movementX * .03, -.5, .5); pull.i.vt += cl(e.movementX * .05, -.7, .7); d.lx = e.clientX; row.wake(); return; }
    if (!d.on) {
      if (Math.hypot(dx, dy) < 7) { d.lx = e.clientX; return; } clearTimeout(d.hold);
      const flat = Math.abs(dx) > Math.abs(dy);
      if (d.touch) { if (!row.hero || !flat) { drag = null; return; } }
      else if (d.i && !calm.matches && !(flat && (row.rail || row.hero))) { grab(d); return; }
      else if (!row.rail && !row.hero) { drag = null; return; }
      d.on = true; cancelAnimationFrame(coast); row.box.classList.add('vstr-drag');
    }
    d.v = d.v * .6 + (e.clientX - d.lx) / Math.max(6, t - d.lt) * 400; d.lx = e.clientX; d.lt = t;
    if (row.hero) { row.items.forEach(i => { i.va += cl(-e.movementX * .03, -.4, .4); i.vt += cl(e.movementX * .04, -.5, .5); }); row.wake(); } else row.box.scrollLeft = d.s - dx;
  }, { passive: true });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; clearTimeout(d.hold); if (!d.on) return;
    d.row.box.classList.remove('vstr-drag'); block = 1; setTimeout(() => { block = 0; }, 450); const dx = e.clientX - d.x;
    if (pull) { const p = pull; pull = null; if (Math.hypot(p.tx, p.ty) < 6) block = 0; else { const l = d.row.lines.find(q => q.items.includes(p.i)); if (l) l.mv.forEach((_, k) => { l.mv[k] -= p.ty * 5; }); } d.row.wake(); return; }
    if (d.row.hero) { if (Math.abs(dx) > 44) { const el = d.row.box.querySelector('[data-pos=' + (dx < 0 ? 'right' : 'left') + ']'); if (el) el.click(); } return; }
    let v = performance.now() - d.lt > 90 ? 0 : cl(d.v, -3600, 3600), t0 = performance.now(), x = d.row.box.scrollLeft;
    const go = t => { const dt = Math.min(.04, (t - t0) / 1000); t0 = t; x -= v * dt; v *= Math.pow(.05, dt); d.row.box.scrollLeft = x; if (Math.abs(v) > 20) coast = requestAnimationFrame(go); };
    if (Math.abs(v) > 60 && !calm.matches) coast = requestAnimationFrame(go);
  };
  addEventListener('contextmenu', e => { if ((pull || drag?.touch) && e.target.closest?.('.vstr-item')) e.preventDefault(); });
  addEventListener('change', e => { for (const r of all) if (r.box.contains(e.target)) { r.low(); r.wake(); } });
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  addEventListener('click', e => { if (block && e.isTrusted && e.detail && e.target.closest?.('.vstr')) { block = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('dragstart', e => { if (e.target.closest?.('.vstr')) e.preventDefault(); });

  /* ---- one clock for the whole page; it stops when every row is still */
  function loop(t) {
    const ms = t - last; last = t;
    if (ms < 200 && ms > 0) { frames++; if (ms > 25) slow++; if (frames >= 50) { if (slow > 16 && quality < 3) { quality++; if (quality > 1) root.classList.add('v27-lite'); } frames = slow = 0; } }
    acc = Math.min(.05, acc + ms / 1000); let n = 0; while (acc >= H) { acc -= H; n++; }
    if (t - pageT > 90) pageV = 0;
    let busy = false;
    for (const r of all) if (r.awake) { let e = 1; for (let k = 0; k < n; k++) e = r.step(); if (n && !e) r.rest(); else { r.paint(); busy = true; } }
    raf = busy ? requestAnimationFrame(loop) : 0;
  }
  addEventListener('scroll', () => {
    const t = performance.now(), y = scrollY, dt = Math.max(8, t - pageT);
    pageV = t - pageT < 120 ? pageV * .6 + cl((y - pageY) / dt * 1000, -3000, 3000) * .4 : 0; pageY = y; pageT = t;
    if (!quality && Math.abs(pageV) > 60) for (const r of all) if (r.vis && !r.awake) r.wake();
  }, { passive: true });

  const io = new IntersectionObserver(es => es.forEach(e => { const r = byBox.get(e.target); if (!r) return; r.vis = e.isIntersecting; r.box.classList.toggle('vstr-near', r.vis); if (r.vis) r.show(); else { r.rest(); if (r.again) r.fresh = true; } }), { rootMargin: '180px' });
  const ro = new ResizeObserver(es => es.forEach(e => { const r = byBox.get(e.target), w = Math.round(e.contentRect.width) + 'x' + Math.round(e.contentRect.height); if (r && r.size !== w) { r.size = w; r.stale = true; if (r.vis) r.show(); } }));

  new MutationObserver(() => { colours(); for (const r of all) if (r.lines.length) r.paint(true); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  let queued = 0;
  const seek = sel => hosts.flatMap(h => [...h.querySelectorAll(sel)]);
  function scan() {
    queued = 0;
    // an empty shelf is an empty string with one loose peg
    for (const e of seek('.empty-state, .vd-empty, .vx-empty')) if (!e.querySelector('.vstr-none')) { const d = document.createElement('div'); d.className = 'vstr-none'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = '<i class="vstr-loose"></i>'; e.prepend(d); }
    for (const r of all) if (!r.box.isConnected) { io.unobserve(r.box); ro.unobserve(r.box); all.delete(r); byBox.delete(r.box); }
    for (const [box, sel, free, kind] of PLACES) for (const el of seek(box)) {
      let r = byBox.get(el); if (!r) { if (!el.querySelector(sel)) continue; r = new Row(el, sel, free, kind); byBox.set(el, r); all.add(r); }
      r.sync();
    }
  }
  const later = () => { if (!queued) queued = requestAnimationFrame(scan); };
  const seen = new MutationObserver(later); hosts.forEach(h => seen.observe(h, { childList: true, subtree: true }));
  // the badge shelf is added to the page when it is opened
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('vbg-shelf')) { hosts.push(n); seen.observe(n, { childList: true, subtree: true }); later(); } for (let k = hosts.length; k--;) if (!hosts[k].isConnected) { hosts.splice(k, 1); later(); } }).observe(document.body, { childList: true });
  const rowOf = id => { for (const r of all) if (r.box.matches(id)) return r; };
  // Author Studio: the book that was just sent is pegged up, and a suggested title jumps on its string
  addEventListener('vellora:submitted', () => { const c = document.querySelector('.as-cover-live .cover'), d = $('vsDone'); if (c && d) { d.innerHTML = '<i class="vstr-loose"></i><i class="vstr-loose"></i>'; const b = document.createElement('div'); b.className = 'vs-book'; b.append(c.cloneNode(true)); d.firstChild.after(b); } });
  if ($('suggestThanks')) new MutationObserver(() => { if (!$('suggestThanks').hidden) rowOf('.sg-book')?.kick(700, 3.4); }).observe($('suggestThanks'), { attributes: true, attributeFilter: ['hidden'] });
  // the featured story changed: let its books slide along the string
  if ($('main')) new MutationObserver(() => { for (const r of all) if (r.hero && !r.stale) { r.aim(); r.wake(); } }).observe($('vhStage') || $('main'), { attributes: true, attributeFilter: ['data-pos'], subtree: true });
  if (document.fonts) document.fonts.ready.then(() => { for (const r of all) { r.stale = true; if (r.vis) r.show(); } });
  colours(); scan();

  /* ---- the opening screen: VELLORA hangs from one string, letter by letter. The two halves of the
     cover each carry a full copy, so both copies are moved together and still part at the exact centre. */
  const land = $('landing');
  if (land) {
    const doors = [...land.querySelectorAll('.door-in')], heads = doors.map(d => d.querySelector('h1')), word = heads[0].textContent.trim();
    const cvs = doors.map(d => { const c = document.createElement('canvas'); c.className = 'vl-line'; c.setAttribute('aria-hidden', 'true'); d.append(c); return c; });
    heads.forEach(h => { h.textContent = ''; h.setAttribute('aria-label', word); h.classList.add('vl-on'); for (const ch of word) { const b = document.createElement('span'); b.className = 'vl'; b.setAttribute('aria-hidden', 'true'); b.textContent = ch; h.append(b); } });
    const els = heads.map(h => [...h.children]), L = els[0].map((_, i) => ({ i, x: 0, y: 0, vy: 0, a: 0, va: 0, t0: i * .045 }));
    let W = 0, HH = 0, R = 1, Y = 0, run = 0, was = 0, left = 0, clock = 0, phase = 'wait', tug = 0;
    const size = () => {
      W = doors[0].clientWidth; if (!W) return false;
      const h = heads[0], cs = getComputedStyle(h), F = parseFloat(cs.fontSize), m = cvs[0].getContext('2d'); m.font = cs.fontWeight + ' ' + F + 'px ' + cs.fontFamily;
      const t = m.measureText('V'), A = t.fontBoundingBoxAscent, D = t.fontBoundingBoxDescent, cap = (F - A - D) / 2 + A - t.actualBoundingBoxAscent, cord = Math.max(9, F * .15);
      heads.forEach(e => { e.style.setProperty('--cap', cap.toFixed(1) + 'px'); e.style.setProperty('--cord', cord.toFixed(1) + 'px'); });
      els[0].forEach((e, i) => { L[i].x = e.offsetLeft + e.offsetWidth / 2 + (e.offsetParent === doors[0] ? 0 : h.offsetLeft); });
      const top = els[0][0].offsetTop + (els[0][0].offsetParent === doors[0] ? 0 : h.offsetTop); Y = top + cap - cord;
      R = Math.min(devicePixelRatio || 1, 1.5, 3000 / W); HH = 420;
      cvs.forEach(c => { c.width = Math.round(W * R); c.height = Math.round(HH * R); c.style.cssText = 'width:' + W + 'px;height:' + HH + 'px;top:' + (Y - HH / 2) + 'px'; });
      return true;
    };
    const paint = () => {
      L.forEach((l, i) => { const t = 'translateY(' + l.y.toFixed(1) + 'px) rotate(' + l.a.toFixed(4) + 'rad)'; els[0][i].style.transform = t; els[1][i].style.transform = t; });
      const c = cvs[0].getContext('2d'), up = Math.min(54, W * .05) + 6, m = W < 700 ? .72 : 1.15;
      c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, HH); c.lineCap = c.lineJoin = 'round';
      const line = o => { let px = -10, py = -up; c.beginPath(); c.moveTo(px, HH / 2 + py + o); for (const l of L) { const s = l.i ? 3 : up * .3; c.quadraticCurveTo((px + l.x) / 2, HH / 2 + (py + l.y) / 2 + s + o, l.x, HH / 2 + l.y + o); px = l.x; py = l.y; } c.quadraticCurveTo((px + W + 10) / 2, HH / 2 + (py - up) / 2 + up * .3 + o, W + 10, HH / 2 - up + o); c.stroke(); };
      c.strokeStyle = '#1a0f06'; c.lineWidth = 4.6 * m; line(0); c.strokeStyle = '#9b7040'; c.lineWidth = 3 * m; line(0); c.lineCap = 'butt'; c.strokeStyle = '#e9cc95'; c.lineWidth = 1.8 * m; c.setLineDash([4.5 * m, 5 * m]); line(-.3); c.setLineDash([]);
      const d = cvs[1].getContext('2d'); d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, d.canvas.width, d.canvas.height); d.drawImage(cvs[0], 0, 0);
    };
    const tick = t => {
      run = 0; if (land.hidden) return; const dt = Math.min(.05, (t - was) / 1000); was = t; left += dt; let e = 0;
      while (left >= H) {
        left -= H; clock += H; const damp = phase === 'in' && clock < 1.1 ? 8 : 3.4;
        for (const l of L) {
          if (phase === 'in' && clock < l.t0) { e = 1; continue; }
          const p = L[l.i - 1], q = L[l.i + 1], ny = ((p ? p.y : l.y * .55) + (q ? q.y : l.y * .55)) / 2, want = tug * (1 - Math.abs(l.i - 3) * .17);
          l.vy += ((want - l.y) * (tug ? 260 : 64) + (ny - l.y) * 210 - l.vy * (tug ? 20 : damp)) * H; l.y += l.vy * H;
          l.va += (-l.a * 38 - l.va * 1.15 + ((p ? p.a : 0) + (q ? q.a : 0) - 2 * l.a) * 7) * H; l.a += l.va * H;
          if (Math.abs(l.y - want) > .2 || Math.abs(l.vy) > 3 || Math.abs(l.a) > .003 || Math.abs(l.va) > .015) e = 1;
        }
      }
      if (e || tug || phase === 'go') { paint(); go(); } else { L.forEach(l => { l.y = l.vy = l.a = l.va = 0; }); paint(); }
    };
    const go = () => { if (!run) run = requestAnimationFrame(t => { if (t - was > 200) was = t - 8; tick(t); }); };
    const begin = () => {
      if (phase !== 'wait' || land.hidden || land.classList.contains('vi-wait') || !size()) return;
      heads.forEach(h => h.classList.add('vl-in')); cvs.forEach(c => c.classList.add('vl-in')); if (calm.matches) { phase = 'still'; paint(); return; }
      phase = 'in'; clock = 0; L.forEach(l => { l.y = -Math.min(230, innerHeight * .3); l.a = (l.i % 2 ? -1 : 1) * (.16 + l.i % 3 * .05); }); paint(); go();
    };
    // "Open the World": the string is pulled down, then lets go as the two halves part
    const part = () => { if (calm.matches || phase === 'go' || phase === 'wait') return; phase = 'go'; tug = innerWidth < 700 ? 30 : 46; go(); setTimeout(() => { tug = 0; L.forEach(l => { l.vy = -760 + Math.abs(l.i - 3) * 90; l.va += (l.i < 3 ? 1 : l.i > 3 ? -1 : 0) * (2.6 + l.i % 2); }); }, 420); };
    const react = () => { if (land.hidden) { phase = 'wait'; tug = 0; return; } if (land.classList.contains('opening')) part(); else begin(); };
    new MutationObserver(react).observe(land, { attributes: true, attributeFilter: ['hidden', 'class'] });
    const near = x => { const r = land.getBoundingClientRect().left; let b = L[0]; for (const l of L) if (Math.abs(l.x + r - x) < Math.abs(b.x + r - x)) b = l; return b; };
    land.addEventListener('pointermove', e => { if (calm.matches || phase !== 'in' || Math.abs(e.clientY - Y - 40) > 130) return; const l = near(e.clientX); l.va -= cl(e.movementX * .05, -.8, .8); go(); }, { passive: true });
    land.addEventListener('pointerdown', e => { if (calm.matches || phase !== 'in' || Math.abs(e.clientY - Y - 40) > 130) return; const l = near(e.clientX); l.vy += 420; l.va += (e.clientX < l.x ? -1 : 1) * 2.4; go(); });
    addEventListener('resize', () => { if (!land.hidden && phase !== 'wait' && size()) paint(); });
    if (document.fonts) document.fonts.ready.then(() => { if (!land.hidden && phase !== 'wait' && size()) paint(); });
    begin();
  }

  /* ---- the light cord: pull it (or tap it) to change between light and dark */
  const sky = $('discover');
  if (sky && $('vnTheme')) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'vcord'; b.innerHTML = '<i class="vcord-line"></i><i class="vcord-bead"></i>'; sky.append(b);
    const line = b.firstChild, bead = b.lastChild, dark = () => root.dataset.theme === 'heritage', name = () => { const t = 'Pull the cord for ' + (dark() ? 'light' : 'dark') + ' mode'; b.setAttribute('aria-label', t); b.title = t; }; name();
    let y = 0, vy = 0, a = 0, va = 0, held = null, raf2 = 0, t1 = 0, len = 60, moved = 0;
    const draw = () => { b.style.transform = 'rotate(' + a.toFixed(4) + 'rad)'; line.style.transform = 'scaleY(' + Math.max(.4, 1 + y / len).toFixed(3) + ')'; bead.style.transform = 'translateY(' + y.toFixed(1) + 'px)'; };
    const spin = t => { raf2 = 0; let n = Math.round(Math.min(.05, (t - t1) / 1000) / H); t1 = t; while (n-- > 0) { if (held) { vy += ((held.y - y) * 900 - vy * 46) * H; va += ((held.a - a) * 500 - va * 34) * H; } else { vy += (-y * 420 - vy * 9) * H; va += (-a * 46 - va * 1.5) * H; } y += vy * H; a += va * H; } if (held || Math.abs(y) > .2 || Math.abs(vy) > 3 || Math.abs(a) > .003 || Math.abs(va) > .015) { draw(); wind(); } else { y = vy = a = va = 0; draw(); } };
    const wind = () => { if (!raf2) raf2 = requestAnimationFrame(t => { if (t - t1 > 200) t1 = t - 8; spin(t); }); };
    const flip = () => $('vnTheme').click(); // the same switch as the one in the menu
    b.addEventListener('pointerdown', e => { if (e.button) return; len = line.offsetHeight; moved = 0; held = { x: e.clientX, y0: e.clientY, y: 0, a: 0 }; b.setPointerCapture(e.pointerId); wind(); });
    b.addEventListener('pointermove', e => { if (!held) return; const dy = e.clientY - held.y0, dx = e.clientX - held.x; moved = Math.max(moved, Math.hypot(dx, dy)); held.y = dy < 0 ? 0 : rubber(dy, 90); held.a = cl(-Math.atan2(dx, len + Math.max(20, dy)), -.9, .9); wind(); });
    const let1 = () => { if (!held) return; const far = held.y > 24; held = null; if (far) flip(); wind(); };
    b.addEventListener('pointerup', let1); b.addEventListener('pointercancel', () => { held = null; wind(); });
    b.addEventListener('click', e => { if (moved > 6 && e.detail) return; if (!calm.matches) { vy += 620; va += .9; wind(); } flip(); });
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !calm.matches) { va += cl(-e.movementX * .12, -1.6, 1.6) || .6; wind(); } });
    new MutationObserver(name).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    if (!calm.matches) { va = 1.6; wind(); }
  }
  window.VELLORA_STRING = { rows: all, get awake() { return !!raf; }, get quality() { return quality; } };
})();
