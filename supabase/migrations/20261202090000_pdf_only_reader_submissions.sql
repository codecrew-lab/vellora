-- VELLORA PDF-only reader submissions.
-- Keep existing rows intact; legacy text submissions remain visible but are not treated as PDF submissions.
alter table public.book_submissions alter column manuscript_content drop not null;
alter table public.book_submissions drop constraint if exists book_submissions_manuscript_content_check;
alter table public.book_submissions drop constraint if exists book_submissions_cover_style_check;
alter table public.book_submissions add column if not exists pdf_path text;
alter table public.book_submissions add constraint book_submissions_cover_style_check
  check (cover_style = any (array['manuscript','nocturne','botanical','gilded','midnight','terracotta']::text[]));
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('submission-files','submission-files',false,52428800,array['application/pdf'])
on conflict (id) do update set public=false,file_size_limit=52428800,allowed_mime_types=array['application/pdf'];
drop policy if exists "VELLORA readers upload private submission PDFs" on storage.objects;
create policy "VELLORA readers upload private submission PDFs"
on storage.objects for insert to anon
with check (bucket_id='submission-files' and name ~ '^incoming/[0-9a-fA-F-]{36}\.pdf$');
