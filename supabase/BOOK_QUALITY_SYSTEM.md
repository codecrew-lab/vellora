# VELLORA Book Quality System

Readers can privately report typos, missing chapters, formatting issues, broken PDF/downloads, incorrect book details, or other problems. Reports capture the book ID/title and current PDF page when available; chapter/section is optional.

Reports are not public and are separate from book reviews. Admins can mark reports Pending, In review, Fixed, or Rejected and add a private admin note.

## Deployment
1. Apply `supabase/migrations/20261129170000_create_book_quality_reports.sql` to the existing VELLORA Supabase project.
2. Deploy the updated `supabase/functions/vellora-admin/index.ts` as the existing VELLORA admin Edge Function, retaining its current secrets.
3. Publish the updated static site after merging.

The browser can only INSERT pending reports. It cannot read reports or change report status. The Admin Edge Function uses the existing signed admin session and service-role key. No secret is added to browser code.
