# VELLORA Analytics dashboard

A private analytics dashboard for the owner of VELLORA, at `/vellora/analytics/`. It is frontend only and fully separate from the library, the reader and the landing page. It changes none of their files.

## Current state

- **Connected (live).** `config.js` sets `adapter: 'live'`, which points at the separate analytics Supabase project (`ossyryzkucqgybztuecj`) and its `analytics-dashboard` Edge Function. VELLORA's main Supabase project is not used.
- **Sign-in** uses Supabase Auth email and password. Only the allowlisted admin receives data: the function answers 403 for anyone else, and the dashboard then signs that account out with a clear message. The session is kept in this browser and refreshed automatically. The password is never stored.
- **Read-only.** Requests are `GET ?section=…&from=…&to=…&tz=Asia/Kolkata` (activity has no dates), with headers `apikey` (publishable key) and `Authorization: Bearer <access token>`. The dashboard never sends tracking events.
- **Missing data** is shown as "Not collected". Nothing is estimated.
- **Sample preview, local only.** On `localhost` or `127.0.0.1`, open `analytics/?sample=1` to see the design with generated numbers. It is labelled as sample everywhere and ignored on the live site.
- The page has `noindex`, is not in the sitemap, and is not linked from the public site.

> Hiding the page is **not** security. The dashboard holds no data. Real protection must come from the analytics backend, which must refuse every request that is not from an approved, signed-in viewer.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell, sign-in screen, strict Content Security Policy |
| `analytics.css` | Ivory and charcoal theme with olive accents, light and dark, responsive, print styles |
| `config.js` | Picks the adapter: `'none'` (default) or `'live'` |
| `js/service.js` | The only data layer. Checks every backend response against the contract below. Dates are handled in India time. |
| `js/charts.js` | Dependency-free SVG charts: line chart with crosshair, bar list, segmented bar, sparkline, table view |
| `js/app.js` | Dashboard UI: navigation, date filter, sections, empty, error and retry states, CSV export |
| `adapters/none.js` | Default "not connected" adapter |
| `adapters/sample.js` | Local-only layout preview |
| `adapters/live.js` | The connected adapter: Supabase Auth sign-in and reads from `analytics-dashboard` |
| `adapters/TEMPLATE.js` | Reference for the adapter contract. Not loaded. |

## Connecting the real backend (later, once approved)

1. Build the separate analytics backend and agree on its API. Do not reuse VELLORA's main Supabase project or its key.
2. Copy `adapters/TEMPLATE.js` to `adapters/live.js` and implement it against that API. Use only the analytics project's **public** URL and publishable key. Never a service-role key or any other secret.
3. Turn on only the `capabilities` the backend really supports. Anything turned off shows "Not measured".
4. Set `adapter: 'live'` in `config.js`.
5. If the backend is not on `*.supabase.co`, add its origin to `connect-src` in the CSP in `index.html`.

### Contract

Each range is `{ from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', timeZone: 'Asia/Kolkata' }`, and both ends are inclusive. Every number is a non-negative count or `null`, where `null` means not measured. A list may be `null` if it is not supported.

| Method | Returns |
|---|---|
| `getOverview(range)` | `{ current: Totals, previous: Totals \| null }`. `Totals = { pageViews, visitors, returning, readingSessions, totalReadingMs }`. `previous` is the same number of days just before `from`. |
| `getTraffic(range)` | `{ daily: [{ date, visitors, pageViews }], sources: [{ name, visitors }], pages: [{ path, title, pageViews }] }` |
| `getReading(range)` | `{ books: [{ id, title, opens, completions }], categories: [{ name, opens }], sessionsDaily: [{ date, sessions, totalMs }], sessions: [{ id, bookTitle, startedAt, endedAt, durationMs }], completionRate: 0..1 }` |
| `getAudience(range)` | `{ devices: [{ name, visitors }], browsers: [...], countries: [...] \| null, newReturningDaily: [{ date, new, returning }] }` |
| `getActivity({ limit })` | Newest first: `[{ at: ISO time, type: 'page_view' \| 'book_open' \| …, label, detail }]` |
| `auth.getSession()`, `auth.signIn({ email, password })`, `auth.signOut()` | Session or `null`. `signIn` throws an `Error` with a message that is safe to show. |

Mark `capabilities.realtime: true` only if activity is truly live. The section is then titled "Live activity" and refreshes every 30 seconds. Otherwise it reads "Recent activity".

Errors with `status` 401 or 403 show "Please sign in again". Any other error shows a retry button. A slow backend times out after 20 seconds.

### Data available today

VELLORA sends page views to Google Analytics 4 (`G-KKV5TFYVRM`) and to the separate VELLORA Analytics project. The reader sends privacy-minimised `book_open`, `reading_session` (millisecond duration and exact start/end timestamps, checkpointed during active reading and finalized when the reader pauses), and `reading_complete` events through `analytics-ingest`. The outbox keeps the latest checkpoint for each session and Background Sync retries delivery after the device reconnects. It never sends manuscript text, search terms, review content, names, emails, or form values. Countries are not collected, which is the owner's choice. The central reading charts become populated after the analytics Edge Functions and database migration are deployed to the separate analytics project. The ingestion source is in `supabase/functions/analytics-ingest/index.ts`; the dashboard source is in `supabase/functions/analytics-dashboard/index.ts`. The Apply the SQL migrations in order on analytics project `ossyryzkucqgybztuecj`: `analytics/migrations/202612070001_offline_exact_reading_sessions.sql`, then `analytics/migrations/202612070002_reading_duration_ms.sql`. The first adds idempotency IDs and exact session start/end timestamps; the second adds millisecond-precision duration storage and updates the dashboard RPC. Apply both before deploying the updated `analytics-ingest` function. New reading-session records include their original start time, end time, and exact duration; the dashboard displays individual sessions in India Standard Time and total reading time, not average session time. Historical sessions that predate these columns remain valid but their exact start/end times are marked unavailable.\n\nOffline-first delivery: `analytics-queue.js` stores privacy-minimised events in IndexedDB and retains them until Supabase acknowledges them. The page retries when connectivity returns or the app becomes visible; `sw.js` additionally requests Background Sync where supported. Browser support varies, so if the browser is fully closed and does not support Background Sync, queued events resume syncing the next time VELLORA is opened. Offline data remains on that device until acknowledged. The queue respects the existing opt-out, Do Not Track, and Global Privacy Control settings. Reading GA4 data in the browser would still need a server-side proxy using the GA4 Data API. A service account must never be placed in this frontend.

## Deploying the exact-session backend

The source in `supabase/functions/analytics-ingest/index.ts` accepts offline-replayed events with stable `client_event_id` values and stores `started_at`, `ended_at`, and millisecond-precision `duration_ms`. The dashboard activity feed also returns exact session timestamps and durations. Apply the two SQL migrations above **in order** to the separate analytics project before deploying these function sources:

```sh
supabase link --project-ref ossyryzkucqgybztuecj
supabase db push
supabase functions deploy analytics-ingest
supabase functions deploy analytics-dashboard
```

Do not run these analytics migrations against VELLORA's main database. Opening this pull request does not apply SQL or deploy either function.

## Chart colours

Validated for colour-blind readers on every pair of colours, in both modes. Light: olive `#6b7f1a`, slate `#3d73b0`, plum `#a24d86` on `#fbf8f1`. Dark: olive `#8a9e30`, slate `#4f8ee0`, plum `#c9679c` on `#1f1c17`. The previous period is drawn in neutral grey. Every chart has a "View as table" option, and text never takes a series colour.
