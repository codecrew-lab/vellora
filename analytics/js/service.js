/* VELLORA Analytics: data service.
   The only module that talks to an adapter. UI code never sees adapter internals.
   It checks every result against the contract in analytics/README.md, so a malformed or
   partial backend response shows an empty or error state and never a made-up number.

   An adapter is a plain object (see adapters/TEMPLATE.js):
     id, label, kind ('none' | 'sample' | 'live'),
     capabilities: { overview, traffic, reading, audience, activity, realtime }  (booleans)
     auth?: { getSession(), signIn({ email, password }), signOut() }
     getOverview(range), getTraffic(range), getReading(range), getAudience(range), getActivity({ limit })
   A range is { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', timeZone: 'Asia/Kolkata' }. Both ends are inclusive. */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : v == null ? '' : String(v).slice(0, n));

export class AnalyticsError extends Error {
  constructor(message, { kind = 'backend', cause } = {}) { super(message); this.kind = kind; this.cause = cause; }
}

function rows(list, shape) {
  if (list == null) return null;                  // not supported by this backend
  if (!Array.isArray(list)) throw new AnalyticsError('The analytics backend returned an unexpected format.', { kind: 'contract' });
  return list.map(shape).filter(Boolean);
}
const daily = (keys) => (r) => {
  if (!r || !DAY.test(r.date)) return null;
  const o = { date: r.date };
  for (const k of keys) o[k] = num(r[k]);
  return o;
};
const named = (valueKey) => (r) => (r && str(r.name).trim() && num(r[valueKey]) !== null ? { name: str(r.name, 120), [valueKey]: num(r[valueKey]) } : null);

