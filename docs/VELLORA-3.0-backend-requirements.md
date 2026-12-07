# VELLORA: full list of Supabase changes (proposal)

**Status:** nothing here has been applied. Every item needs the owner's approval. Run them as new migrations in `supabase/migrations/` and redeploy the named Edge Function.

Everything already shipped in the frontend works without these changes. Each item only unlocks something extra.

| # | Change | Where | Unlocks | Size |
|---|---|---|---|---|
| 1 | Author status lookup | `book_submissions` + RPC + `vellora-admin` | Authors see *pending / approved / rejected* and editor feedback | Medium |
| 2 | Book series | new `series` table + 2 columns on `books` + `vellora-admin` | "Book 2 of 3", next-in-series | Medium |
| 3 | More cover designs | check constraint + `vellora-admin` allowlist | New cover themes selectable in Admin and Submit | Small |
| 4 | Push turn-off on the server | `vellora-push` function | "Turn off" also removes the device from the send list | Small |
| 5 | Clean up dead push devices | `vellora-push` function | No failed sends to uninstalled browsers | Small |
| 6 | Synced reading lists | needs reader accounts (auth) | Lists on every device, public lists | Large, auth change |

---

## 1. Author submission status (recommended first)

**Already exists:** `book_submissions.status` (`pending | approved | rejected`), `reviewed_at` and `review_note`.

Keep `review_note` **private** to editors. Today it holds text like "Approved and published by VELLORA admin.", so it is never shown to authors.

**Database:**
```sql
alter table public.book_submissions
  add column if not exists author_feedback text check (char_length(author_feedback) <= 1500),
  add column if not exists tracking_hash text unique;   -- sha256 of a random code; the code itself is never stored

-- Authors look up ONE submission by its code. No listing, no private notes.
create or replace function public.submission_status(code text)
returns table (title text, status text, author_feedback text, reviewed_at timestamptz, submitted_at timestamptz)
language sql security definer set search_path = public stable as $$
  select s.title, s.status, s.author_feedback, s.reviewed_at, s.submitted_at
  from public.book_submissions s
  where length(code) >= 16
    and s.tracking_hash = encode(extensions.digest(code, 'sha256'), 'hex')
  limit 1;
$$;
revoke all on function public.submission_status(text) from public;
grant execute on function public.submission_status(text) to anon, authenticated;

-- let the anonymous insert also write the hash (column-level grant, like the existing ones)
grant insert (tracking_hash) on public.book_submissions to anon;
```
`pgcrypto` must be enabled. It usually lives in the `extensions` schema.

**`vellora-admin` Edge Function:**
- Accept `author_feedback` in the approve and reject actions, and save it.
- Add an action to update the feedback on its own.

**Frontend, after approval (I build this):**
- submit.html creates a random code, sends only its hash, and shows the code once.
- A "Check status" box on submit.html.
- A status pill in "Your submissions".
- A feedback field in the Admin Hub.

## 2. Book series

```sql
create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  description text,
  created_at timestamptz not null default now()
);
alter table public.series enable row level security;
create policy "Public can read series" on public.series for select to anon, authenticated using (true);

alter table public.books
  add column if not exists series_id uuid references public.series(id) on delete set null,
  add column if not exists series_position int check (series_position > 0);
create index if not exists books_series_idx on public.books(series_id, series_position);
```

**`vellora-admin`:**
- Actions to create and edit a series.
- Accept `series_id` and `series_position` when saving a book.

**Frontend (I build this):**
- A series picker in the Admin Hub.
- "Book 2 of 3" in book details.
- A "Next in series" button on the keepsake page.
- Replaces the hard-coded *Black Envelopes / Backwards Clock* ordering.

## 3. More cover designs

Today both the `book_submissions.cover_style` check and `allowedCovers` in `supabase/functions/vellora-admin/index.ts` allow only:
- `nocturne`, `botanical`, `gilded`, `midnight`, `terracotta`
- plus `manuscript` where the reader-submission migration allows it

To add new designs (example keys):
```sql
alter table public.book_submissions drop constraint if exists book_submissions_cover_style_check;
alter table public.book_submissions add constraint book_submissions_cover_style_check
  check (cover_style in ('nocturne','botanical','gilded','midnight','terracotta','manuscript','<new-key-1>','<new-key-2>'));
```
Then add the same keys to `allowedCovers` in `vellora-admin` and redeploy. I design the covers in `vellora-covers.css` first, so the keys match.

## 4 & 5. Push notifications (function `vellora-push`, not in this repo)

- **Unsubscribe action:**
  - Accept `{action: "unsubscribe", endpoint}` and delete that row.
  - The frontend "Turn off" then calls it after unsubscribing the browser.
  - Today, "Turn off" only stops this browser receiving pushes. The server row remains until a send fails.
- **Cleanup:**
  - When the push service answers 404 or 410 for an endpoint, delete that subscription.
  - This keeps the sent-count the Admin Hub shows accurate.
- **Optional:** include `bookId` and `url` in every payload (`/vellora/?book=<id>`), so the notification opens the book and the in-app inbox can link and de-duplicate it.

## 6. Synced reading lists / public lists

These need reader sign-in, which VELLORA does not have, so this is an auth architecture change. It needs:
- Tables `reading_lists` and `reading_list_items`, owned by `auth.uid()`, with RLS so each owner sees only their own.
- An `is_public` flag and a share slug.

Not recommended until reader accounts are planned.

---

## Not needed

These already work without any server change:
- Reading lists, quote cards and the Today card
- The keepsake letter
- The notification bell and inbox
- Device-local "Your submissions"

## Deployment of the frontend work

The site is static, with no build step.
1. Merge `v2.1/finishing` into `main`. GitHub Pages redeploys.
2. The service worker cache is `vellora-app-shell-v55`. Returning visitors get the update on their next visit.
