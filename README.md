# VELLORA
A manuscript-inspired static reading website built with HTML, CSS and JavaScript. No Node.js, local terminal or build step is required.

## Included
- Preserves the supplied homepage and centre-split manuscript opening animation.
- Removes hardcoded sample books; public catalogue loads only published rows from Supabase `public.books`.
- Search, genre filters, featured story, Recently Read, and exactly three themes: Enhanced Manuscript, Classic Vellum, Dark Heritage.
- PDF.js reader with page navigation, chapter outline, keyboard/touch navigation, local progress, bookmarks and optional page-turn sound.
- Private PDF access through short-lived signed URLs from `book-files`.
- Private admin dashboard at `admin.html`, using a server-verified access code and signed admin sessions. Books can be saved privately as drafts or explicitly published.
- Reader-facing **Report a problem** flow from both the book details dialog and reader settings. Reports are validated, rate-limited and stored privately for admin moderation as Pending, Fixed or Rejected.
- No public reader signup or sample catalogue; book publishing and moderation remain admin-only.

## Supabase
Project ref: `egyrlxgpgkflcejtgvvc`; URL and public publishable key are in `config.js`. These are public-client values; never put a secret/service-role key in GitHub or browser code.
Existing objects are reused: `public.books`, public `book-covers`, private `book-files`, and legacy `vellora-books`. The original library foundation also includes migrations for its protected publishing and reader systems. The Book Quality System adds `public.book_quality_reports` and a private IP-hash rate-limit table; both have RLS enabled and are inaccessible to anonymous readers. The Edge Function uses its service-role key for report storage and admin moderation. The limiter RPC is executable only by `service_role`. No service-role key is placed in browser files. Admin role checks use trusted `app_metadata`, not editable User Metadata.

## Admin setup
In Supabase Authentication → Users, invite/create the admin account. Set trusted **App Metadata** to `{"role":"admin"}` (not User Metadata), then sign out and back in. Open `/admin.html`.
The requested code `123098` is not embedded in public browser code because a shared PIN in JavaScript can be discovered. The current login uses Supabase email/password plus the trusted admin role. If a separate PIN is required, it needs server-side verification with an Edge Function secret and rate limiting.

## Deployment
Deploy the repository root with the included GitHub Pages workflow. After merging, open repository Settings → Pages and select GitHub Actions as the source. The workflow checks out the repository and publishes the static files directly; no build command or Node.js setup is required. See `TESTING.md` for the release checklist.

## Book Quality System\n- Readers can report a missing chapter, text error, formatting issue, PDF/download problem, incorrect book details or another problem from the Library book dialog or reader settings.\n- Reports include the selected book, optional chapter/page and a required description; the server verifies that the book is published.\n- A client-generated request ID makes retries idempotent. The Edge Function rate-limits each IP hash to five reports per hour.\n- Admin Hub lists reports and supports Pending, Fixed and Rejected states with an optional private admin note.\n- Reports are not shown publicly and no reader email or phone number is collected.\n\n## Verification still required
A real browser session, real admin upload, live PDF reading/download, and deployed GitHub Pages URL still need testing. The code has not been represented as end-to-end tested against a real browser/admin session.
