-- Align the original VELLORA quality-report table with the reader/Admin Hub contract.
-- Existing legacy columns are retained where possible; no report rows were present at deployment.

begin;

alter table public.book_quality_reports
  drop constraint if exists book_quality_reports_issue_type_check,
  drop constraint if exists book_quality_reports_chapter_check,
  drop constraint if exists book_quality_reports_description_check,
  drop constraint if exists book_quality_reports_status_check,
  drop constraint if exists book_quality_reports_book_id_fkey;

alter table public.book_quality_reports rename column issue_type to category;
alter table public.book_quality_reports rename column chapter to chapter_label;
alter table public.book_quality_reports rename column description to details;

alter table public.book_quality_reports
  alter column client_report_id drop not null,
  alter column book_id drop not null,
  alter column chapter_label drop not null,
  alter column chapter_label drop default,
  alter column admin_note drop not null,
  alter column admin_note drop default;

alter table public.book_quality_reports
  add column reporter_key uuid,
  add column updated_at timestamptz not null default now(),
  add column resolved_at timestamptz;

alter table public.book_quality_reports
  alter column reporter_key set not null;

alter table public.book_quality_reports
  add constraint book_quality_reports_category_check
    check (category in ('typo','missing_chapter','formatting','broken_download','incorrect_metadata','other')),
  add constraint book_quality_reports_details_check
    check (char_length(btrim(details)) between 10 and 2000),
  add constraint book_quality_reports_chapter_label_check
    check (chapter_label is null or char_length(chapter_label) <= 160),
  add constraint book_quality_reports_status_check
    check (status in ('pending','in_review','fixed','rejected')),
  add constraint book_quality_reports_book_id_fkey
    foreign key (book_id) references public.books(id) on delete set null;

create index if not exists book_quality_reports_status_submitted_idx
  on public.book_quality_reports(status, submitted_at desc);
create index if not exists book_quality_reports_book_submitted_idx
  on public.book_quality_reports(book_id, submitted_at desc);

alter table public.book_quality_reports enable row level security;
revoke all on table public.book_quality_reports from anon, authenticated;
grant insert (book_id,book_title,category,details,chapter_label,page_number,reporter_key)
  on public.book_quality_reports to anon, authenticated;
grant select, update on public.book_quality_reports to service_role;

drop policy if exists "Readers can submit book quality reports" on public.book_quality_reports;
create policy "Readers can submit book quality reports"
  on public.book_quality_reports
  for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and (book_id is null or exists (
      select 1 from public.books b
      where b.id = book_quality_reports.book_id and b.is_published = true
    ))
    and char_length(btrim(book_title)) between 1 and 180
    and category in ('typo','missing_chapter','formatting','broken_download','incorrect_metadata','other')
    and char_length(btrim(details)) between 10 and 2000
    and (chapter_label is null or char_length(chapter_label) <= 160)
    and (page_number is null or page_number between 1 and 1000000)
  );

comment on table public.book_quality_reports is
  'Private reader-reported book quality issues; readers may submit, and only the VELLORA Admin Edge Function may read or moderate.';

commit;
