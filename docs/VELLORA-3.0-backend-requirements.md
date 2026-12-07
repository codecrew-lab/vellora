# VELLORA 3.0: what needs the backend

**Status:** proposal only. Nothing below has been applied to Supabase. Each item needs the owner's approval first.

What already works with no backend changes:
- Reading lists (saved in each browser)
- Quote cards (drawn in the browser)
- "Your submissions" (a record in each browser; shows *Published* once a book is visible in the public Library)

The three features below can't be built honestly in the frontend alone.

---

## 1. Submission status tracking for authors

**Today:** authors can't see a submission's status (received, in review, changes requested, approved, rejected), and they can't see editor feedback. `book_submissions` has no anonymous read access, which is correct, and that stays.

**Proposal:**
- Add to `book_submissions`:
  - `status` (text, default `received`, with a check on the allowed values)
  - `author_feedback` (text, shown to the author)
  - `status_updated_at` (timestamptz)
  - `tracking_hash` (text): a SHA-256 hash of a random tracking code
- Keep editor-only notes in their own column (or table) that is **never** returned to authors.
- On submit, the browser generates the tracking code and stores only its hash. The author sees the code once and keeps it.
- Add a `security definer` RPC, `submission_status(code text)`:
  - Hashes the code and returns only `title, status, author_feedback, status_updated_at` for the matching row.
  - Never lists rows and never returns private notes.
  - Rate-limited through the Edge Function.
- Admin Hub: a status selector and an "author feedback" box, saved through the existing admin Edge Function.

**Frontend work after approval:** show the tracking code on the success screen, add a "Check status" box on submit.html, and add a status pill in "Your submissions".

## 2. Book series

**Today:** no series data exists. The Admin Hub's ordering hint for *The Black Envelopes* / *The Backwards Clock* is hard-coded.

**Proposal:**
- New table `series`:
  - `id`, `slug` (unique), `title`, `description`, `created_at`
  - Public read where it has at least one published book.
- Add to `books`:
  - `series_id` (nullable fk)
  - `series_position` (int)
- The admin Edge Function gets create/edit series actions and lets editors set a book's series and position.
- Public queries read `books.series_id, series_position` along with `series(title, slug)`.

**Frontend work after approval:** a series strip in the book detail view ("Book 2 of 3"), a "Next in series" prompt on the reader's last page (outside the page engine), and series grouping in the Library.

## 3. Reading lists across devices / public lists

**Today:** lists live in each browser only. That's stated in the UI.

**Proposal (needs reader accounts, which VELLORA does not have):**
- Tables `reading_lists` and `reading_list_items`, owned by `auth.uid()`, with row-level security so each owner sees only their own lists.
- An `is_public` flag plus a share slug for read-only public lists.
- This is an auth architecture change, so it is out of scope until reader sign-in is approved.

---

## Deployment of the current frontend work

The site is static, with no build step.
1. Merge the `v2.1/finishing` branch into `main`. GitHub Pages redeploys automatically.
2. The service worker cache is `vellora-app-shell-v53`. Returning visitors get the new files on their next visit, or after one reload.
3. No database, storage or Edge Function deploys are needed.
