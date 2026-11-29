-- Readers may only submit reports for currently published books.
drop policy if exists "Readers can submit book quality reports" on public.book_quality_reports;
create policy "Readers can submit book quality reports"
  on public.book_quality_reports
  for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and book_id is not null
    and exists (
      select 1 from public.books b
      where b.id = book_quality_reports.book_id and b.is_published = true
    )
    and char_length(btrim(book_title)) between 1 and 180
    and category in ('typo','missing_chapter','formatting','broken_download','incorrect_metadata','other')
    and char_length(btrim(details)) between 10 and 2000
    and (chapter_label is null or char_length(chapter_label) <= 160)
    and (page_number is null or page_number between 1 and 1000000)
  );
