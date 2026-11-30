-- Thought collections allow multiple reviews from the same device.
-- Normal Story books retain the one-review-per-device rule.
alter table public.book_reviews
  drop constraint if exists book_reviews_book_id_reviewer_key_key;

alter table public.book_reviews add column if not exists reflection text not null default '';
alter table public.book_reviews add column if not exists favourite_character text not null default '';
alter table public.book_reviews add column if not exists memorable_moment text not null default '';

create index if not exists book_reviews_book_reviewer_idx
  on public.book_reviews (book_id, reviewer_key);

-- Keep the trigger helper in a non-exposed schema. It needs definer rights
-- only to read the book's manuscript safely while an anonymous reader submits.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.enforce_book_review_frequency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_manuscript text;
begin
  select b.manuscript_content
    into v_manuscript
    from public.books as b
   where b.id = new.book_id;

  if not found then
    raise exception using errcode = '23503', message = 'The reviewed book does not exist.';
  end if;

  -- Thought Studio serializes every Thought collection with this marker.
  if position('[[VELLORA_THOUGHT_PAGE_BREAK]]' in coalesce(v_manuscript, '')) = 0 then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(new.book_id::text || ':' || new.reviewer_key::text, 0)
    );

    if exists (
      select 1
        from public.book_reviews as existing
       where existing.book_id = new.book_id
         and existing.reviewer_key = new.reviewer_key
    ) then
      raise exception using
        errcode = '23505',
        message = 'A review has already been submitted from this device for this Story book.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_book_review_frequency() from public, anon, authenticated;

drop trigger if exists book_reviews_frequency_guard on public.book_reviews;
create trigger book_reviews_frequency_guard
before insert on public.book_reviews
for each row execute function private.enforce_book_review_frequency();
