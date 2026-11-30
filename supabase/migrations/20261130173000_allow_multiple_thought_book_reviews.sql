-- Thought collections allow multiple reviews from the same device.
-- Normal Story books retain the one-review-per-device rule.
alter table public.book_reviews
  drop constraint if exists book_reviews_book_id_reviewer_key_key;

create index if not exists book_reviews_book_reviewer_idx
  on public.book_reviews (book_id, reviewer_key);

create or replace function public.enforce_book_review_frequency()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  manuscript text;
begin
  select manuscript_content
    into manuscript
    from public.books
   where id = new.book_id;

  if not found then
    raise exception using errcode = '23503', message = 'The reviewed book does not exist.';
  end if;

  -- Thought Studio stores every thought collection with this marker.
  if position('[[VELLORA_THOUGHT_PAGE_BREAK]]' in coalesce(manuscript, '')) = 0 then
    perform pg_advisory_xact_lock(
      hashtextextended(new.book_id::text || ':' || new.reviewer_key::text, 0)
    );

    if exists (
      select 1
        from public.book_reviews existing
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

drop trigger if exists book_reviews_frequency_guard on public.book_reviews;
create trigger book_reviews_frequency_guard
before insert on public.book_reviews
for each row execute function public.enforce_book_review_frequency();
