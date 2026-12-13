-- 0018_submission_documents.sql
-- Add LinkedIn URL and confidential submission document columns to public.startups
-- and create the private startup-documents storage bucket.
-- Self-contained and idempotent / re-runnable.

alter table public.startups
  add column if not exists linkedin_url text not null default '',
  add column if not exists pitch_deck_path text not null default '',
  add column if not exists financial_projection_path text not null default '',
  add column if not exists supporting_docs_json jsonb not null default '[]'::jsonb;

-- Create private storage bucket for confidential submission documents (max 5 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'startup-documents',
  'startup-documents',
  false,
  5242880,
  array[
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

-- Intentionally NO storage.objects RLS policies for anon or authenticated on 'startup-documents'.
-- All uploads, existence checks, deletions, and signed download URLs run server-side via service_role.
