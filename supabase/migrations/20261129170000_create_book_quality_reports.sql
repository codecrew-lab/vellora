-- VELLORA Book Quality System. Reader submissions are private; only the Admin Edge Function can read/moderate.
create table if not exists public.book_quality_reports (
 id uuid primary key default gen_random_uuid(),
 book_id uuid references public.books(id) on delete set null,
 book_title text not null check (char_length(btrim(book_title)) between 1 and 180),
 category text not null check (category in ('typo','missing_chapter','formatting','broken_download','incorrect_metadata','other')),
 details text not null check (char_length(btrim(details)) between 10 and 2000),
 chapter_label text check (chapter_label is null or char_length(chapter_label)<=160),
 page_number integer check (page_number is null or page_number between 1 and 1000000),
 reporter_key uuid not null,
 status text not null default 'pending' check (status in ('pending','in_review','fixed','rejected')),
 admin_note text check (admin_note is null or char_length(admin_note)<=1000),
 submitted_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 resolved_at timestamptz
);
create index if not exists book_quality_reports_status_submitted_idx on public.book_quality_reports(status,submitted_at desc);
create index if not exists book_quality_reports_book_submitted_idx on public.book_quality_reports(book_id,submitted_at desc);
alter table public.book_quality_reports enable row level security;
revoke all on table public.book_quality_reports from anon,authenticated;
grant insert (book_id,book_title,category,details,chapter_label,page_number,reporter_key) on public.book_quality_reports to anon,authenticated;
grant select,update on public.book_quality_reports to service_role;
drop policy if exists "Readers can submit book quality reports" on public.book_quality_reports;
create policy "Readers can submit book quality reports" on public.book_quality_reports for insert to anon,authenticated
with check (status='pending' and book_id is not null
 and category in ('typo','missing_chapter','formatting','broken_download','incorrect_metadata','other')
 and char_length(btrim(book_title)) between 1 and 180
 and char_length(btrim(details)) between 10 and 2000
 and (chapter_label is null or char_length(chapter_label)<=160)
 and (page_number is null or page_number between 1 and 1000000));
comment on table public.book_quality_reports is 'Private reader-reported book quality issues; managed only through the VELLORA Admin Edge Function.';
