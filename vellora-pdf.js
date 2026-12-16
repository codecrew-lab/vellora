/* VELLORA PDF editions.
   Readers pick a style (Classic Novel, Gold Edition, Modern Memoir; Poetry
   books always get the Poetry edition) and the PDF is made on their device
   from the book's own text: cover with title, author and genre, endpaper,
   contents that link to each chapter, illustrated chapter openers, drop caps,
   pull quotes taken word for word from the chapter, a VELLORA watermark, a
   side strip with the book link, chapter and page, chapter bookmarks, and a
   last page with a QR code back to the book.
   pdf-lib, fontkit, qrcode-generator and the fonts load only when a reader
   asks for a PDF. Nothing is uploaded; no book data is changed. */
(function () {
  "use strict";
  let L, PDFDocument, rgb, PDFName, PDFHexString, PDFString, setCharacterSpacing, degrees;
  function bindLibs() { L = window.PDFLib; ({ PDFDocument, rgb, PDFName, PDFHexString, PDFString, setCharacterSpacing, degrees } = L); }
  const W = 432, H = 648; // 6 x 9 in
  const FONT_BASE = 'https://cdn.jsdelivr.net/fontsource/fonts/';
  const FONTS = {
    cg: 'cormorant-garamond@latest/latin-600-normal.ttf', cgi: 'cormorant-garamond@latest/latin-500-italic.ttf',
    ebg: 'eb-garamond@latest/latin-400-normal.ttf', ebgi: 'eb-garamond@latest/latin-400-italic.ttf',
    lit: 'literata@latest/latin-400-normal.ttf', liti: 'literata@latest/latin-400-italic.ttf',
    dms: 'dm-sans@latest/latin-600-normal.ttf'
  };
  const cache = {};
  const bytes = u => cache[u] || (cache[u] = fetch(u).then(r => { if (!r.ok) throw Error('fetch ' + u); return r.arrayBuffer(); }));
  const col = a => rgb(a[0] / 255, a[1] / 255, a[2] / 255);
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const NUM = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
  const roman = n => [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, '');

  const TEMPLATES = {
    classic: { name: 'Classic Novel', paper: [251, 247, 238], ink: [33, 27, 21], soft: [118, 102, 84], accent: [150, 112, 52],
      body: 'ebg', it: 'ebgi', disp: 'cg', dispIt: 'cgi', label: 'cg', size: 11.2, lead: 16, justify: true, indent: true, dropcap: true, smallcaps: true,
      m: { t: 76, b: 74, x: 54 }, opener: 'arch',
      scene: { sky: [244, 236, 216], sky2: [226, 206, 166], sun: [214, 170, 92], far: [196, 184, 156], near: [38, 62, 52], line: null, birds: true },
      cover: { bg: [29, 50, 42], ink: [242, 231, 204], accent: [214, 184, 120] } },
    gold: { name: 'Gold Edition', paper: [249, 243, 230], ink: [38, 30, 22], soft: [122, 100, 72], accent: [176, 137, 64],
      body: 'ebg', it: 'ebgi', disp: 'cg', dispIt: 'cgi', label: 'cg', size: 11.2, lead: 16, justify: true, indent: true, dropcap: true, boxcap: true, smallcaps: true, frame: true,
      m: { t: 80, b: 78, x: 60 }, opener: 'band',
      scene: { sky: [52, 38, 24], sky2: [24, 17, 11], sun: [226, 194, 126], far: [92, 70, 40], near: [30, 22, 14], line: [226, 194, 126], birds: false },
      cover: { bg: [24, 17, 11], ink: [246, 234, 208], accent: [226, 194, 126] } },
    memoir: { name: 'Modern Memoir', paper: [255, 255, 255], ink: [30, 30, 30], soft: [128, 124, 120], accent: [181, 100, 60],
      body: 'lit', it: 'liti', disp: 'cg', dispIt: 'cgi', label: 'dms', size: 9.8, lead: 16.4, justify: false, indent: false, paraGap: 7, smallcaps: true, modern: true,
      m: { t: 76, b: 74, x: 58 }, opener: 'block',
      scene: { sky: [247, 238, 226], sky2: [240, 222, 200], sun: [181, 100, 60], far: [232, 200, 168], near: [120, 62, 40], line: null, flat: true },
      cover: { bg: [245, 239, 231], ink: [30, 30, 30], accent: [181, 100, 60] } },
    poetry: { name: 'Poetry', paper: [250, 248, 243], ink: [36, 32, 42], soft: [124, 114, 128], accent: [146, 112, 70],
      body: 'ebg', it: 'ebgi', disp: 'cg', dispIt: 'cgi', label: 'cg', size: 12, lead: 19, poem: true,
      m: { t: 80, b: 76, x: 60 }, opener: 'moon',
      scene: { sky: [30, 33, 60], sky2: [74, 72, 112], sun: [244, 234, 206], far: [70, 70, 108], near: [24, 26, 46], line: null, stars: true, moon: true },
      cover: { bg: [27, 30, 52], ink: [238, 231, 214], accent: [205, 180, 128] } }
  };

  /* "# Chapter", "## Section", "> pull quote", blank-line paragraphs. */
  function parse(manuscript) {
    const chapters = []; let cur = null;
    for (const raw of String(manuscript).replace(/\r/g, '').split(/\n{2,}/)) {
      const b = raw.trim(); if (!b) continue;
      if (/^# /.test(b)) { cur = { title: b.slice(2).trim(), blocks: [] }; chapters.push(cur); continue; }
      if (!cur) { cur = { title: '', blocks: [] }; chapters.push(cur); }
      if (/^## /.test(b)) cur.blocks.push({ h: b.slice(3).trim() });
      else if (/^> /.test(b)) cur.blocks.push({ q: b.replace(/^>\s*/gm, '').trim() });
      else cur.blocks.push({ p: b });
    }
    return chapters;
  }

  /* Real manuscripts: a heading with no text under it ("Part 1") becomes a part page;
     authors who number their own chapters ("Chapter 1 my life") keep their numbers;
     a short headline-like line inside a chapter becomes a subheading. */
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
  const RN = { i: 1, v: 5, x: 10, l: 50, c: 100 };
  function toNum(s) { s = s.toLowerCase(); if (/^\d+$/.test(s)) return +s; if (WORDS[s]) return WORDS[s];
    let n = 0; for (let i = 0; i < s.length; i++) { const v = RN[s[i]], nx = RN[s[i + 1]] || 0; n += v < nx ? -v : v; } return n || null; }
  const OWN = /^chapter\s+(\d+|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b[\s:.\-–—]*(.*)$/i;
  const capFirst = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  function headline(p) { const t = p.trim(); if (t.includes('\n') || t.length < 2 || t.length > 70 || /^[“"‘'(\-–—]/.test(t) || !/^[\p{Lu}\d]/u.test(t)) return false;
    const words = t.split(/\s+/).length; if (/(\.\.\.|…)$/.test(t)) return words <= 5; return words <= 9 && !/[.!?,;:"”'’)\]]$/.test(t); }
  function shape(chs, poem) {
    if (!poem) chs.forEach(ch => { ch.blocks = ch.blocks.map(b => b.p && headline(b.p) ? { h: b.p.trim() } : b); });
    const out = [];
    chs.forEach(ch => {
      if (!ch.blocks.some(b => b.p)) { const t = ch.title || (ch.blocks.find(b => b.h) || {}).h || ''; if (t) out.push({ part: true, title: t, blocks: [] }); return; }
      while (ch.blocks[0] && ch.blocks[0].h && /^part\b/i.test(ch.blocks[0].h)) out.push({ part: true, title: ch.blocks.shift().h, blocks: [] });
      out.push(ch);
    });
    const own = !poem && out.some(c => !c.part && OWN.test(c.title || ''));
    let k = 0;
    out.forEach(c => {
      if (c.part) return;
      if (poem) { c.num = ++k; c.name = c.title || 'Poem ' + k; return; }
      const m = (c.title || '').match(OWN);
      if (own) { c.num = m ? toNum(m[1]) : null; c.name = m ? capFirst(m[2].trim()) : c.title || ''; }
      else { c.num = ++k; c.name = /^chapter\s+\w+$/i.test(c.title || '') ? '' : c.title || ''; }
    });
    return out;
  }
  /* No pull quote chosen by the author: lift one sentence, word for word, from the chapter. */
  function autoQuote(ch) {
    if (ch.blocks.some(b => b.q)) return;
    const paras = ch.blocks.map((b, i) => [b, i]).filter(([b]) => b.p);
    if (paras.length < 6) return;
    let best = null;
    paras.slice(3).forEach(([b, i]) => (b.p.match(/[^.!?]+[.!?]+[”"]?/g) || []).forEach(s => {
      const t = s.trim().replace(/^[“"]|[”"]$/g, '').trim(), n = t.length;
      if (n < 55 || n > 130 || /^(said|replied|cried)/i.test(t)) return;
      const score = 100 - Math.abs(n - 90) + (/[,;]/.test(t) ? 8 : 0);
      if (!best || score > best.score) best = { t, i, score };
    }));
    if (best) ch.blocks.splice(Math.max(best.i + 1, Math.floor(ch.blocks.length * .45)), 0, { q: best.t, auto: true });
  }

  /* Poetry is only for books whose genre is Poetry, and a Poetry book always uses it. */
  const isPoetry = b => /poe(m|try)/i.test(String(b.genre || ""));
  function templateFor(b, wanted) { if (isPoetry(b)) return "poetry"; return ["classic", "gold", "memoir"].includes(wanted) ? wanted : "classic"; }

  /* Tells the page how far the download has got, so the button can show a real percentage. */
  const tell = (p, label, extra) => { try { window.dispatchEvent(new CustomEvent('vellora:pdf-progress', { detail: Object.assign({ p, label }, extra || {}) })); } catch (_) {} };
  async function build(book, key, onStep) {
    bindLibs(); key = templateFor(book, key); const T = TEMPLATES[key];
    const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
    const F = {}, faces = [...new Set([T.body, T.it, T.disp, T.dispIt, T.label, 'dms'])]; let got = 0;
    for (const k of faces) { F[k] = await doc.embedFont(await bytes(FONT_BASE + FONTS[k]), { subset: true }); if (onStep) onStep(++got / faces.length); }
    const body = F[T.body], it = F[T.it], disp = F[T.disp], dispIt = F[T.dispIt], label = F[T.label];
    const logo = book.logo ? await doc.embedPng(await bytes(book.logo)) : null;
    const INK = col(T.ink), SOFT = col(T.soft), ACC = col(T.accent), X = T.m.x, TW = W - 2 * X;
    const chapters = shape(parse(book.manuscript), T.poem); if (!T.poem) chapters.filter(c => !c.part).forEach(autoQuote);
    const meta = { starts: [], quotePages: [] };

    const tw = (s, f, z, sp = 0) => f.widthOfTextAtSize(s, z) + sp * Math.max(0, [...s].length - 1);
    function text(p, s, x, y, f, z, c, sp = 0, o) { if (sp) p.pushOperators(setCharacterSpacing(sp)); p.drawText(s, { x, y, font: f, size: z, color: c, opacity: o }); if (sp) p.pushOperators(setCharacterSpacing(0)); }
    const center = (p, s, y, f, z, c, sp = 0, cx = W / 2) => text(p, s, cx - tw(s, f, z, sp) / 2, y, f, z, c, sp);
    function lines(s, f, z, max) { const out = []; let cur = ''; for (const w of s.split(/\s+/).filter(Boolean)) { const t = cur ? cur + ' ' + w : w; if (cur && f.widthOfTextAtSize(t, z) > max) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); return out; }

    /* ---- vector art */
    const ops = (p, list) => p.pushOperators(...list);
    function fillPoly(p, pts, c, o) { const l = [L.pushGraphicsState(), L.setFillingRgbColor(c[0] / 255, c[1] / 255, c[2] / 255)];
      if (o != null) { const gs = doc.context.obj({ Type: 'ExtGState', ca: o, CA: o }), n = p.node.newExtGState('GS', doc.context.register(gs)); l.push(L.setGraphicsState(n)); }
      pts.forEach(([x, y], i) => l.push(i ? L.lineTo(x, y) : L.moveTo(x, y))); l.push(L.closePath(), L.fill(), L.popGraphicsState()); ops(p, l); }
    function strokePoly(p, pts, c, w) { const l = [L.pushGraphicsState(), L.setStrokingRgbColor(c[0] / 255, c[1] / 255, c[2] / 255), L.setLineWidth(w)];
      pts.forEach(([x, y], i) => l.push(i ? L.lineTo(x, y) : L.moveTo(x, y))); l.push(L.stroke(), L.popGraphicsState()); ops(p, l); }
    const K = .5523;
    function clipArch(p, x, y, w, h) { const r = w / 2, t = y + h - r; ops(p, [L.pushGraphicsState(), L.moveTo(x, y), L.lineTo(x, t), L.appendBezierCurve(x, t + r * K, x + r - r * K, t + r, x + r, t + r), L.appendBezierCurve(x + r + r * K, t + r, x + w, t + r * K, x + w, t), L.lineTo(x + w, y), L.closePath(), L.clip(), L.endPath()]); }
    function clipCircle(p, cx, cy, r) { ops(p, [L.pushGraphicsState(), L.moveTo(cx + r, cy), L.appendBezierCurve(cx + r, cy + r * K, cx + r * K, cy + r, cx, cy + r), L.appendBezierCurve(cx - r * K, cy + r, cx - r, cy + r * K, cx - r, cy), L.appendBezierCurve(cx - r, cy - r * K, cx - r * K, cy - r, cx, cy - r), L.appendBezierCurve(cx + r * K, cy - r, cx + r, cy - r * K, cx + r, cy), L.closePath(), L.clip(), L.endPath()]); }
    function clipRect(p, x, y, w, h) { ops(p, [L.pushGraphicsState(), L.moveTo(x, y), L.lineTo(x, y + h), L.lineTo(x + w, y + h), L.lineTo(x + w, y), L.closePath(), L.clip(), L.endPath()]); }
    const unclip = p => ops(p, [L.popGraphicsState()]);
    function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
    /* A layered landscape: sky, sun or moon, stars, ridges, birds. Seeded per chapter so each opener differs. */
    function scene(p, x, y, w, h, S, seed) {
      const r = rng(seed + 7), steps = S.flat ? 1 : 36;
      for (let i = 0; i < steps; i++) fillPoly(p, [[x, y + h * i / steps], [x + w, y + h * i / steps], [x + w, y + h * (i + 1) / steps + .5], [x, y + h * (i + 1) / steps + .5]], mix(S.sky2, S.sky, i / steps));
      if (S.stars) for (let i = 0; i < 70; i++) p.drawCircle({ x: x + r() * w, y: y + h * (.35 + r() * .65), size: .3 + r() * .8, color: rgb(1, .97, .88), opacity: .4 + r() * .6 });
      const sx = x + w * (.3 + r() * .4), sy = y + h * (S.flat ? .52 : .6), sr = Math.min(w, h) * (S.flat ? .2 : .12);
      if (!S.flat) [3.2, 2.3, 1.6].forEach((k, i) => p.drawCircle({ x: sx, y: sy, size: sr * k, color: col(S.sun), opacity: .07 + i * .05 }));
      p.drawCircle({ x: sx, y: sy, size: sr, color: col(S.sun) });
      if (S.moon) p.drawCircle({ x: sx + sr * .42, y: sy + sr * .28, size: sr * .9, color: col(mix(S.sky2, S.sky, .55)) });
      const layers = S.flat ? 3 : 5;
      for (let k = 0; k < layers; k++) {
        const t = k / (layers - 1), base = y + h * (.5 - t * .36), amp = h * (.07 + .05 * (1 - t)), f1 = 1.5 + r() * 2.5, f2 = 4 + r() * 5, ph = r() * 6, pts = [];
        for (let i = 0; i <= 48; i++) { const u = i / 48; pts.push([x + w * u, base + amp * (Math.sin(u * f1 * Math.PI + ph) * .7 + Math.sin(u * f2 * Math.PI + ph * 2) * .3)]); }
        fillPoly(p, [...pts, [x + w, y], [x, y]], mix(S.far, S.near, t));
        if (S.line && k < layers - 1) strokePoly(p, pts, S.line, .5);
      }
      if (S.birds) for (let i = 0; i < 4; i++) { const bx = x + w * (.2 + r() * .55), by = y + h * (.72 + r() * .18), s = 2.5 + r() * 2; strokePoly(p, [[bx - s, by + s * .5], [bx, by], [bx + s, by + s * .6]], S.near, .6); }
    }
    /* Ornaments */
    function flourish(p, y, c, w = 52, cx = W / 2) {
      const half = `M 7 0 C 14 -6, 22 -6, 28 0 C 33 5, 40 4, 41 -1 C 42 -5, 37 -7, 34 -4 M 28 0 L ${w} 0`;
      p.drawSvgPath(half, { x: cx, y, borderColor: c, borderWidth: .7 }); p.drawSvgPath(half, { x: cx, y, borderColor: c, borderWidth: .7, scale: 1, rotate: degrees(180) });
      p.drawSvgPath('M 0 -3.6 L 3.6 0 L 0 3.6 L -3.6 0 Z', { x: cx, y, color: c });
      p.drawCircle({ x: cx + w + 2.5, y, size: 1.2, color: c }); p.drawCircle({ x: cx - w - 2.5, y, size: 1.2, color: c });
    }
    function corners(p, c, i = 23) { const s = 'M 0 0 L 22 0 M 0 0 L 0 22 M 5 5 C 13 5, 13 13, 5 13 C 9 9, 9 9, 5 5';
      [[i, H - i, 0], [W - i, H - i, -90], [W - i, i, 180], [i, i, 90]].forEach(([x, y, r]) => p.drawSvgPath(s, { x, y, borderColor: c, borderWidth: .6, rotate: degrees(r) })); }
    function frame(p, c, a = 18, b = 23) { [a, b].forEach((i, k) => p.drawRectangle({ x: i, y: i, width: W - 2 * i, height: H - 2 * i, borderColor: c, borderWidth: k ? .4 : .9 })); corners(p, c, b + 3); }

    const pages = [], bodyPages = [], labels = []; let section = '';
    /* A faint diagonal VELLORA watermark behind every text page. */
    function watermark(p) { const s = 'VELLORA', z = 64, sp = 10, w = tw(s, disp, z, sp), a = 38 * Math.PI / 180;
      p.pushOperators(setCharacterSpacing(sp));
      p.drawText(s, { x: W / 2 - Math.cos(a) * w / 2 + Math.sin(a) * z * .32, y: H / 2 - Math.sin(a) * w / 2 - Math.cos(a) * z * .32, font: disp, size: z, color: ACC, opacity: .05, rotate: degrees(38) });
      p.pushOperators(setCharacterSpacing(0)); }
    function page(bg = T.paper) { const p = doc.addPage([W, H]); p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: col(bg) });
      if (bg === T.paper) watermark(p); if (T.frame && bg === T.paper) frame(p, ACC); pages.push(p); labels.push(section); return p; }
    const idx = p => pages.indexOf(p) + 1;
    function folio(p) { const n = String(idx(p)); bodyPages.push(p);
      if (T.modern) { text(p, n, idx(p) % 2 ? W - X - tw(n, F.dms, 7.5) : X, 42, F.dms, 7.5, SOFT); return; }
      center(p, n, 42, body, 9, SOFT);
      if (T.frame) { const w = tw(n, body, 9) / 2 + 10; [-w, w].forEach(d => p.drawSvgPath('M 0 -2 L 2 0 L 0 2 L -2 0 Z', { x: W / 2 + d, y: 45, color: ACC })); } }
    function head(p) { const left = idx(p) % 2 === 0, s = (left ? book.author : book.title).toUpperCase();
      if (T.modern) { const x = left ? X : W - X - tw(s, F.dms, 6.5, 1.2); text(p, s, x, H - 46, F.dms, 6.5, SOFT, 1.2); p.drawLine({ start: { x: X, y: H - 54 }, end: { x: W - X, y: H - 54 }, thickness: .4, color: col(mix(T.paper, T.soft, .35)) }); return; }
      const w = tw(s, label, 7.5, 1.8); center(p, s, H - 48, label, 7.5, SOFT, 1.8);
      [-1, 1].forEach(d => p.drawSvgPath('M 0 -1.8 L 1.8 0 L 0 1.8 L -1.8 0 Z', { x: W / 2 + d * (w / 2 + 9), y: H - 45.5, color: ACC }));
      p.drawLine({ start: { x: X, y: H - 57 }, end: { x: W - X, y: H - 57 }, thickness: .35, color: col(mix(T.paper, T.accent, .45)) }); }

    /* ---- cover */
    const C = T.cover, cv = page(C.bg), CI = col(C.ink), CA = col(C.accent);
    if (T.modern) {
      scene(cv, 0, H * .46, W, H * .54, T.scene, 99);
      cv.drawRectangle({ x: 0, y: 0, width: W, height: H * .46, color: col(C.bg) });
      text(cv, 'VELLORA EDITIONS', 46, H * .46 - 40, F.dms, 7, CA, 2);
      let y = H * .46 - 96; lines(book.title, disp, 42, W - 100).forEach(l => { text(cv, l, 46, y, disp, 42, CI); y -= 44; });
      cv.drawRectangle({ x: 46, y: y + 16, width: 46, height: 2, color: CA });
      text(cv, book.author.toUpperCase(), 46, y - 10, F.dms, 9, CI, 2);
      const g0 = (book.genre || '').toUpperCase(), gw = tw(g0, F.dms, 7, 2);
      cv.drawRectangle({ x: 46, y: y - 46, width: gw + 22, height: 18, borderColor: CA, borderWidth: .8 });
      text(cv, g0, 57, y - 40, F.dms, 7, CA, 2);
      if (logo) cv.drawImage(logo, { x: W - 46 - 24, y: 40, width: 24, height: 24 });
    } else {
      frame(cv, CA, 20, 26);
      fillPoly(cv, [[W * .12, 0], [W * .4, 0], [W * .98, H], [W * .7, H]], [255, 240, 210], .05); fillPoly(cv, [[W * .46, 0], [W * .52, 0], [W * 1.1, H], [W * 1.04, H]], [255, 240, 210], .05);
      clipArch(cv, W / 2 - 92, H - 290, 184, 210); scene(cv, W / 2 - 92, H - 290, 184, 210, T.scene, 99); unclip(cv);
      cv.drawSvgPath(`M 0 0 L 0 ${-118} C 0 ${-118 - 92 * 4 / 3}, 184 ${-118 - 92 * 4 / 3}, 184 -118 L 184 0`, { x: W / 2 - 92, y: H - 290, borderColor: CA, borderWidth: 1.2 });
      center(cv, 'VELLORA EDITIONS', H - 58, label, 7.5, CA, 3);
      const tl = lines(book.title, disp, 34, W - 110); let y = H - 340;
      tl.forEach(l => { center(cv, l, y, disp, 34, CI); y -= 38; });
      flourish(cv, y + 8, CA, 46);
      center(cv, book.author, y - 24, dispIt, 18, CI);
      const g0 = (book.genre || '').toUpperCase(), gw = tw(g0, label, 8, 3);
      cv.drawRectangle({ x: W / 2 - gw / 2 - 14, y: y - 70, width: gw + 28, height: 20, borderColor: CA, borderWidth: .8 });
      center(cv, g0, y - 63, label, 8, CA, 3);
    }

    /* ---- endpaper: a VELLORA monogram pattern, like a cloth hardcover */
    const ep0 = page(C.bg);
    for (let r = 0, yy = H - 18; yy > 0; r++, yy -= 34) for (let xx = (r % 2) * 22 - 4; xx < W + 20; xx += 44) {
      if (r % 2) ep0.drawSvgPath('M 0 -4 L 4 0 L 0 4 L -4 0 Z', { x: xx, y: yy, color: CA, opacity: .28 });
      else text(ep0, 'V', xx - 5, yy - 6, disp, 17, CA, 0, .3);
    }
    ep0.drawCircle({ x: W / 2, y: H / 2, size: 62, color: col(C.bg), borderColor: CA, borderWidth: 1 });
    ep0.drawCircle({ x: W / 2, y: H / 2, size: 55, borderColor: CA, borderWidth: .4 });
    if (logo) ep0.drawImage(logo, { x: W / 2 - 22, y: H / 2 - 12, width: 44, height: 44 });
    center(ep0, 'EX LIBRIS VELLORA', H / 2 - 30, label, 5.4, CA, 1.2);

    /* ---- title page, rights page */
    section = 'Title page'; const tp = page(); let ty = H * .62;
    lines(book.title, disp, 30, TW).forEach(l => { T.modern ? text(tp, l, X, ty, disp, 30, INK) : center(tp, l, ty, disp, 30, INK); ty -= 34; });
    if (T.modern) { tp.drawRectangle({ x: X, y: ty + 12, width: 34, height: 1.6, color: ACC }); text(tp, book.author.toUpperCase(), X, ty - 12, F.dms, 8, SOFT, 1.6); }
    else { flourish(tp, ty + 8, ACC); center(tp, book.author, ty - 20, dispIt, 16, SOFT); }
    T.modern ? text(tp, (book.genre || '').toUpperCase(), X, ty - 30, F.dms, 7, ACC, 2) : center(tp, (book.genre || '').toUpperCase(), ty - 42, label, 7.5, ACC, 2.6);
    if (logo) tp.drawImage(logo, { x: T.modern ? X : W / 2 - 13, y: 92, width: 26, height: 26 });
    T.modern ? text(tp, 'VELLORA EDITIONS', X, 76, F.dms, 6.5, SOFT, 2) : center(tp, 'VELLORA EDITIONS', 76, label, 7, SOFT, 2.4);
    section = 'Copyright'; const rp = page(); let ry = 150;
    [book.title, book.rights || ('Text © ' + book.author + '.'), book.date ? 'Published on VELLORA, ' + book.date + '.' : 'Published on VELLORA.', '', 'A beautiful world where stories come to life.'].forEach(l => { if (l) text(rp, l, X, ry, l.startsWith('A beautiful') ? it : body, 8.5, SOFT); ry -= 13; });
    /* Contents: one page holds TOC_FIRST rows, later pages TOC_MORE; reserve enough pages now. */
    const TOC_FIRST = 13, TOC_MORE = 17;
    section = 'Contents'; const tocPages = [page()];
    for (let left = chapters.length - TOC_FIRST; left > 0; left -= TOC_MORE) tocPages.push(page());

    /* ---- chapters */
    let p, y; const starts = meta.starts;
    const bodyPage = () => { p = page(); head(p); folio(p); y = H - T.m.t; };
    const wordsOf = ch => ch.blocks.reduce((a, b) => a + (b.p ? b.p.split(/\s+/).filter(Boolean).length : 0), 0);
    const numWord = c => c.num == null ? '' : NUM[c.num] || String(c.num);
    const chapLabel = c => c.num == null || T.poem ? '' : 'Chapter ' + numWord(c);
    const fullName = c => c.part ? c.title : T.poem ? c.name : [chapLabel(c), c.name].filter(Boolean).join(' · ') || 'Chapter';
    const DIAMOND = 'M 0 -4 L 4 0 L 0 4 L -4 0 Z';
    chapters.forEach((ch, ci) => {
      section = fullName(ch);
      p = page(); folio(p); starts.push(p);
      const n = ci + 1, S = T.scene;
      if (ch.part) { // a part divider page
        if (T.modern) { p.drawRectangle({ x: X, y: H / 2 + 30, width: 34, height: 1.6, color: ACC }); lines(ch.title, disp, 34, TW).forEach((l, i) => text(p, l, X, H / 2 - 10 - i * 38, disp, 34, INK)); return; }
        clipCircle(p, W / 2, H / 2 + 86, 34); scene(p, W / 2 - 34, H / 2 + 52, 68, 68, S, n * 13); unclip(p); p.drawCircle({ x: W / 2, y: H / 2 + 86, size: 34, borderColor: ACC, borderWidth: .8 });
        flourish(p, H / 2 + 34, ACC, 50); let py = H / 2 - 8; lines(ch.title, disp, 34, TW).forEach(l => { center(p, l, py, disp, 34, INK); py -= 38; }); flourish(p, py + 12, ACC, 50);
        return;
      }
      const num = ch.num, word = numWord(ch), titled = !!ch.name;
      if (T.opener === 'moon') {
        clipCircle(p, W / 2, H - 128, 46); scene(p, W / 2 - 46, H - 174, 92, 92, S, n * 13); unclip(p);
        p.drawCircle({ x: W / 2, y: H - 128, size: 46, borderColor: ACC, borderWidth: .8 }); p.drawCircle({ x: W / 2, y: H - 128, size: 51, borderColor: ACC, borderWidth: .35 });
        y = H - 214; lines(ch.name, dispIt, 20, TW).forEach(l => { center(p, l, y, dispIt, 20, INK); y -= 24; });
        flourish(p, y + 6, ACC, 40); y -= 38;
      } else if (T.opener === 'block') {
        const bh = 214; scene(p, 0, H - bh, W, bh, S, n * 13);
        p.drawCircle({ x: X + 30, y: H - bh, size: 30, color: rgb(1, 1, 1) });
        if (num != null) center(p, String(num).padStart(2, '0'), H - bh - 9, disp, 28, ACC, 0, X + 30); else p.drawSvgPath(DIAMOND, { x: X + 30, y: H - bh, color: ACC, scale: 1.4 });
        y = H - bh - 62; if (word) { text(p, ('CHAPTER ' + word).toUpperCase(), X, y, F.dms, 7.5, SOFT, 2); y -= 26; } else y -= 8;
        if (titled) lines(ch.name, disp, 24, TW).forEach(l => { text(p, l, X, y, disp, 24, INK); y -= 28; });
        p.drawRectangle({ x: X, y: y + 12, width: 34, height: 1.6, color: ACC }); y -= 22;
      } else if (T.opener === 'band') {
        const top = H - 26, bh = 214; scene(p, 26, top - bh, W - 52, bh, S, n * 13);
        p.drawRectangle({ x: 26, y: top - bh, width: W - 52, height: bh, borderColor: ACC, borderWidth: .8 });
        const mx = W / 2, my = top - bh; p.drawCircle({ x: mx, y: my, size: 30, color: col(T.paper), borderColor: ACC, borderWidth: 1 }); p.drawCircle({ x: mx, y: my, size: 34, borderColor: ACC, borderWidth: .4 });
        if (num != null) center(p, roman(num), my - 9, disp, 26, ACC); else p.drawSvgPath(DIAMOND, { x: mx, y: my, color: ACC, scale: 1.5 });
        if (word) center(p, 'CHAPTER ' + word.toUpperCase(), my - 56, label, 8, ACC, 3.2);
        flourish(p, my - (word ? 72 : 52), ACC, 40);
        y = top - bh - (word ? 104 : 86); if (titled) { lines(ch.name, disp, 22, TW).forEach(l => { center(p, l, y, disp, 22, INK); y -= 26; }); y -= 6; }
        else y += 8;
      } else { // arch window
        clipArch(p, W / 2 - 86, H - 262, 172, 196); scene(p, W / 2 - 86, H - 262, 172, 196, S, n * 13); unclip(p);
        p.drawSvgPath(`M 0 0 L 0 -110 C 0 ${-110 - 86 * 4 / 3}, 172 ${-110 - 86 * 4 / 3}, 172 -110 L 172 0 Z`, { x: W / 2 - 86, y: H - 262, borderColor: ACC, borderWidth: 1 });
        y = H - 292;
        if (titled) { if (word) { center(p, 'CHAPTER ' + word.toUpperCase(), y, label, 7.5, ACC, 3.2); y -= 30; } else y -= 18; lines(ch.name, disp, 24, TW).forEach(l => { center(p, l, y, disp, 24, INK); y -= 28; }); y += 28; }
        else { center(p, 'CHAPTER', y, label, 7.5, ACC, 3.2); y -= 36; center(p, word || '', y, dispIt, 32, INK); }
        flourish(p, y - 18, ACC, 44); y -= 52;
      }
      const wc = wordsOf(ch), rm = Math.max(1, Math.round(wc / 220)), info = rm + " MIN READ  ·  " + wc.toLocaleString("en") + " WORDS";
      if (T.modern) { text(p, info, X, y + 4, F.dms, 6.5, SOFT, 1.4); y -= 18; } else { center(p, info, y + 14, label, 6.5, SOFT, 1.8); y -= 8; }
      let first = true;
      for (const b of ch.blocks) {
        if (b.h) { if (y < T.m.b + 3 * T.lead) bodyPage(); y -= T.lead * .4; flourish(p, y + 4, ACC, 24); y -= T.lead; center(p, b.h, y, dispIt, 14, INK); y -= T.lead * 1.4; continue; }
        if (b.q) { pull(b.q); continue; }
        if (T.poem) { poem(b.p, ch); continue; }
        para(b.p, first); first = false;
      }
      tail(n);
    });

    function poem(s, ch) {
      const ls = s.split('\n').map(l => l.trim()), all = ch.blocks.filter(b => b.p).flatMap(b => b.p.split('\n').map(l => l.trim())), mw = Math.max(...all.map(l => body.widthOfTextAtSize(l, T.size))), x = (W - mw) / 2;
      if (y - ls.length * T.lead < T.m.b) bodyPage();
      ls.forEach(l => { text(p, l, x, y, body, T.size, INK); y -= T.lead; }); y -= T.lead * .8;
    }
    function pull(q) {
      const z = T.modern ? 14 : 15.5, ld = z * 1.32, wmax = T.modern ? TW - 30 : TW - 46, ls = lines('“' + q + '”', dispIt, z, wmax), h = ls.length * ld + 58;
      if (y - h < T.m.b) bodyPage();
      meta.quotePages.push(idx(p));
      y -= 10;
      if (T.modern) {
        p.drawRectangle({ x: X, y: y - h + 22, width: 2.4, height: h - 14, color: ACC });
        let yy = y - 22; ls.forEach(l => { text(p, l, X + 18, yy, dispIt, z, INK); yy -= ld; });
      } else {
        p.drawRectangle({ x: X + 6, y: y - h + 10, width: TW - 12, height: h - 4, color: col(mix(T.paper, T.accent, .08)), borderColor: col(mix(T.paper, T.accent, .5)), borderWidth: .5 });
        text(p, '“', W / 2 - 9, y - 26, disp, 44, ACC, 0, .9);
        let yy = y - 42; ls.forEach(l => { center(p, l, yy, dispIt, z, INK); yy -= ld; });
        flourish(p, y - h + 22, ACC, 30);
      }
      y -= h + 6;
    }
    function tail(n) {
      if (y - 70 < T.m.b) return;
      y -= 22;
      if (T.modern) { p.drawRectangle({ x: X, y: y - 2, width: 18, height: 1.6, color: ACC }); return; }
      const r = T.poem ? 0 : 16; if (r) { clipCircle(p, W / 2, y - r, r); scene(p, W / 2 - r, y - 2 * r, 2 * r, 2 * r, T.scene, n * 31); unclip(p); p.drawCircle({ x: W / 2, y: y - r, size: r, borderColor: ACC, borderWidth: .6 }); }
      flourish(p, y - r, ACC, r ? 54 : 30);
    }
    function para(s, first) {
      const raw = s.split(/\s+/).filter(Boolean); let dc = null;
      if (first && T.dropcap) { const m = raw[0].match(/^([“"‘']?)(\p{L})(.*)$/u); if (m) { dc = m[1] + m[2]; if (m[3]) raw[0] = m[3]; else raw.shift(); } }
      const capsN = first && T.smallcaps ? Math.min(4, raw.length) : 0, cz = T.size * .8, csp = .7;
      const words = raw.map((t, i) => ({ t: i < capsN ? t.toUpperCase() : t, caps: i < capsN }));
      const ww = o => o.caps ? tw(o.t, T.modern ? F.dms : body, T.modern ? cz * .9 : cz, csp) : body.widthOfTextAtSize(o.t, T.size);
      const ind = !first && T.indent ? T.size * 1.6 : 0, dz = (2 * T.lead + .68 * T.size) / .63, dw = dc ? disp.widthOfTextAtSize(dc, dz) + (T.boxcap ? 14 : 6) : 0;
      const sp = body.widthOfTextAtSize(' ', T.size), widthAt = i => TW - (i === 0 ? ind : 0) - (dc && i < 3 ? dw : 0);
      const out = []; let cur = [], w = 0;
      for (const o of words) { const x = ww(o); if (cur.length && w + sp + x > widthAt(out.length)) { out.push(cur); cur = [o]; w = x; } else { w = cur.length ? w + sp + x : x; cur.push(o); } }
      if (cur.length) out.push(cur);
      if (!first && T.paraGap) y -= T.paraGap;
      let avail = Math.floor((y - T.m.b) / T.lead) + 1;
      if (avail < (dc ? 3 : 2) && out.length > 1 || avail < 1) { bodyPage(); avail = 99; }
      const breakAt = out.length - avail === 1 && avail >= 3 ? avail - 1 : -1; // never leave one line alone
      const y0 = y, p0 = p;
      out.forEach((ln, i) => {
        if (y < T.m.b || i === breakAt) bodyPage();
        const x0 = X + (i === 0 ? ind : 0) + (dc && i < 3 ? dw : 0), lim = widthAt(i), last = i === out.length - 1;
        const ws = ln.map(ww), gap = T.justify && !last && ln.length > 1 ? (lim - ws.reduce((a, b) => a + b, 0)) / (ln.length - 1) : sp;
        let x = x0; ln.forEach((o, k) => {
          if (o.caps) text(p, o.t, x, y, T.modern ? F.dms : body, T.modern ? cz * .9 : cz, T.modern ? ACC : INK, csp);
          else p.drawText(o.t, { x, y, font: body, size: T.size, color: INK });
          x += ws[k] + gap; });
        y -= T.lead;
      });
      if (dc) {
        if (T.boxcap) { const bx = X - 1, bw = dw - 8, top = y0 + T.size * .72; p0.drawRectangle({ x: bx, y: top - 3 * T.lead + 2, width: bw, height: 3 * T.lead - 2, color: col(mix(T.paper, T.accent, .12)), borderColor: ACC, borderWidth: .7 });
          center(p0, dc, y0 - 2 * T.lead + 3, disp, dz * .82, ACC, 0, bx + bw / 2); }
        else p0.drawText(dc, { x: X - 1, y: y0 - 2 * T.lead, font: disp, size: dz, color: ACC });
        if (p === p0) y = Math.min(y, y0 - 3 * T.lead);
      }
    }

    /* ---- end page */
    const url = book.url || 'https://codecrew-lab.github.io/vellora/';
    section = 'The End'; const ep = page();
    if (!T.modern) { clipCircle(ep, W / 2, H / 2 + 110, 40); scene(ep, W / 2 - 40, H / 2 + 70, 80, 80, T.scene, 5); unclip(ep); ep.drawCircle({ x: W / 2, y: H / 2 + 110, size: 40, borderColor: ACC, borderWidth: .8 }); }
    flourish(ep, H / 2 + 50, ACC, 46);
    center(ep, 'Thank you for reading', H / 2 + 12, dispIt, 24, INK);
    center(ep, book.title + ' · ' + book.author, H / 2 - 12, body, 10, SOFT);
    center(ep, 'A beautiful world where stories come to life.', H / 2 - 54, it, 11, SOFT);
    if (typeof qrcode === 'function') { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), s = 70, m = s / n, qx = W / 2 - s / 2, qy = 112;
      ep.drawRectangle({ x: qx - 7, y: qy - 7, width: s + 14, height: s + 14, color: rgb(1, 1, 1), borderColor: ACC, borderWidth: .7 });
      for (let r = 0; r < n; r++) for (let c2 = 0; c2 < n; c2++) if (q.isDark(r, c2)) ep.drawRectangle({ x: qx + c2 * m, y: qy + (n - 1 - r) * m, width: m + .06, height: m + .06, color: col(T.ink) });
      ep.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [qx - 40, 84, qx + s + 40, qy + s + 8], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) } }))); }
    center(ep, 'SCAN OR TAP TO CONTINUE ON VELLORA', 88, label, 7, ACC, 1.8);

    /* ---- progress line in every footer */
    const total = pages.length;
    bodyPages.forEach(pg => { const f = idx(pg) / total, x0 = T.modern ? X : W / 2 - 34, w = T.modern ? TW : 68, yy = T.modern ? 30 : 31;
      pg.drawLine({ start: { x: x0, y: yy }, end: { x: x0 + w, y: yy }, thickness: .6, color: col(mix(T.paper, T.soft, .25)) });
      pg.drawLine({ start: { x: x0, y: yy }, end: { x: x0 + w * f, y: yy }, thickness: .9, color: ACC }); });

    /* ---- side strip on the outer edge: VELLORA link · chapter · page */
    const shown = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const clip = (s, n) => s.length > n ? s.slice(0, n - 1).trim() + '…' : s;
    pages.forEach((pg, i) => {
      if (i < 2) return; // cover and endpaper stay clean
      const right = (i + 1) % 2 === 1, z = 6, sp = 1.3, edge = T.frame ? 11.5 : 17;
      const top = [['VELLORA', ACC], ['   ·   ' + clip(labels[i] || '', 46).toUpperCase(), SOFT]];
      const bottom = [[shown.toUpperCase(), SOFT], ['   ·   PAGE ' + (i + 1) + ' OF ' + pages.length, ACC]];
      const width = parts => parts.reduce((a, [s]) => a + tw(s, label, z, sp) + sp, 0);
      const run = (parts, startY, dir) => { let yy = startY; parts.forEach(([s, c]) => {
        pg.pushOperators(setCharacterSpacing(sp));
        pg.drawText(s, { x: right ? W - edge - z * .7 : edge + z * .7, y: yy, font: label, size: z, color: c, rotate: degrees(right ? -90 : 90) });
        pg.pushOperators(setCharacterSpacing(0)); yy += dir * (tw(s, label, z, sp) + sp); }); };
      if (right) { run(top, H - 64, -1); run(bottom, 64 + width(bottom), -1); }
      else { run(bottom, 64, 1); run(top, H - 64 - width(top), 1); }
      const r = right ? [W - edge - 8, 56, W - edge + 4, H - 56] : [edge - 4, 56, edge + 8, H - 56];
      pg.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: r, Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) } })));
    });

    /* ---- contents: numbered, dotted leaders, hairlines, every line a link; runs over several pages for long books */
    const rows = chapters.map((c, i) => ({ c, kind: c.part ? 'part' : 'ch', name: c.part ? c.title : c.name || chapLabel(c), to: starts[i] })).concat([{ kind: 'end', name: 'Thank you for reading', to: ep }]);
    const HAIR = col(mix(T.paper, T.accent, .22)), unit = T.poem ? 'poems' : 'chapters';
    let r0 = 0;
    tocPages.forEach((tp2, k) => {
      let cy;
      if (k === 0) {
        cy = H - 120; T.modern ? text(tp2, 'Contents', X, cy, disp, 32, INK) : center(tp2, 'Contents', cy, disp, 30, INK);
        if (T.modern) tp2.drawRectangle({ x: X, y: cy - 16, width: 34, height: 1.6, color: ACC }); else flourish(tp2, cy - 20, ACC, 40);
        const sub = chapters.filter(c => !c.part).length + ' ' + unit + '  ·  ' + pages.length + ' pages';
        T.modern ? text(tp2, sub.toUpperCase(), X, cy - 38, F.dms, 6.5, SOFT, 1.6) : center(tp2, sub.toUpperCase(), cy - 44, label, 7, SOFT, 2);
        cy -= 84;
      } else { cy = H - 96; T.modern ? text(tp2, 'CONTENTS, CONTINUED', X, cy, F.dms, 6.5, SOFT, 1.6) : center(tp2, 'CONTENTS, CONTINUED', cy, label, 7, SOFT, 2); cy -= 34; }
      const take = rows.slice(r0, r0 + (k === 0 ? TOC_FIRST : TOC_MORE) + (k === tocPages.length - 1 ? 1 : 0)); r0 += take.length;
      take.forEach(row => {
        const end = row.kind === 'end', part = row.kind === 'part', pn = String(idx(row.to)), z = part ? 7.5 : 11.2, f = part ? label : T.poem || end ? it : body;
        if (part) { cy -= 6; text(tp2, row.name.toUpperCase(), X, cy, label, 7.5, ACC, 2.4); text(tp2, pn, W - X - body.widthOfTextAtSize(pn, 9), cy, body, 9, SOFT); tp2.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [X - 2, cy - 6, W - X + 2, cy + 10], Border: [0, 0, 0], Dest: [row.to.ref, 'XYZ', null, null, null] }))); cy -= 24; return; }
        const rn = end || row.c.num == null ? null : row.c.num, numS = rn == null ? '' : T.modern ? String(rn).padStart(2, '0') : T.poem ? String(rn) : roman(rn);
        const nx = X + 30, pw = body.widthOfTextAtSize(pn, z), name = clip(row.name, 52), maxW = W - X - pw - 24 - nx;
        let nm = name; while (tw(nm, f, z) > maxW && nm.length > 4) nm = nm.slice(0, -2).trim() + '…';
        if (numS) { const numF = T.modern ? F.dms : disp, numZ = T.modern ? 8 : 11; text(tp2, numS, nx - 10 - tw(numS, numF, numZ), cy, numF, numZ, ACC); }
        else tp2.drawSvgPath('M 0 -2.6 L 2.6 0 L 0 2.6 L -2.6 0 Z', { x: nx - 14, y: cy + 3.4, color: ACC });
        text(tp2, nm, nx, cy, f, z, end ? SOFT : INK);
        text(tp2, pn, W - X - pw, cy, body, z, INK);
        const mt = end ? '' : Math.max(1, Math.round(wordsOf(row.c) / 220)) + ' MIN', mtw = mt ? tw(mt, label, 6, 1) : 0; if (mt) text(tp2, mt, W - X - pw - 12 - mtw, cy + 1, label, 6, SOFT, 1);
        for (let dx = nx + tw(nm, f, z) + 8; dx < W - X - pw - (mt ? 20 + mtw : 7); dx += 4.6) tp2.drawCircle({ x: dx, y: cy + 2.6, size: .42, color: SOFT });
        tp2.drawLine({ start: { x: X, y: cy - 9 }, end: { x: W - X, y: cy - 9 }, thickness: .35, color: HAIR });
        tp2.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [X - 2, cy - 8, W - X + 2, cy + 14], Border: [0, 0, 0], Dest: [row.to.ref, 'XYZ', null, null, null] })));
        cy -= 27;
      });
    });

    /* ---- bookmarks for the reader's chapter list */
    const ctx = doc.context, outRef = ctx.nextRef(), refs = chapters.map(() => ctx.nextRef());
    chapters.forEach((ch, i) => {
      const t = fullName(ch).replace(' · ', ': ');
      const d = { Title: PDFHexString.fromText(t), Parent: outRef, Dest: [starts[i].ref, 'XYZ', null, null, null] };
      if (i) d.Prev = refs[i - 1]; if (i < refs.length - 1) d.Next = refs[i + 1];
      ctx.assign(refs[i], ctx.obj(d));
    });
    ctx.assign(outRef, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
    doc.catalog.set(PDFName.of('Outlines'), outRef);

    doc.setTitle(book.title); doc.setAuthor(book.author); doc.setCreator('VELLORA Editions'); doc.setProducer('VELLORA');
    build.meta = { starts: starts.map(idx), quotePages: meta.quotePages, total, toc: idx(tocPages[0]), end: idx(ep) };
    return doc.save();
  }

  /* ------------------------------------------------------------------ */
  /* Reader UI: "Download PDF" in the book details; the reader picks.   */
  /* ------------------------------------------------------------------ */
  const LIBS = [
    'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
    'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'
  ];
  let libsReady = null;
  function loadLibs() {
    let loaded = 0;
    return libsReady || (libsReady = LIBS.reduce((chain, src) => chain.then(() => new Promise((ok, fail) => {
      const s = document.createElement('script'); s.src = src; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => { tell(.04 + .26 * (++loaded / LIBS.length), 'Loading the PDF tools'); ok(); }; s.onerror = () => { libsReady = null; fail(Error('Could not load the PDF tools. Check your connection and try again.')); };
      document.head.appendChild(s);
    })), Promise.resolve()));
  }
  const STYLE_KEY = 'vellora.pdf.style';
  const INFO = {
    classic: 'Cream pages, arched landscape openers, gold first letters.',
    gold: 'Gold frames, chapter medallions, corner ornaments.',
    memoir: 'Clean white pages, bold art blocks, big chapter numbers.',
    poetry: 'A moonlit roundel for every poem, centred verse.'
  };
  const $ = s => document.querySelector(s);
  /* Emoji and symbols the book fonts cannot draw are left out of the PDF. */
  const tidy = s => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{20E3}]/gu, '');
  /* The book fonts cover Latin text; other scripts are not offered yet rather than printed as empty boxes. */
  function latinOnly(s) { const letters = (s.match(/\p{L}/gu) || []).length, other = (s.match(/[Ͱ-῿Ⰰ-﫿]/g) || []).length; return !letters || other / letters < .02; }
  function openBook() { const id = ($('#favoriteBook') || {}).dataset ? $('#favoriteBook').dataset.favId : ''; const lib = window.VelloraLibrary; return lib && id ? (lib.books || []).find(b => String(b.id) === String(id)) : null; }
  function bookFor(b) {
    const when = b.published_at || b.created_at, d = when ? new Date(when) : null;
    return { title: tidy(b.title || 'Untitled').trim(), author: tidy(b.author || 'VELLORA author').trim(), genre: b.genre || '', manuscript: tidy(b.manuscript_content),
      logo: 'icons/vellora-mark-128.png', url: new URL('reader.html?id=' + encodeURIComponent(b.id), location.href).href,
      date: d && !isNaN(d) ? d.toLocaleDateString('en', { month: 'long', year: 'numeric' }) : '' };
  }
  const slug = s => String(s || 'book').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'book';

  let dlg, current = null;
  function picker() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog'); dlg.id = 'vpdfDialog'; dlg.className = 'vpdf'; dlg.setAttribute('aria-labelledby', 'vpdfTitle');
    dlg.innerHTML = '<form method="dialog" class="vpdf-in">' +
      '<button class="vpdf-x" value="cancel" aria-label="Close">×</button>' +
      '<p class="vpdf-eyebrow">VELLORA Editions</p><h3 id="vpdfTitle">Choose your edition</h3><p class="vpdf-book"></p>' +
      '<div class="vpdf-styles" role="radiogroup" aria-label="PDF style"></div>' +
      '<p class="vpdf-note">Made on your device. Every edition has the cover, a contents page you can tap, chapter bookmarks, a VELLORA watermark and a link back to the book.</p>' +
      '<p class="vpdf-status" role="status" aria-live="polite"></p>' +
      '<button type="button" class="btn vpdf-go">Download PDF</button></form>';
    document.body.appendChild(dlg);
    dlg.querySelector('.vpdf-go').addEventListener('click', download);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    return dlg;
  }
  function show(b) {
    current = b; const d = picker(), poem = /poe(m|try)/i.test(String(b.genre || ''));
    const keys = poem ? ['poetry'] : ['classic', 'gold', 'memoir'];
    let pick = poem ? 'poetry' : (localStorage.getItem(STYLE_KEY) || 'classic'); if (!keys.includes(pick)) pick = keys[0];
    d.querySelector('.vpdf-book').textContent = (b.title || 'Untitled') + (b.author ? ' · ' + b.author : '');
    d.querySelector('.vpdf-styles').innerHTML = keys.map(k => '<label class="vpdf-style"><input type="radio" name="vpdfStyle" value="' + k + '"' + (k === pick ? ' checked' : '') + '>' +
      '<span class="vpdf-mini vpdf-mini-' + k + '" aria-hidden="true"><i></i></span><span class="vpdf-txt"><b>' + TEMPLATES[k].name + '</b><small>' + INFO[k] + '</small></span></label>').join('') +
      (poem ? '<p class="vpdf-only">Poetry books come in the Poetry edition.</p>' : '');
    const ok = latinOnly(String(b.manuscript_content || ''));
    d.querySelector('.vpdf-status').textContent = ok ? '' : 'PDF editions are available for books written in English for now.';
    const go = d.querySelector('.vpdf-go'); go.disabled = !ok; go.textContent = 'Download PDF';
    d.showModal(); const sel = d.querySelector('input[name="vpdfStyle"]:checked'); if (sel) sel.focus();
  }
  async function download() {
    const d = picker(), go = d.querySelector('.vpdf-go'), status = d.querySelector('.vpdf-status'), b = current;
    const chosen = d.querySelector('input[name="vpdfStyle"]:checked'), key = chosen ? chosen.value : 'classic';
    if (!b || !String(b.manuscript_content || '').trim()) { status.textContent = 'This book has no text to make a PDF from.'; return; }
    go.disabled = true; go.textContent = 'Preparing your edition…'; status.textContent = ''; tell(.03, 'Preparing your edition');
    try {
      await loadLibs();
      tell(.32, 'Setting the type');
      const book = bookFor(b), style = templateFor(book, key), bytes = await build(book, style, f => tell(.32 + .48 * f, f < 1 ? 'Setting the type' : 'Binding the pages'));
      tell(.94, 'Saving your book');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      a.download = slug(book.title) + '-vellora-' + style + '.pdf'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 8000);
      if (style !== 'poetry') try { localStorage.setItem(STYLE_KEY, style); } catch (_) {}
      status.textContent = 'Your ' + TEMPLATES[style].name + ' is downloading.'; tell(1, 'Saved', { done: true });
    } catch (e) {
      console.warn('VELLORA PDF:', e); tell(0, '', { error: true }); status.textContent = (e && /PDF tools/.test(e.message)) ? e.message : 'Could not make the PDF on this device. Please try again.';
    } finally { go.disabled = false; go.textContent = 'Download PDF'; }
  }
  /* The button sits next to "Save for offline" and shows for the same books: those written on VELLORA. */
  function mount() {
    const off = $('#offlineBook'); if (!off || $('#pdfBook')) return;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn secondary'; btn.id = 'pdfBook'; btn.textContent = 'Download PDF';
    off.insertAdjacentElement('afterend', btn);
    const sync = () => { btn.hidden = off.hidden; }; sync();
    new MutationObserver(sync).observe(off, { attributes: true, attributeFilter: ['hidden'] });
    btn.addEventListener('click', () => { const b = openBook(); if (b) show(b); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  window.VelloraPdf = { build, TEMPLATES, parse, templateFor, open: show };
})();