const shapes = {
  overview(o) {
    if (!o || typeof o !== 'object') return null;
    const pick = (x) => (x && typeof x === 'object' ? {
      pageViews: num(x.pageViews), visitors: num(x.visitors), returning: num(x.returning),
      readingSessions: num(x.readingSessions), totalReadingSeconds: num(x.totalReadingSeconds), totalReadingMs: num(x.totalReadingMs) ?? (num(x.totalReadingSeconds) == null ? null : num(x.totalReadingSeconds) * 1000)
    } : null);
    return { current: pick(o.current), previous: pick(o.previous) };
  },
  traffic(o) {
    if (!o || typeof o !== 'object') return null;
    return {
      daily: rows(o.daily, daily(['visitors', 'pageViews'])),
      sources: rows(o.sources, named('visitors')),
      pages: rows(o.pages, (r) => (r && str(r.path) && num(r.pageViews) !== null ? { path: str(r.path, 300), title: str(r.title || r.path, 160), pageViews: num(r.pageViews) } : null))
    };
  },
  reading(o) {
    if (!o || typeof o !== 'object') return null;
    return {
      books: rows(o.books, (r) => (r && str(r.title).trim() && num(r.opens) !== null ? { id: str(r.id, 80), title: str(r.title, 160), opens: num(r.opens), completions: num(r.completions) } : null)),
      categories: rows(o.categories, named('opens')),
      sessionsDaily: rows(o.sessionsDaily, (r) => {
        if (!r || !str(r.date)) return null;
        const seconds = num(r.totalSeconds);
        return { date: str(r.date, 10), sessions: num(r.sessions), totalSeconds: seconds, totalMs: num(r.totalMs) ?? (seconds == null ? null : seconds * 1000) };
      }),
      sessions: rows(o.sessions, (r) => {
        if (!r || !Number.isFinite(Number(r.id))) return null;
        const iso = (v) => { if (v == null || v === '') return null; const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
        return { id: String(r.id), bookTitle: str(r.bookTitle || 'Untitled book', 200), startedAt: iso(r.startedAt), endedAt: iso(r.endedAt), occurredAt: iso(r.occurredAt), durationSeconds: num(r.durationSeconds), durationMs: num(r.durationMs) ?? (num(r.durationSeconds) == null ? null : num(r.durationSeconds) * 1000) };
      }),
      completionRate: (() => { const v = num(o.completionRate); return v !== null && v <= 1 ? v : null; })()
    };
  },
  audience(o) {
    if (!o || typeof o !== 'object') return null;
    return {
      devices: rows(o.devices, named('visitors')),
      browsers: rows(o.browsers, named('visitors')),
      countries: rows(o.countries, named('visitors')),
      newReturningDaily: rows(o.newReturningDaily, daily(['new', 'returning']))
    };
  },
  activity(list) {
    return rows(list, (r) => {
      const t = r && Date.parse(r.at);
      return Number.isFinite(t) ? { at: new Date(t).toISOString(), type: str(r.type, 40) || 'event', label: str(r.label, 160), detail: str(r.detail, 200) } : null;
    }) || [];
  }
};

export function createService(adapter) {
  if (!adapter || typeof adapter !== 'object') throw new Error('No analytics adapter');
  const caps = Object.assign({ overview: false, traffic: false, reading: false, audience: false, activity: false, realtime: false }, adapter.capabilities || {});
  const cache = new Map();
  let inflight = 0;

  async function call(section, method, arg) {
    if (!caps[section] || typeof adapter[method] !== 'function') return { status: 'unsupported' };
    const key = section + JSON.stringify(arg || {});
    if (cache.has(key)) return cache.get(key);
    inflight++;
    try {
      const raw = await Promise.race([
        adapter[method](arg),
        new Promise((_, rej) => setTimeout(() => rej(new AnalyticsError('The analytics backend took too long to answer.', { kind: 'timeout' })), 20000))
      ]);
      const data = shapes[section](raw);
      const res = data == null ? { status: 'unsupported' } : { status: 'ok', data, fetchedAt: new Date().toISOString() };
      if (section !== 'activity') cache.set(key, res);
      return res;
    } catch (err) {
      const e = err instanceof AnalyticsError ? err : new AnalyticsError(err && err.message ? String(err.message).slice(0, 200) : 'The analytics backend could not be reached.', { cause: err });
      if (err && (err.status === 401 || err.kind === 'auth')) e.kind = 'auth';
      else if (err && (err.status === 403 || err.kind === 'forbidden')) e.kind = 'forbidden';
      return { status: 'error', error: e };
    } finally { inflight--; }
  }

  return {
    adapter: { id: adapter.id, label: adapter.label, kind: adapter.kind || 'live' },
    capabilities: caps,
    hasAuth: !!(adapter.auth && typeof adapter.auth.signIn === 'function'),
    get busy() { return inflight > 0; },
    clearCache() { cache.clear(); },
    async session() { try { return adapter.auth && adapter.auth.getSession ? (await adapter.auth.getSession()) || null : null; } catch (_) { return null; } },
    async signIn(email, password) {
      if (!this.hasAuth) throw new AnalyticsError('Analytics sign-in is not connected yet.', { kind: 'not-connected' });
      try { return await adapter.auth.signIn({ email, password }); }
      catch (err) { throw new AnalyticsError(err && err.message ? String(err.message).slice(0, 160) : 'Sign-in failed.', { kind: 'auth', cause: err }); }
    },
    async signOut() { cache.clear(); if (adapter.auth && adapter.auth.signOut) await adapter.auth.signOut(); },
    overview: (range) => call('overview', 'getOverview', range),
    traffic: (range) => call('traffic', 'getTraffic', range),
    reading: (range) => call('reading', 'getReading', range),
    audience: (range) => call('audience', 'getAudience', range),
    activity: (limit = 50) => call('activity', 'getActivity', { limit })
  };
}

/* ---- dates, always in India time ---- */
export const TZ = 'Asia/Kolkata';
export function todayIST() { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
export function addDays(day, n) { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5) + 1; }
export function presetRange(preset, today = todayIST()) {
  if (preset === 'mtd') return { from: today.slice(0, 8) + '01', to: today, timeZone: TZ };
  const n = { '7d': 7, '28d': 28, '90d': 90 }[preset] || 28;
  return { from: addDays(today, -(n - 1)), to: today, timeZone: TZ };
}
export function previousRange(r) { const n = daysBetween(r.from, r.to); return { from: addDays(r.from, -n), to: addDays(r.from, -1), timeZone: TZ }; }
export function isValidDay(s) { return DAY.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')); }
