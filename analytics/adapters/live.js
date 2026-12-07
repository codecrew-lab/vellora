/* LIVE adapter: the separate VELLORA Analytics backend (its own Supabase project, not VELLORA's).
   - Sign-in: Supabase Auth email + password (REST, no extra library). Only the allowlisted admin
     gets data; the analytics-dashboard function enforces that and answers 403 for anyone else.
   - Reads: GET {functionUrl}?section=<name>&from=YYYY-MM-DD&to=YYYY-MM-DD (activity: no dates)
     with headers apikey: <publishable key> and Authorization: Bearer <user access token>.
   - Read-only. It never sends tracking events (event ingestion is not deployed).
   - Only the public URL and publishable key are used. No service-role key, no password is stored:
     the session (access + refresh token) is kept in this browser so a reload stays signed in.
   - Anything the backend does not return is passed on as null, shown as "Not collected". */

const cfg = (window.VELLORA_ANALYTICS_CONFIG || {}).live || {};
const URL_BASE = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
const KEY = String(cfg.publishableKey || '');
const FN = String(cfg.functionUrl || (URL_BASE ? URL_BASE + '/functions/v1/analytics-dashboard' : ''));
const STORE = 'vellora.analytics.session.v1';

function httpError(message, status, kind) { const e = new Error(message); e.status = status; e.kind = kind || (status === 401 ? 'auth' : status === 403 ? 'forbidden' : 'backend'); return e; }

/* ---------- session ---------- */
let session = null;
try { session = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (_) { session = null; }
function save(s) {
  session = s && s.access_token ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), email: (s.user && s.user.email) || s.email || '' } : null;
  try { if (session) localStorage.setItem(STORE, JSON.stringify(session)); else localStorage.removeItem(STORE); } catch (_) {}
  return session;
}
async function authPost(path, body, token) {
  const res = await fetch(URL_BASE + '/auth/v1/' + path, { method: 'POST', headers: Object.assign({ apikey: KEY, 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) });
  let data = null; try { data = await res.json(); } catch (_) {}
  return { ok: res.ok, status: res.status, data };
}
let refreshing = null;
async function refresh() {
  if (!session || !session.refresh_token) { save(null); return null; }
  if (!refreshing) refreshing = authPost('token?grant_type=refresh_token', { refresh_token: session.refresh_token })
    .then((r) => (r.ok && r.data && r.data.access_token ? save(r.data) : save(null)))
    .catch(() => session) /* offline: keep the session, the next call reports the network error */
    .finally(() => { refreshing = null; });
  return refreshing;
}
async function validToken() {
  if (!session) return null;
  if (session.expires_at - 60 <= Date.now() / 1000) await refresh();
  return session && session.access_token;
}

/* ---------- reading the dashboard function ---------- */
async function get(section, range) {
  if (!FN || !KEY) throw httpError('The analytics connection is not configured.', 0, 'config');
  const q = new URLSearchParams({ section });
  if (range) { q.set('from', range.from); q.set('to', range.to); q.set('tz', 'Asia/Kolkata'); }
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await validToken();
    if (!token) throw httpError('Your session has ended. Please sign in again.', 401, 'auth');
    let res;
    try { res = await fetch(FN + '?' + q.toString(), { headers: { apikey: KEY, Authorization: 'Bearer ' + token }, cache: 'no-store' }); }
    catch (_) { throw httpError('The analytics backend could not be reached. Check your connection.', 0, 'network'); }
    let body = null; try { body = await res.json(); } catch (_) {}
    if (res.status === 401 && attempt === 0) { await refresh(); continue; }
    if (res.status === 401) { save(null); throw httpError('Your session has ended. Please sign in again.', 401, 'auth'); }
    if (res.status === 403) throw httpError('This account is not allowed to view VELLORA analytics.', 403, 'forbidden');
    if (!res.ok) throw httpError((body && (body.error || body.message) && String(body.error || body.message).slice(0, 160)) || 'The analytics backend returned an error (' + res.status + ').', res.status);
    if (body && typeof body === 'object' && !Array.isArray(body) && 'data' in body && Object.keys(body).every((k) => ['data', 'section', 'from', 'to', 'range', 'generated_at', 'generatedAt', 'tz', 'timezone', 'meta'].includes(k))) body = body.data;
    if (window.VELLORA_ANALYTICS_DEBUG) console.info('[VELLORA Analytics]', section, body);
    return body;
  }
}

