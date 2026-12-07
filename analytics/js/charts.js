/* VELLORA Analytics: tiny SVG chart kit, no dependencies.
   Follows the dashboard chart rules: 2px lines, 10% area wash, end dots of 8px or more with a
   surface ring, hairline solid grid, one y-axis only, crosshair and tooltip on line charts,
   a "View as table" for every chart, and text that never takes the series colour.
   Every label is inserted with textContent, never innerHTML. */

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
const h = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

export const fmt = {
  int: (v) => (v == null ? 'Not collected' : Math.round(v).toLocaleString('en-IN')),
  compact: (v) => { if (v == null) return '–'; const a = Math.abs(v); if (a >= 1e7) return (v / 1e7).toFixed(1).replace(/\.0$/, '') + 'Cr'; if (a >= 1e5) return (v / 1e5).toFixed(1).replace(/\.0$/, '') + 'L'; if (a >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'; return Math.round(v).toLocaleString('en-IN'); },
  pct: (v) => (v == null ? 'Not collected' : (v * 100).toFixed(v < 0.1 ? 1 : 0) + '%'),
  duration: (s) => { if (s == null) return 'Not collected'; s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm ' + String(r).padStart(2, '0') + 's'; },\n  durationMs: (ms) => { if (ms == null) return 'Not collected'; ms = Math.max(0, Math.round(ms)); const seconds = Math.floor(ms / 1000), rest = ms % 1000, m = Math.floor(seconds / 60), r = seconds % 60, base = m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm ' + String(r).padStart(2, '0') + 's' : m + 'm ' + String(r).padStart(2, '0') + 's'; return base + (rest ? ' ' + String(rest).padStart(3, '0') + 'ms' : ''); },
  day: (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
  dayLong: (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
};

function niceMax(v) { if (!(v > 0)) return 4; const p = Math.pow(10, Math.floor(Math.log10(v))); const m = v / p; const n = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10; return n * p; }

/* ---------- table view (the accessible twin of every chart) ---------- */
export function tableView(columns, rows, caption) {
  const d = h('details', 'vxa-table');
  d.appendChild(h('summary', null, 'View as table'));
  const wrap = h('div', 'vxa-table-scroll'); const t = h('table');
  if (caption) t.appendChild(h('caption', 'vxa-sr', caption));
  const tr = h('tr'); columns.forEach((c) => { const th = h('th', c.num ? 'num' : '', c.label); th.scope = 'col'; tr.appendChild(th); });
  const thead = h('thead'); thead.appendChild(tr); t.appendChild(thead);
  const tb = h('tbody');
  rows.forEach((r) => { const row = h('tr'); columns.forEach((c) => row.appendChild(h('td', c.num ? 'num' : '', c.format ? c.format(r[c.key], r) : r[c.key]))); tb.appendChild(row); });
  t.appendChild(tb); wrap.appendChild(t); d.appendChild(wrap);
  return d;
}

/* ---------- line chart with crosshair ----------
   series: [{ key, label, tone: 's1'|'s2'|'s3'|'muted', values: number[] }] sharing one x (dates). */
export function lineChart(host, { dates, series, format = fmt.int, label, area = true, height = 240 }) {
  host.textContent = '';
  const box = h('div', 'vxa-plot'); host.appendChild(box);
  if (series.length > 1) {
    const lg = h('ul', 'vxa-legend');
    series.forEach((s) => { const li = h('li'); const k = h('span', 'vxa-key line ' + s.tone); k.setAttribute('aria-hidden', 'true'); li.append(k, document.createTextNode(s.label)); lg.appendChild(li); });
    host.insertBefore(lg, box);
  }
  const tip = h('div', 'vxa-tip'); tip.setAttribute('role', 'status'); tip.hidden = true; box.appendChild(tip);
  let idx = dates.length - 1;
  function draw() {
    box.querySelectorAll('svg').forEach((s) => s.remove());
    const W = Math.max(260, box.clientWidth), H = height, m = { t: 14, r: 52, b: 28, l: 44 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b, n = dates.length;
    const all = series.flatMap((s) => s.values.filter((v) => v != null));
    const max = niceMax(Math.max(1, ...all));
    const x = (i) => m.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw), y = (v) => m.t + ih - (v / max) * ih;
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label, tabindex: '0', class: 'vxa-svg' });
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i, yy = Math.round(y(v)) + 0.5;
      el('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: i === 0 ? 'vxa-base' : 'vxa-grid' }, svg);
      const t = el('text', { x: m.l - 8, y: yy + 4, class: 'vxa-tick', 'text-anchor': 'end' }, svg); t.textContent = fmt.compact(v);
    }
    const ticks = Math.min(n, W < 420 ? 3 : 6);
    for (let k = 0; k < ticks; k++) {
      const i = ticks === 1 ? 0 : Math.round((k / (ticks - 1)) * (n - 1));
      const t = el('text', { x: x(i), y: H - 8, class: 'vxa-tick', 'text-anchor': k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle' }, svg); t.textContent = fmt.day(dates[i]);
    }
    [...series].reverse().forEach((s) => {
      const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)]));
      const path = pts.reduce((acc, p, i) => (p ? acc + (acc && pts[i - 1] ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1) : acc), '');
      if (area && s.tone !== 'muted' && series.indexOf(s) === 0) { const f = pts.filter(Boolean); if (f.length > 1) el('path', { d: path + `L${f[f.length - 1][0]} ${y(0)}L${f[0][0]} ${y(0)}Z`, class: 'vxa-area ' + s.tone }, svg); }
      el('path', { d: path, class: 'vxa-line ' + s.tone }, svg);
    });
    const main = series[0], last = [...main.values.keys()].reverse().find((i) => main.values[i] != null);
    if (last != null) {
      el('circle', { cx: x(last), cy: y(main.values[last]), r: 4.5, class: 'vxa-dot ' + main.tone }, svg);
      const t = el('text', { x: x(last) + 8, y: y(main.values[last]) + 4, class: 'vxa-endlabel' }, svg); t.textContent = fmt.compact(main.values[last]);
    }
    const cross = el('line', { y1: m.t, y2: m.t + ih, class: 'vxa-cross', visibility: 'hidden' }, svg);
    const dots = series.map((s) => el('circle', { r: 4.5, class: 'vxa-dot ' + s.tone, visibility: 'hidden' }, svg));
    const hit = el('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' }, svg);
    function show(i, fromKey) {
      idx = Math.max(0, Math.min(n - 1, i));
      const cx = x(idx); cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
      tip.textContent = ''; tip.appendChild(h('div', 'vxa-tip-date', fmt.dayLong(dates[idx])));
      series.forEach((s, j) => {
        const v = s.values[idx];
        if (v != null) { dots[j].setAttribute('cx', cx); dots[j].setAttribute('cy', y(v)); dots[j].setAttribute('visibility', 'visible'); } else dots[j].setAttribute('visibility', 'hidden');
        const row = h('div', 'vxa-tip-row'); const k = h('span', 'vxa-key line ' + s.tone); k.setAttribute('aria-hidden', 'true');
        row.append(k, h('b', null, format(v)), h('span', null, s.label)); tip.appendChild(row);
      });
      tip.hidden = false;
      const left = Math.min(Math.max(cx + 12, 8), W - tip.offsetWidth - 8);
      tip.style.left = (cx + 12 + tip.offsetWidth > W - 8 ? cx - tip.offsetWidth - 12 : left) + 'px';
      tip.style.top = (fromKey ? 8 : 8) + 'px';
    }
    function hide() { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); tip.hidden = true; }
    hit.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); show(Math.round(((e.clientX - r.left - m.l) / iw) * (n - 1))); });
    hit.addEventListener('pointerleave', hide);
    svg.addEventListener('focus', () => show(idx, true));
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(idx + (e.key === 'ArrowRight' ? 1 : -1), true); } else if (e.key === 'Escape') hide(); });
    box.appendChild(svg);
  }
  draw();
  const ro = new ResizeObserver(() => { clearTimeout(ro.t); ro.t = setTimeout(draw, 80); }); ro.observe(box);
  host.appendChild(tableView(
    [{ key: 'date', label: 'Date', format: fmt.dayLong }, ...series.map((s) => ({ key: s.key, label: s.label, num: true, format }))],
    dates.map((d, i) => Object.fromEntries([['date', d], ...series.map((s) => [s.key, s.values[i]])])), label));
}

