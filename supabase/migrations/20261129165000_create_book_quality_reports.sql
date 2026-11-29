create table if not exists public.book_quality_reports (
  id uuid primary key default gen_random_uuid(),
  client_report_id uuid not null unique,
  book_id uuid not null references public.books(id) on delete cascade,
  book_title text not null check (char_length(btrim(book_title)) between 1 and 180),
  issue_type text not null check (issue_type in ('missing_chapter','text_error','formatting','pdf_download','incorrect_details','other')),
  chapter text not null default '' check (char_length(chapter) <= 120),
  page_number integer check (page_number is null or page_number between 1 and 1000000),
  description text not null check (char_length(btrim(description)) between 15 and 1200),
  status text not null default 'pending' check (status in ('pending','fixed','rejected')),
  admin_note text not null default '' check (char_length(admin_note) <= 1000),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists book_quality_reports_status_submitted_idx on public.book_quality_reports (status, submitted_at desc);
create index if not exists book_quality_reports_book_submitted_idx on public.book_quality_reports (book_id, submitted_at desc);
alter table public.book_quality_reports enable row level security;
revoke all on table public.book_quality_reports from anon, authenticated;
grant all on table public.book_quality_reports to service_role;
create table if not exists public.vellora_quality_report_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  report_count integer not null default 0 check (report_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.vellora_quality_report_limits enable row level security;
revoke all on table public.vellora_quality_report_limits from anon, authenticated;
grant all on table public.vellora_quality_report_limits to service_role;
create or replace function public.vellora_allow_quality_report(p_ip_hash text)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_count integer;
begin
  if p_ip_hash is null or char_length(p_ip_hash) < 20 or char_length(p_ip_hash) > 128 then return false; end if;
  insert into public.vellora_quality_report_limits as current_limit (ip_hash, window_started_at, report_count, updated_at)
  values (p_ip_hash, now(), 1, now())
  on conflict (ip_hash) do update
    set window_started_at = case when current_limit.window_started_at <= now() - interval '1 hour' then now() else current_limit.window_started_at end,
        report_count = case when current_limit.window_started_at <= now() - interval '1 hour' then 1 else current_limit.report_count + 1 end,
        updated_at = now()
  returning report_count into v_count;
  return v_count <= 5;
end;
$$;
revoke all on function public.vellora_allow_quality_report(text) from public, anon, authenticated;
grant execute on function public.vellora_allow_quality_report(text) to service_role;