/* ---------- mapping (tolerates camelCase and snake_case; unknown or missing -> null) ---------- */
const pick = (o, ...keys) => { if (!o || typeof o !== 'object') return undefined; for (const k of keys) if (o[k] !== undefined) return o[k]; return undefined; };
const n = (v) => (v === undefined || v === null || v === '' ? null : Number.isFinite(+v) ? +v : null);
const day = (v) => (typeof v === 'string' ? v.slice(0, 10) : v);
const list = (v) => (Array.isArray(v) ? v : v == null ? null : undefined);
const mapList = (v, fn) => { const l = list(v); return l === undefined ? null : l === null ? null : l.map(fn); };

function totals(o) {
  if (!o || typeof o !== 'object') return null;
  return {
    pageViews: n(pick(o, 'pageViews', 'page_views', 'pageviews', 'views')),
    visitors: n(pick(o, 'visitors', 'unique_visitors', 'uniqueVisitors', 'users')),
    returning: n(pick(o, 'returning', 'returning_visitors', 'returningVisitors')),
    readingSessions: n(pick(o, 'readingSessions', 'reading_sessions', 'sessions')),
    totalReadingSeconds: n(pick(o, 'totalReadingSeconds', 'total_reading_seconds', 'reading_seconds')),\n    totalReadingMs: n(pick(o, 'totalReadingMs', 'total_reading_ms')) ?? (n(pick(o, 'totalReadingSeconds', 'total_reading_seconds', 'reading_seconds')) == null ? null : n(pick(o, 'totalReadingSeconds', 'total_reading_seconds', 'reading_seconds')) * 1000)
  };
}
const named = (valueKeys) => (r) => ({ name: String(pick(r, 'name', 'label', 'source', 'device', 'browser', 'country', 'category', 'genre') ?? ''), value: n(pick(r, ...valueKeys)) });