/* ---------- ranked bar list (one series, one colour, value at the tip) ---------- */
export function barList(host, { rows, format = fmt.int, label, tone = 's1', max = 8, valueLabel = 'Value', nameLabel = 'Name' }) {
  host.textContent = '';
  const top = rows.slice(0, max);
  if (rows.length > max) top.push({ name: 'Other (' + (rows.length - max) + ')', value: rows.slice(max).reduce((s, r) => s + r.value, 0), other: true });
  const peak = Math.max(1, ...top.map((r) => r.value)), total = rows.reduce((s, r) => s + r.value, 0);
  const ul = h('ul', 'vxa-bars'); ul.setAttribute('aria-label', label);
  top.forEach((r) => {
    const li = h('li'); li.tabIndex = 0;
    li.setAttribute('aria-label', `${r.name}: ${format(r.value)}${total ? ', ' + Math.round((r.value / total) * 100) + '% of total' : ''}`);
    const name = h('span', 'vxa-bar-name', r.name); if (r.sub) name.appendChild(h('small', null, r.sub));
    const track = h('span', 'vxa-bar-track'); const bar = h('span', 'vxa-bar ' + (r.other ? 'muted' : tone)); bar.style.width = Math.max(0.6, (r.value / peak) * 100) + '%'; track.appendChild(bar);
    li.append(name, track, h('span', 'vxa-bar-val', format(r.value)));
    li.title = total ? Math.round((r.value / total) * 100) + '% of total' : '';
    ul.appendChild(li);
  });
  host.appendChild(ul);
  host.appendChild(tableView([{ key: 'name', label: nameLabel }, { key: 'value', label: valueLabel, num: true, format }, { key: 'share', label: 'Share', num: true }],
    rows.map((r) => ({ name: r.name, value: r.value, share: total ? ((r.value / total) * 100).toFixed(1) + '%' : '–' })), label));
}

