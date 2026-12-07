/* VELLORA Analytics: dashboard UI.
   Talks only to service.js. It never makes network requests of its own and never
   shows a number the backend did not return. */
import { createService, presetRange, previousRange, todayIST, addDays, daysBetween, isValidDay, TZ } from './service.js';
import { fmt, lineChart, barList, segmentedBar, sparkline, tableView } from './charts.js';

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const SECTIONS = [
  ['overview', 'Overview'], ['traffic', 'Traffic'], ['reading', 'Reading'],
  ['audience', 'Audience'], ['activity', 'Activity'], ['reports', 'Reports']
];

/* ---------- theme ---------- */
const THEME_KEY = 'vellora.analytics.theme';
function applyTheme(t) { document.documentElement.dataset.theme = t; const b = $('#vxaTheme'); if (b) { b.setAttribute('aria-pressed', String(t === 'dark')); b.title = t === 'dark' ? 'Switch to light' : 'Switch to dark'; } }
applyTheme(localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

/* ---------- adapter selection ---------- */
async function pickAdapter() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (local && new URLSearchParams(location.search).get('sample') === '1') return (await import('../adapters/sample.js')).default;
  const want = (window.VELLORA_ANALYTICS_CONFIG || {}).adapter;
  if (want === 'live') {
    try { return (await import('../adapters/live.js')).default; }
    catch (_) { console.warn('VELLORA Analytics: adapters/live.js is missing; staying disconnected.'); }
  }
  return (await import('../adapters/none.js')).default;
}

/* ---------- state ---------- */
const state = { preset: '28d', range: presetRange('28d'), compare: true, section: 'overview', data: {}, loaded: false };
let svc;

/* ---------- boot ---------- */
(async function boot() {
  svc = createService(await pickAdapter());
  document.body.dataset.adapter = svc.adapter.kind;
  if (svc.adapter.kind === 'sample') return openDashboard();
  if (svc.hasAuth && (await svc.session())) return openDashboard();
  showLogin();
})().catch((e) => { console.error(e); showFatal(); });

function showFatal() { const m = $('#vxaMain'); m.textContent = ''; m.appendChild(empty('The dashboard could not start.', 'Reload the page to try again.')); }

/* ---------- login ---------- */
let loginBound = false;
function showLogin(message) {
  $('#vxaLogin').hidden = false; $('#vxaApp').hidden = true;
  document.title = 'Sign in · VELLORA Analytics';
  const form = $('#vxaLoginForm'), status = $('#vxaLoginStatus'), note = $('#vxaLoginNote');
  status.textContent = message || ''; status.className = 'vxa-status' + (message ? ' error' : '');
  if (!svc.hasAuth) {
    note.hidden = false;
    note.textContent = 'Analytics sign-in is not connected yet. Accounts will work once the separate VELLORA Analytics backend is set up. Until then there is no analytics data to protect or show.';
  }
  /* With a real backend there is nothing to preview without signing in. */
  $('#vxaPreviewShell').hidden = svc.hasAuth;
  setTimeout(() => form.email.focus(), 50);
  if (loginBound) return; loginBound = true;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true; status.textContent = 'Signing in…'; status.className = 'vxa-status';
    try { await svc.signIn(form.email.value.trim(), form.password.value); form.reset(); status.textContent = ''; openDashboard(); }
    catch (err) { status.textContent = err.kind === 'not-connected' ? 'Sign-in is not connected yet. See the note above.' : err.message || 'Sign-in failed. Check your details and try again.'; status.className = 'vxa-status error'; }
    finally { btn.disabled = false; form.password.value = ''; }
  });
  $('#vxaPreviewShell').addEventListener('click', openDashboard);
}

