-- Story title suggestions: readers send a title idea, the VELLORA team reads
-- them in the Admin Hub. Nothing here is ever public: readers may only insert.
create table if not exists public.story_suggestions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  genre text check (genre is null or genre in ('Fantasy','Romance','Mystery','Thriller','Horror','Science Fiction','Adventure','Drama','Historical Fiction','Poetry','Children’s Fiction','Young Adult','Non-fiction')),
  idea text not null default '' check (char_length(idea) <= 600),
  suggested_by text not null default '' check (char_length(suggested_by) <= 60),
  suggester_key uuid not null,
  status text not null default 'new' check (status in ('new','planned','written','declined')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists story_suggestions_submitted_at_idx
  on public.story_suggestions (submitted_at desc);
create index if not exists story_suggestions_key_submitted_at_idx
  on public.story_suggestions (suggester_key, submitted_at desc);

alter table public.story_suggestions enable row level security;
revoke all on table public.story_suggestions from anon, authenticated;
grant insert (title, genre, idea, suggested_by, suggester_key)
  on table public.story_suggestions to anon;
grant all on table public.story_suggestions to service_role;
drop policy if exists "Readers can suggest a story title" on public.story_suggestions;
create policy "Readers can suggest a story title"
  on public.story_suggestions for insert to anon
  with check (status = 'new' and admin_note is null);

-- Flood guard: five a day from one browser, 500 a day in total, no repeats.
-- Definer rights are needed only to count rows the reader cannot read.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.guard_story_suggestion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('vellora_story_suggestions', 0));
  if exists (
    select 1 from public.story_suggestions s
     where s.suggester_key = new.suggester_key
       and pg_catalog.lower(pg_catalog.btrim(s.title)) = pg_catalog.lower(pg_catalog.btrim(new.title))
  ) then
    raise exception using errcode = 'P0001', message = 'suggestion_repeat';
  end if;
  if (select pg_catalog.count(*) from public.story_suggestions s
       where s.suggester_key = new.suggester_key
         and s.submitted_at > pg_catalog.now() - interval '1 day') >= 5
     or (select pg_catalog.count(*) from public.story_suggestions s
       where s.submitted_at > pg_catalog.now() - interval '1 day') >= 500 then
    raise exception using errcode = 'P0001', message = 'suggestion_limit';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_story_suggestion() from public, anon, authenticated;

drop trigger if exists story_suggestion_guard on public.story_suggestions;
create trigger story_suggestion_guard
before insert on public.story_suggestions
for each row execute function private.guard_story_suggestion();