/* ---------- tall segmented bar: one whole split into up to 3 parts ---------- */
export function segmentedBar(host, { parts, label, format = fmt.int }) {
  host.textContent = '';
  const tones = ['s1', 's2', 's3'];
  let list = parts.filter((p) => p.value > 0);
  if (list.length > 3) { const rest = list.slice(2).reduce((s, p) => s + p.value, 0); list = [...list.slice(0, 2), { name: 'Other', value: rest }]; }
  const total = list.reduce((s, p) => s + p.value, 0) || 1;
  const bar = h('div', 'vxa-seg'); bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', label + ': ' + list.map((p) => `${p.name} ${Math.round((p.value / total) * 100)}%`).join(', '));
  list.forEach((p, i) => {
    const s = h('span', 'vxa-seg-part ' + tones[i]); s.style.flexGrow = String(p.value); s.title = `${p.name}: ${format(p.value)} (${Math.round((p.value / total) * 100)}%)`;
    const t = h('span', 'vxa-seg-label', Math.round((p.value / total) * 100) + '%'); s.appendChild(t); bar.appendChild(s);
  });
  const lg = h('ul', 'vxa-legend');
  list.forEach((p, i) => { const li = h('li'); const k = h('span', 'vxa-key box ' + tones[i]); k.setAttribute('aria-hidden', 'true'); li.append(k, document.createTextNode(p.name)); lg.appendChild(li); });
  host.append(bar, lg);
  requestAnimationFrame(() => bar.querySelectorAll('.vxa-seg-part').forEach((s) => { const t = s.firstChild; t.style.visibility = s.clientWidth >= t.scrollWidth + 16 ? 'visible' : 'hidden'; }));
  host.appendChild(tableView([{ key: 'name', label: 'Type' }, { key: 'value', label: 'Visitors', num: true, format }, { key: 'share', label: 'Share', num: true }],
    list.map((p) => ({ name: p.name, value: p.value, share: ((p.value / total) * 100).toFixed(1) + '%' })), label));
}

/* ---------- sparkline for stat tiles ---------- */
export function sparkline(values, label) {
  const W = 120, H = 32, v = values.filter((x) => x != null);
  const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'vxa-spark', role: 'img', 'aria-label': label });
  if (v.length < 2) return svg;
  const max = Math.max(...v), min = Math.min(...v), span = max - min || 1;
  const pts = values.map((x, i) => (x == null ? null : [(i / (values.length - 1)) * (W - 6) + 3, H - 4 - ((x - min) / span) * (H - 8)]));
  el('path', { d: pts.reduce((a, p, i) => (p ? a + (a && pts[i - 1] ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1) : a), ''), class: 'vxa-line s1 thin' }, svg);
  const lastP = pts.filter(Boolean).pop(); el('circle', { cx: lastP[0], cy: lastP[1], r: 3, class: 'vxa-dot s1' }, svg);
  return svg;
}
