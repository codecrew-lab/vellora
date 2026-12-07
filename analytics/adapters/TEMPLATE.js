/* TEMPLATE for the real VELLORA Analytics adapter. NOT LOADED by the dashboard.
   Copy it to adapters/live.js only once the separate analytics backend and its API contract
   are approved, then set adapter: 'live' in analytics/config.js.

   Rules (see analytics/README.md):
   - Use only the analytics project's PUBLIC configuration (URL plus publishable/anon key).
     Never a service-role key, never a secret, and never VELLORA's main Supabase project.
   - Real security lives in the backend: every data call must be refused unless the signed-in
     user is an approved analytics viewer. The dashboard's login screen alone is not security.
   - Return null for anything the backend cannot measure. The dashboard then shows
     "Not measured" instead of a number. Never fill gaps with estimates.
   - Ranges arrive as { from:'YYYY-MM-DD', to:'YYYY-MM-DD', timeZone:'Asia/Kolkata' }, both ends inclusive. */

export default {
  id: 'live',
  label: 'VELLORA Analytics',
  kind: 'live',
  // Switch each one on only when the backend really provides it.
  capabilities: { overview: false, traffic: false, reading: false, audience: false, activity: false, realtime: false },

  auth: {
    /** @returns {Promise<{ user: { email: string, name?: string } } | null>} */
    async getSession() { return null; },
    /** Resolve with the session, or throw an Error whose message can be shown to the user. */
    async signIn({ email, password }) { throw new Error('Not implemented'); },
    async signOut() {}
  },

  /** @returns {{ current: Totals, previous: Totals | null }}
   *  Totals = { pageViews, visitors, returning, readingSessions, totalReadingMs } (numbers or null).
   *  previous covers the same number of days immediately before range.from. */
  async getOverview(range) { return null; },

  /** @returns {{ daily: {date, visitors, pageViews}[], sources: {name, visitors}[] | null,
   *              pages: {path, title, pageViews}[] | null }} */
  async getTraffic(range) { return null; },

  /** @returns {{ books: {id, title, opens, completions|null}[] | null, categories: {name, opens}[] | null, bookTime: {id, title, sessions, totalMs}[] | null,
   *              sessionsDaily: {date, sessions, totalMs|null}[] | null, sessions: {bookId, bookTitle, startedAt, endedAt, durationMs}[] | null, completionRate: number(0..1) | null }} */
  async getReading(range) { return null; },

  /** @returns {{ devices: {name, visitors}[] | null, browsers: {name, visitors}[] | null,
   *              countries: {name, visitors}[] | null, newReturningDaily: {date, new, returning}[] | null }} */
  async getAudience(range) { return null; },

  /** Most recent first. type is e.g. 'page_view' | 'book_open'. at is an ISO time.
   *  @returns {{ at, type, label, detail }[]} */
  async getActivity({ limit }) { return []; }
};