/* ---------- dashboard shell ---------- */
let shellBound = false;
function openDashboard() {
  $('#vxaLogin').hidden = true; $('#vxaApp').hidden = false;
  state.loaded = false; state.data = {};
  if (shellBound) { route(); load(); return; }
  shellBound = true;
  const nav = $('#vxaNav'); nav.textContent = '';
  SECTIONS.forEach(([id, name]) => { const a = h('a', null, name); a.href = '#' + id; a.dataset.section = id; nav.appendChild(a); });
  const pill = $('#vxaSource');
  pill.textContent = svc.adapter.kind === 'sample' ? 'Sample data' : svc.adapter.kind === 'none' ? 'Not connected' : svc.adapter.label;
  pill.className = 'vxa-pill ' + svc.adapter.kind;
  $('#vxaSampleBanner').hidden = svc.adapter.kind !== 'sample';
  $('#vxaConnectBanner').hidden = svc.adapter.kind !== 'none';
  $('#vxaSignOut').hidden = !svc.hasAuth;
  $('#vxaSignOut').onclick = async () => { await svc.signOut(); location.reload(); };
  $('#vxaTheme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem(THEME_KEY, t); applyTheme(t); render(); };
  applyTheme(document.documentElement.dataset.theme);
  initFilters();
  addEventListener('hashchange', route);
  route();
  load();
}

function route() {
  const id = (location.hash || '#overview').slice(1);
  state.section = SECTIONS.some(([s]) => s === id) ? id : 'overview';
  document.querySelectorAll('#vxaNav a').forEach((a) => { const on = a.dataset.section === state.section; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const name = SECTIONS.find(([s]) => s === state.section)[1];
  $('#vxaTitle').textContent = name; document.title = name + ' · VELLORA Analytics';
  render();
  const main = $('#vxaMain'); if (document.activeElement && document.activeElement.closest('#vxaNav')) main.focus({ preventScroll: true });
  scrollTo({ top: 0 });
}

/* ---------- filters (one row, above everything they scope) ---------- */
function initFilters() {
  const sel = $('#vxaPreset'), from = $('#vxaFrom'), to = $('#vxaTo'), cmp = $('#vxaCompare'), custom = $('#vxaCustom');
  const today = todayIST(); from.max = to.max = today;
  const sync = () => { from.value = state.range.from; to.value = state.range.to; custom.hidden = state.preset !== 'custom'; $('#vxaRangeText').textContent = fmt.dayLong(state.range.from) + ' – ' + fmt.dayLong(state.range.to) + ' · India time'; };
  sel.onchange = () => { state.preset = sel.value; if (sel.value !== 'custom') { state.range = presetRange(sel.value); load(); } sync(); };
  const applyCustom = () => {
    const err = $('#vxaRangeError'); err.textContent = '';
    if (!isValidDay(from.value) || !isValidDay(to.value)) return;
    if (from.value > to.value) { err.textContent = 'The start date must be before the end date.'; return; }
    if (daysBetween(from.value, to.value) > 366) { err.textContent = 'Choose a range of one year or less.'; return; }
    state.range = { from: from.value, to: to.value, timeZone: TZ }; load(); sync();
  };
  from.onchange = to.onchange = applyCustom;
  cmp.checked = state.compare; cmp.onchange = () => { state.compare = cmp.checked; render(); };
  $('#vxaRefresh').onclick = () => { svc.clearCache(); load(); };
  sync();
}

/* ---------- data loading (refetch keeps the current frame, slightly faded) ---------- */
let loadSeq = 0;
async function load() {
  const seq = ++loadSeq, r = state.range, prev = previousRange(r);
  document.body.classList.add('vxa-loading');
  const [overview, traffic, trafficPrev, reading, audience, activity] = await Promise.all([
    svc.overview(r), svc.traffic(r), svc.traffic(prev), svc.reading(r), svc.audience(r), svc.activity(50)
  ]);
  if (seq !== loadSeq) return;
  /* Session expired or revoked: back to sign-in instead of a page of errors. */
  if ([overview, traffic, reading, audience, activity].some((x) => x && x.status === 'error' && x.error.kind === 'auth')) {
    document.body.classList.remove('vxa-loading'); svc.clearCache();
    try { await svc.signOut(); } catch (_) {}
    return showLogin('Your session has ended. Please sign in again.');
  }
  /* Signed in, but not the allowlisted admin: one clear message instead of an error on every card. */
  if ([overview, traffic, reading, audience, activity].every((x) => x && x.status === 'error' && x.error.kind === 'forbidden')) {
    document.body.classList.remove('vxa-loading'); svc.clearCache();
    try { await svc.signOut(); } catch (_) {}
    return showLogin('This account is not allowed to view VELLORA analytics. Sign in with the admin account.');
  }
  state.data = { overview, traffic, trafficPrev, reading, audience, activity };
  state.loaded = true; state.updated = new Date();
  document.body.classList.remove('vxa-loading');
  $('#vxaUpdated').textContent = 'Updated ' + state.updated.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TZ }) + ' IST';
  render();
  clearTimeout(load.timer);
  if (svc.capabilities.realtime) load.timer = setTimeout(async () => { const a = await svc.activity(50); state.data.activity = a; if (state.section === 'activity' || state.section === 'overview') render(); }, 30000);
}

/* ---------- building blocks ---------- */
function card(title, sub, { wide = false, id } = {}) {
  const c = h('section', 'vxa-card' + (wide ? ' wide' : '')); if (id) c.id = id;
  const hd = h('header', 'vxa-card-hd'); const t = h('h3', null, title); hd.appendChild(t); if (sub) hd.appendChild(h('p', null, sub));
  c.appendChild(hd); const body = h('div', 'vxa-card-body'); c.appendChild(body);
  c.labelledBy = t; return { el: c, body };
}
function empty(title, text, action) {
  const d = h('div', 'vxa-empty'); d.appendChild(h('div', 'vxa-empty-mark', 'V')); d.appendChild(h('b', null, title)); if (text) d.appendChild(h('p', null, text));
  if (action) { const b = h('button', 'vxa-btn ghost', action.label); b.type = 'button'; b.onclick = action.onClick; d.appendChild(b); }
  return d;
}
function stateBlock(res, what) {
  if (!state.loaded) { const s = h('div', 'vxa-skel'); s.setAttribute('aria-hidden', 'true'); return s; }
  if (!res || res.status === 'unsupported') return empty(svc.adapter.kind === 'none' ? 'Not connected yet' : 'Not collected', svc.adapter.kind === 'none' ? `${what} will appear here once the analytics backend is connected.` : `${what} ${/s$/.test(what) ? 'are' : 'is'} not collected yet.`);
  if (res.status === 'error') {
    const k = res.error.kind;
    if (k === 'forbidden') return empty('Not allowed', 'This account is not allowed to view VELLORA analytics. Sign in with the admin account.', { label: 'Sign out', onClick: async () => { await svc.signOut(); location.reload(); } });
    return empty(k === 'auth' ? 'Please sign in again' : 'Could not load ' + what.toLowerCase(), res.error.message, k === 'auth' ? { label: 'Sign in', onClick: () => location.reload() } : { label: 'Try again', onClick: () => { svc.clearCache(); load(); } });
  }
  return null;
}
function delta(cur, prev) {
  if (cur == null || prev == null || !state.compare) return null;
  if (prev === 0) return cur === 0 ? { text: 'No change', dir: 0 } : { text: 'New', dir: 1 };
  const p = (cur - prev) / prev; return { text: (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p * 100).toFixed(Math.abs(p) < 0.1 ? 1 : 0) + '%', dir: Math.sign(p) };
}
function deltaEl(d) {
  if (!d) return null;
  const s = h('span', 'vxa-delta ' + (d.dir > 0 ? 'up' : d.dir < 0 ? 'down' : 'flat'));
  const arrow = h('span', null, d.dir > 0 ? '▲ ' : d.dir < 0 ? '▼ ' : '● '); arrow.setAttribute('aria-hidden', 'true');
  s.append(arrow, document.createTextNode(d.text + ' vs previous ' + daysBetween(state.range.from, state.range.to) + ' days'));
  return s;
}
function tile(label, value, format, prev, spark) {
  const t = h('div', 'vxa-tile'); t.appendChild(h('span', 'vxa-tile-label', label));
  t.appendChild(h('b', 'vxa-tile-value' + (value == null ? ' none' : ''), format(value)));
  const d = deltaEl(delta(value, prev)); if (d) t.appendChild(d);
  if (spark && spark.filter((v) => v != null).length > 1) t.appendChild(sparkline(spark, label + ' trend'));
  return t;
}
const datesOf = (r) => { const out = []; for (let d = r.from; d <= r.to; d = addDays(d, 1)) out.push(d); return out; };
const byDate = (rows, key, dates) => { const m = new Map((rows || []).map((x) => [x.date, x[key]])); return dates.map((d) => (m.has(d) ? m.get(d) : null)); };

/* ---------- sections ---------- */
function render() {
  if (!$('#vxaApp') || $('#vxaApp').hidden) return;
  const main = $('#vxaMain'); main.textContent = '';
  const grid = h('div', 'vxa-grid'); main.appendChild(grid);
  ({ overview, traffic, reading, audience, activity, reports })[state.section](grid);
}

function visitorsChart(host, metric = 'visitors', label = 'Visitors') {
  const t = state.data.traffic, block = stateBlock(t, label + ' by day'); if (block) return host.appendChild(block);
  if (!t.data.daily || !t.data.daily.length) return host.appendChild(empty('No visits in this period', 'Try a longer date range.'));
  const dates = datesOf(state.range), series = [{ key: 'cur', label: label + ' (this period)', tone: 's1', values: byDate(t.data.daily, metric, dates) }];
  const tp = state.data.trafficPrev;
  if (state.compare && tp && tp.status === 'ok' && tp.data.daily && tp.data.daily.length) {
    const pd = datesOf(previousRange(state.range)); series.push({ key: 'prev', label: label + ' (previous period)', tone: 'muted', values: byDate(tp.data.daily, metric, pd) });
  }
  if (series.length === 1) series[0].label = label;
  lineChart(host, { dates, series, label: label + ' per day, ' + fmt.day(state.range.from) + ' to ' + fmt.day(state.range.to) });
}

function overview(grid) {
  const o = state.data.overview, hero = card('Visitors', 'Estimated unique visitors in the selected period', { wide: true });
  grid.appendChild(hero.el);
  const block = stateBlock(o, 'Visitor totals');
  if (block) hero.body.appendChild(block);
  else {
    const cur = o.data.current || {}, prev = o.data.previous || {};
    const top = h('div', 'vxa-hero'); const fig = h('div', 'vxa-hero-fig');
    fig.appendChild(h('b', 'vxa-hero-num' + (cur.visitors == null ? ' none' : ''), fmt.int(cur.visitors)));
    const d = deltaEl(delta(cur.visitors, prev.visitors)); if (d) fig.appendChild(d);
    top.appendChild(fig); hero.body.appendChild(top);
    const daily = state.data.traffic && state.data.traffic.status === 'ok' ? state.data.traffic.data.daily || [] : [];
    const dates = datesOf(state.range);
    const tiles = h('div', 'vxa-tiles');
    tiles.append(
      tile('Page views', cur.pageViews, fmt.int, prev.pageViews, byDate(daily, 'pageViews', dates)),
      tile('Returning visitors', cur.returning, fmt.int, prev.returning),
      tile('Reading sessions', cur.readingSessions, fmt.int, prev.readingSessions),
      tile('Total reading time', cur.totalReadingMs, fmt.durationMs, prev.totalReadingMs)
    );
    hero.body.appendChild(tiles);
  }
  const vc = card('Visitors over time', state.compare ? 'This period against the one before it' : 'Daily visitors', { wide: true }); grid.appendChild(vc.el); visitorsChart(vc.body);
  const pages = card('Most visited pages', 'Page views'); grid.appendChild(pages.el); pagesList(pages.body, 5);
  const books = card('Most opened books', 'Book opens'); grid.appendChild(books.el); booksList(books.body, 5);
}

function pagesList(host, max = 10) {
  const t = state.data.traffic, b = stateBlock(t, 'Page views'); if (b) return host.appendChild(b);
  if (!t.data.pages) return host.appendChild(empty('Not collected', 'Pages are not collected yet.'));
  if (!t.data.pages.length) return host.appendChild(empty('No page views yet', 'Nothing was recorded in this period.'));
  barList(host, { rows: t.data.pages.map((p) => ({ name: p.title, sub: p.path, value: p.pageViews })), label: 'Most visited pages', max, nameLabel: 'Page', valueLabel: 'Page views' });
}
function booksList(host, max = 10) {
  const r = state.data.reading, b = stateBlock(r, 'Book opens'); if (b) return host.appendChild(b);
  if (!r.data.books) return host.appendChild(empty('Not collected', 'Book opens are not collected yet.'));
  if (!r.data.books.length) return host.appendChild(empty('No books opened yet', 'Nothing was recorded in this period.'));
  barList(host, { rows: r.data.books.map((x) => ({ name: x.title, value: x.opens })), label: 'Most opened books', max, nameLabel: 'Book', valueLabel: 'Opens' });
}

function summaries(host) {
  const t = state.data.traffic, b = stateBlock(t, 'Weekly and monthly summaries'); if (b) return host.appendChild(b);
  const daily = t.data.daily || []; if (!daily.length) return host.appendChild(empty('No visits in this period'));
  const group = (keyFn) => { const m = new Map(); daily.forEach((d) => { const k = keyFn(d.date); const g = m.get(k) || { period: k, visitors: 0, pageViews: 0, days: 0 }; g.visitors += d.visitors || 0; g.pageViews += d.pageViews || 0; g.days++; m.set(k, g); }); return [...m.values()]; };
  const weekStart = (d) => { const x = new Date(d + 'T00:00:00Z'); const dow = (x.getUTCDay() + 6) % 7; return addDays(d, -dow); };
  const weeks = group((d) => 'Week of ' + fmt.day(weekStart(d)));
  const months = group((d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
  const wrap = h('div', 'vxa-summaries');
  [['By week', weeks], ['By month', months]].forEach(([name, rows]) => {
    const box = h('div', 'vxa-sumtable'); box.appendChild(h('h4', null, name));
    const t2 = h('table'); const hr = h('tr'); ['Period', 'Visitors', 'Page views', 'Days'].forEach((x, i) => { const th = h('th', i ? 'num' : '', x); th.scope = 'col'; hr.appendChild(th); });
    const th = h('thead'); th.appendChild(hr); t2.appendChild(th); const tb = h('tbody');
    rows.forEach((r) => { const tr = h('tr'); tr.append(h('td', null, r.period), h('td', 'num', fmt.int(r.visitors)), h('td', 'num', fmt.int(r.pageViews)), h('td', 'num', String(r.days))); tb.appendChild(tr); });
    t2.appendChild(tb); const sc = h('div', 'vxa-table-scroll'); sc.appendChild(t2); box.appendChild(sc); wrap.appendChild(box);
  });
  host.appendChild(wrap);
}

function traffic(grid) {
  const a = card('Daily visitors', state.compare ? 'This period against the one before it' : null, { wide: true }); grid.appendChild(a.el); visitorsChart(a.body, 'visitors', 'Visitors');
  const b = card('Page views per day', null, { wide: true }); grid.appendChild(b.el); visitorsChart(b.body, 'pageViews', 'Page views');
  const s = card('Traffic sources', 'Where visitors came from'); grid.appendChild(s.el);
  const t = state.data.traffic, blk = stateBlock(t, 'Traffic sources');
  if (blk) s.body.appendChild(blk); else if (!t.data.sources) s.body.appendChild(empty('Not collected', 'Sources are not collected yet.'));
  else if (!t.data.sources.length) s.body.appendChild(empty('No visits in this period')); else barList(s.body, { rows: t.data.sources.map((x) => ({ name: x.name, value: x.visitors })), label: 'Traffic sources', nameLabel: 'Source', valueLabel: 'Visitors' });
  const p = card('Most visited pages', 'Page views'); grid.appendChild(p.el); pagesList(p.body);
  const w = card('Weekly and monthly summaries', null, { wide: true }); grid.appendChild(w.el); summaries(w.body);
}

function reading(grid) {
  const r = state.data.reading, blk = (what) => stateBlock(r, what);
  const top = card('Reading at a glance', 'Exact tracked reading time; no averages', { wide: true }); grid.appendChild(top.el);
  const b0 = blk('Reading figures');
  if (b0) top.body.appendChild(b0);
  else {
    const o = state.data.overview && state.data.overview.status === 'ok' ? state.data.overview.data : { current: {}, previous: {} };
    const tiles = h('div', 'vxa-tiles');
    tiles.append(
      tile('Reading sessions', o.current && o.current.readingSessions, fmt.int, o.previous && o.previous.readingSessions),
      tile('Total reading time', o.current && o.current.totalReadingMs, fmt.durationMs, o.previous && o.previous.totalReadingMs),
      tile('Completion rate', r.data.completionRate, fmt.pct, null)
    );
    top.body.appendChild(tiles);
  }
  const bk = card('Most opened books', 'Book opens in this period'); grid.appendChild(bk.el); booksList(bk.body);
  const bt = card('Reading time by book', 'Exact accumulated reading duration per book'); grid.appendChild(bt.el);
  const btBlock = blk('Reading time by book');
  if (btBlock) bt.body.appendChild(btBlock);
  else if (!r.data.bookTime) bt.body.appendChild(empty('Not collected', 'Per-book reading time is not available yet.'));
  else if (!r.data.bookTime.length) bt.body.appendChild(empty('No reading time yet', 'Open a book and read to record its exact time.'));
  else barList(bt.body, { rows: r.data.bookTime.map((x) => ({ name: x.title, value: x.totalMs, sub: x.sessions + ' reading sessions' })), label: 'Exact reading time by book', format: fmt.durationMs, nameLabel: 'Book', valueLabel: 'Total reading time' });
  const cat = card('Popular categories', 'Book opens by genre'); grid.appendChild(cat.el);
  const b1 = blk('Categories'); if (b1) cat.body.appendChild(b1); else if (!r.data.categories) cat.body.appendChild(empty('Not collected')); else if (!r.data.categories.length) cat.body.appendChild(empty('No books opened yet')); else barList(cat.body, { rows: r.data.categories.map((x) => ({ name: x.name, value: x.opens })), label: 'Popular categories', nameLabel: 'Category', valueLabel: 'Opens', tone: 's2' });

  const tl = card('Reading activity', 'Number of recorded reading sessions per day', { wide: true }); grid.appendChild(tl.el);
  const b2 = blk('Reading sessions');
  if (b2) tl.body.appendChild(b2); else if (!r.data.sessionsDaily || !r.data.sessionsDaily.length) tl.body.appendChild(empty('Not collected', 'Reading sessions are not collected yet.'));
  else { const dates = datesOf(state.range); lineChart(tl.body, { dates, series: [{ key: 'sessions', label: 'Reading sessions', tone: 's1', values: byDate(r.data.sessionsDaily, 'sessions', dates) }], label: 'Reading sessions per day' }); }

  const du = card('Exact reading time', 'Total tracked time per day, not an average', { wide: true }); grid.appendChild(du.el);
  const b3 = blk('Reading duration');
  if (b3) du.body.appendChild(b3); else if (!r.data.sessionsDaily || !r.data.sessionsDaily.some((x) => x.totalMs != null)) du.body.appendChild(empty('Not collected', 'Exact reading time is not collected yet.'));
  else { const dates = datesOf(state.range); lineChart(du.body, { dates, series: [{ key: 'totalMs', label: 'Total reading time', tone: 's2', values: byDate(r.data.sessionsDaily, 'totalMs', dates) }], label: 'Total reading time per day', format: fmt.durationMs, area: false }); }

  const sc = card('Individual reading sessions', 'Exact start time, end time and duration · India Standard Time', { wide: true }); grid.appendChild(sc.el);
  if (b3) sc.body.appendChild(empty('Exact session history unavailable', 'The database migration and updated analytics function must be deployed before exact session records appear.'));
  else if (!Array.isArray(r.data.sessions) || !r.data.sessions.length) sc.body.appendChild(empty('No exact sessions recorded yet', 'New sessions will appear here after the updated analytics backend is deployed.'));
  else {
    const stamp = (value) => value ? new Date(value).toLocaleString('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }) + ' IST' : '—';
    const rows = r.data.sessions.map((x) => ({ bookTitle: x.bookTitle, startedAt: x.startedAt, endedAt: x.endedAt, durationMs: x.durationMs }));
    sc.body.appendChild(tableView([
      { key: 'bookTitle', label: 'Book' },
      { key: 'startedAt', label: 'Started', format: stamp },
      { key: 'endedAt', label: 'Ended', format: stamp },
      { key: 'durationMs', label: 'Exact duration', num: true, format: fmt.durationMs }
    ], rows, 'Individual reading sessions with exact start, end and duration in India Standard Time'));
  }
}

function audience(grid) {
  const a = state.data.audience, blk = (w) => stateBlock(a, w);
  const dv = card('Devices', 'Share of visitors'); grid.appendChild(dv.el);
  const b1 = blk('Devices'); if (b1) dv.body.appendChild(b1); else if (!a.data.devices || !a.data.devices.length) dv.body.appendChild(empty('Not collected')); else segmentedBar(dv.body, { parts: a.data.devices.map((x) => ({ name: x.name, value: x.visitors })), label: 'Visitors by device' });
  const br = card('Browsers', 'Visitors'); grid.appendChild(br.el);
  const b2 = blk('Browsers'); if (b2) br.body.appendChild(b2); else if (!a.data.browsers || !a.data.browsers.length) br.body.appendChild(empty('Not collected')); else barList(br.body, { rows: a.data.browsers.map((x) => ({ name: x.name, value: x.visitors })), label: 'Visitors by browser', nameLabel: 'Browser', valueLabel: 'Visitors', tone: 's2' });
  const nr = card('New and returning visitors', 'Per day', { wide: true }); grid.appendChild(nr.el);
  const b3 = blk('New and returning visitors');
  if (b3) nr.body.appendChild(b3); else if (!a.data.newReturningDaily || !a.data.newReturningDaily.length) nr.body.appendChild(empty('Not collected'));
  else { const dates = datesOf(state.range); lineChart(nr.body, { dates, area: false, label: 'New and returning visitors per day', series: [{ key: 'new', label: 'New', tone: 's1', values: byDate(a.data.newReturningDaily, 'new', dates) }, { key: 'ret', label: 'Returning', tone: 's2', values: byDate(a.data.newReturningDaily, 'returning', dates) }] }); }
  const co = card('Countries', null); grid.appendChild(co.el);
  const b4 = blk('Countries'); if (b4) co.body.appendChild(b4); else if (!a.data.countries) co.body.appendChild(empty('Not shown', 'Country data is not collected for this dashboard.')); else if (!a.data.countries.length) co.body.appendChild(empty('No visits in this period')); else barList(co.body, { rows: a.data.countries.map((x) => ({ name: x.name, value: x.visitors })), label: 'Visitors by country', nameLabel: 'Country', valueLabel: 'Visitors', tone: 's3' });
}

function activity(grid) {
  const live = svc.capabilities.realtime;
  const c = card(live ? 'Live activity' : 'Recent activity', live ? 'Updates every 30 seconds' : 'As of the last refresh. This is not a live feed.', { wide: true }); grid.appendChild(c.el);
  if (live) { const p = h('span', 'vxa-pill live', 'Live'); c.el.querySelector('header').appendChild(p); }
  const res = state.data.activity, b = stateBlock(res, 'Recent activity'); if (b) return c.body.appendChild(b);
  if (!res.data.length) return c.body.appendChild(empty('No recent activity', 'Nothing has been recorded recently.'));
  const filters = h('div', 'vxa-seg-filter'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Show');
  const list = h('ol', 'vxa-feed');
  const kinds = [['all', 'Everything'], ['page_view', 'Page views'], ['book_open', 'Book openings'], ['reading_session', 'Reading sessions'], ['reading_complete', 'Completions']];
  let cur = 'all';
  const draw = () => {
    list.textContent = '';
    res.data.filter((e) => cur === 'all' || e.type === cur).forEach((e) => {
      const li = h('li'); const dot = h('span', 'vxa-feed-dot ' + (e.type === 'book_open' ? 's2' : 's1')); dot.setAttribute('aria-hidden', 'true');
      const time = h('time', null, new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TZ })); time.dateTime = e.at;
      const txt = h('div');
      const stamp = (value) => value ? new Date(value).toLocaleTimeString('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' IST' : '—';
      const detail = e.type === 'reading_session' && e.startedAt && e.endedAt
        ? 'Started ' + stamp(e.startedAt) + ' · Ended ' + stamp(e.endedAt) + ' · ' + fmt.durationMs(e.durationMs)
        : e.detail;
      txt.append(h('b', null, e.label || e.type), h('small', null, detail));
      li.append(dot, txt, time); list.appendChild(li);
    });
    if (!list.children.length) list.appendChild(h('li', 'vxa-feed-none', 'Nothing of this kind recently.'));
  };
  kinds.forEach(([k, n]) => { const btn = h('button', k === cur ? 'on' : '', n); btn.type = 'button'; btn.setAttribute('aria-pressed', String(k === cur)); btn.onclick = () => { cur = k; filters.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === btn); x.setAttribute('aria-pressed', String(x === btn)); }); draw(); }; filters.appendChild(btn); });
  c.body.append(filters, list); draw();
}

/* ---------- reports & CSV ---------- */
function csvCell(v) { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function download(name, header, rows) {
  const lines = [];
  if (svc.adapter.kind === 'sample') lines.push(csvCell('SAMPLE DATA - not real VELLORA numbers'));
  lines.push(header.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = h('a'); a.href = URL.createObjectURL(blob); a.download = (svc.adapter.kind === 'sample' ? 'SAMPLE-' : '') + 'vellora-' + name + '-' + state.range.from + '-to-' + state.range.to + '.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportsList() {
  const d = state.data, ok = (x) => x && x.status === 'ok';
  return [
    ['Summary', 'Totals for the period and the one before it', ok(d.overview), () => { const c = d.overview.data.current || {}, p = d.overview.data.previous || {}; download('summary', ['Metric', 'This period', 'Previous period'], [['Period', state.range.from + ' to ' + state.range.to, previousRange(state.range).from + ' to ' + previousRange(state.range).to], ['Visitors', c.visitors, p.visitors], ['Page views', c.pageViews, p.pageViews], ['Returning visitors', c.returning, p.returning], ['Reading sessions', c.readingSessions, p.readingSessions], ['Total reading milliseconds', c.totalReadingMs, p.totalReadingMs]]); }],
    ['Daily traffic', 'Visitors and page views per day', ok(d.traffic) && d.traffic.data.daily, () => download('daily-traffic', ['Date', 'Visitors', 'Page views'], d.traffic.data.daily.map((r) => [r.date, r.visitors, r.pageViews]))],
    ['Traffic sources', 'Visitors by source', ok(d.traffic) && d.traffic.data.sources, () => download('sources', ['Source', 'Visitors'], d.traffic.data.sources.map((r) => [r.name, r.visitors]))],
    ['Pages', 'Page views by page', ok(d.traffic) && d.traffic.data.pages, () => download('pages', ['Page', 'Path', 'Page views'], d.traffic.data.pages.map((r) => [r.title, r.path, r.pageViews]))],
    ['Books', 'Opens and completions by book', ok(d.reading) && d.reading.data.books, () => download('books', ['Book', 'Opens', 'Completions'], d.reading.data.books.map((r) => [r.title, r.opens, r.completions]))],
    ['Categories', 'Book opens by genre', ok(d.reading) && d.reading.data.categories, () => download('categories', ['Category', 'Opens'], d.reading.data.categories.map((r) => [r.name, r.opens]))],
    ['Exact reading sessions', 'Individual start, end and duration in IST', ok(d.reading) && d.reading.data.sessions, () => download('reading-sessions', ['Book', 'Started (IST)', 'Ended (IST)', 'Duration (ms)'], d.reading.data.sessions.map((r) => [r.bookTitle, r.startedAt, r.endedAt, r.durationMs]))],
    ['Reading time by book', 'Exact total reading duration for each book', ok(d.reading) && d.reading.data.bookTime, () => download('reading-time-by-book', ['Book', 'Sessions', 'Total duration (ms)'], d.reading.data.bookTime.map((r) => [r.title, r.sessions, r.totalMs]))],
    ['Devices and browsers', 'Visitors by device and browser', ok(d.audience) && (d.audience.data.devices || d.audience.data.browsers), () => download('devices-browsers', ['Type', 'Name', 'Visitors'], [...(d.audience.data.devices || []).map((r) => ['Device', r.name, r.visitors]), ...(d.audience.data.browsers || []).map((r) => ['Browser', r.name, r.visitors])])]
  ];
}
function reports(grid) {
  const c = card('Export reports', 'CSV files for the selected dates. They open in Excel, Numbers or Google Sheets.', { wide: true }); grid.appendChild(c.el);
  const list = h('ul', 'vxa-exports'); let any = false;
  exportsList().forEach(([name, desc, available, fn]) => {
    const li = h('li'); const t = h('div'); t.append(h('b', null, name), h('small', null, available ? desc : 'Not available: no data from the analytics backend.'));
    const b = h('button', 'vxa-btn', 'Download CSV'); b.type = 'button'; b.disabled = !available || !state.loaded; b.setAttribute('aria-label', 'Download ' + name + ' as CSV'); b.onclick = fn;
    if (available) any = true; li.append(t, b); list.appendChild(li);
  });
  c.body.appendChild(list);
  if (!any && state.loaded) c.body.appendChild(h('p', 'vxa-note', svc.adapter.kind === 'none' ? 'Exports become available once the analytics backend is connected.' : 'Nothing to export for these dates.'));
  const p = card('Printable summary', 'A one-page overview of the selected dates, ready to save as PDF', { wide: true }); grid.appendChild(p.el);
  const b = h('button', 'vxa-btn ghost', 'Open print view'); b.type = 'button'; b.disabled = !(state.data.overview && state.data.overview.status === 'ok');
  b.onclick = () => { location.hash = '#overview'; setTimeout(() => print(), 400); };
  p.body.appendChild(b);
}