export default {
  id: 'live',
  label: 'VELLORA Analytics',
  kind: 'live',
  capabilities: { overview: true, traffic: true, reading: true, audience: true, activity: true, realtime: false },

  auth: {
    async getSession() { if (!session) return null; await validToken(); return session ? { user: { email: session.email } } : null; },
    async signIn({ email, password }) {
      if (!URL_BASE || !KEY) throw new Error('The analytics connection is not configured.');
      let r;
      try { r = await authPost('token?grant_type=password', { email, password }); }
      catch (_) { throw new Error('Could not reach the sign-in service. Check your connection.'); }
      if (!r.ok || !r.data || !r.data.access_token) {
        const msg = r.data && (r.data.error_description || r.data.msg || r.data.message || r.data.error);
        throw new Error(r.status === 400 || r.status === 401 ? (/confirm/i.test(msg || '') ? 'Please confirm your email address first.' : 'Wrong email or password.') : r.status === 429 ? 'Too many attempts. Wait a minute and try again.' : 'Sign-in failed. Please try again.');
      }
      save(r.data);
      return { user: { email: session.email } };
    },
    async signOut() {
      const token = session && session.access_token;
      save(null);
      if (token) { try { await authPost('logout', {}, token); } catch (_) {} }
    }
  },

  async getOverview(range) {
    const b = await get('overview', range);
    const cur = pick(b, 'current', 'totals', 'this_period', 'thisPeriod') ?? b, prev = pick(b, 'previous', 'previous_period', 'previousPeriod', 'compare');
    return { current: totals(cur), previous: totals(prev) };
  },
  async getTraffic(range) {
    const b = await get('traffic', range);
    return {
      daily: mapList(pick(b, 'daily', 'days', 'timeseries', 'series'), (r) => ({ date: day(pick(r, 'date', 'day')), visitors: n(pick(r, 'visitors', 'unique_visitors', 'users')), pageViews: n(pick(r, 'pageViews', 'page_views', 'views')) })),
      sources: mapList(pick(b, 'sources', 'traffic_sources', 'referrers'), (r) => { const x = named(['visitors', 'count', 'users', 'views'])(r); return { name: x.name, visitors: x.value }; }),
      pages: mapList(pick(b, 'pages', 'top_pages', 'topPages'), (r) => ({ path: String(pick(r, 'path', 'page', 'url') ?? ''), title: String(pick(r, 'title', 'name', 'path', 'page') ?? ''), pageViews: n(pick(r, 'pageViews', 'page_views', 'views', 'count')) }))
    };
  },
  async getReading(range) {
    const b = await get('reading', range);
    return {
      books: mapList(pick(b, 'books', 'top_books', 'topBooks'), (r) => ({ id: String(pick(r, 'id', 'book_id', 'bookId') ?? ''), title: String(pick(r, 'title', 'book_title', 'bookTitle', 'name') ?? ''), opens: n(pick(r, 'opens', 'book_opens', 'count')), completions: n(pick(r, 'completions', 'finishes', 'completed')) })),
      categories: mapList(pick(b, 'categories', 'genres'), (r) => { const x = named(['opens', 'count', 'book_opens'])(r); return { name: x.name, opens: x.value }; }),
      sessionsDaily: mapList(pick(b, 'sessionsDaily', 'sessions_daily', 'daily', 'timeline'), (r) => ({ date: day(pick(r, 'date', 'day')), sessions: n(pick(r, 'sessions', 'reading_sessions')), totalSeconds: n(pick(r, 'totalSeconds', 'total_seconds', 'reading_seconds')), totalMs: n(pick(r, 'totalMs', 'total_ms')) ?? (n(pick(r, 'totalSeconds', 'total_seconds', 'reading_seconds')) == null ? null : n(pick(r, 'totalSeconds', 'total_seconds', 'reading_seconds')) * 1000) })),
      sessions: mapList(pick(b, 'sessions', 'readingSessions', 'reading_sessions'), (r) => ({
        id: String(pick(r, 'id', 'event_id') ?? ''),
        bookTitle: String(pick(r, 'bookTitle', 'book_title', 'title') ?? 'Untitled book'),
        startedAt: pick(r, 'startedAt', 'started_at') ?? null,
        endedAt: pick(r, 'endedAt', 'ended_at') ?? null,
        occurredAt: pick(r, 'occurredAt', 'occurred_at') ?? null,
        durationSeconds: n(pick(r, 'durationSeconds', 'duration_seconds')),\n        durationMs: n(pick(r, 'durationMs', 'duration_ms')) ?? (n(pick(r, 'durationSeconds', 'duration_seconds')) == null ? null : n(pick(r, 'durationSeconds', 'duration_seconds')) * 1000)
      })),
      completionRate: (() => { const v = n(pick(b, 'completionRate', 'completion_rate')); return v == null ? null : v > 1 && v <= 100 ? v / 100 : v; })()
    };
  },
  async getAudience(range) {
    const b = await get('audience', range);
    const nv = (keys) => (r) => { const x = named(keys)(r); return { name: x.name, visitors: x.value }; };
    return {
      devices: mapList(pick(b, 'devices', 'device'), nv(['visitors', 'count', 'users'])),
      browsers: mapList(pick(b, 'browsers', 'browser'), nv(['visitors', 'count', 'users'])),
      countries: mapList(pick(b, 'countries', 'country'), nv(['visitors', 'count', 'users'])),
      newReturningDaily: mapList(pick(b, 'newReturningDaily', 'new_returning_daily', 'newVsReturning', 'new_vs_returning'), (r) => ({ date: day(pick(r, 'date', 'day')), new: n(pick(r, 'new', 'new_visitors', 'newVisitors')), returning: n(pick(r, 'returning', 'returning_visitors', 'returningVisitors')) }))
    };
  },
  async getActivity({ limit }) {
    const b = await get('activity', null);
    const rows = Array.isArray(b) ? b : pick(b, 'events', 'items', 'recent', 'activity');
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, limit || 50).map((r) => ({
      at: pick(r, 'at', 'occurred_at', 'created_at', 'timestamp', 'time'),
      type: String(pick(r, 'type', 'event', 'event_type', 'name') ?? 'event'),
      label: String(pick(r, 'label', 'title', 'description', 'page_title', 'book_title', 'path') ?? ''),
      detail: String(pick(r, 'detail', 'path', 'page', 'url') ?? '')
    }));
  }
};
