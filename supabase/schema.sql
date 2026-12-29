-- Houston Garage Door Guide — lead capture schema
-- Run against the linked project: supabase db query --remote -f supabase/schema.sql

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (char_length(phone) between 7 and 30),
  email text,
  zip text not null check (zip ~ '^[0-9]{5}$'),
  city text,
  service_address text,
  job_type text not null check (char_length(job_type) between 1 and 120),
  urgency text not null,
  message text,
  issue_answers jsonb not null default '{}'::jsonb,
  additional_instructions text,
  preferred_date date,
  preferred_window text,
  appointment_status text not null default 'pending',
  submission_key uuid,
  image_paths jsonb not null default '[]'::jsonb,
  source_path text,
  user_agent text,
  status text not null default 'new' check (status in ('new', 'contacted', 'quoted', 'sold', 'spam')),
  notes text
);

-- Safe additions for an existing leads table. Existing lead records and columns remain intact.
alter table public.leads add column if not exists city text;
alter table public.leads add column if not exists service_address text;
alter table public.leads add column if not exists issue_answers jsonb not null default '{}'::jsonb;
alter table public.leads add column if not exists additional_instructions text;
alter table public.leads add column if not exists preferred_date date;
alter table public.leads add column if not exists preferred_window text;
alter table public.leads add column if not exists appointment_status text not null default 'pending';
alter table public.leads add column if not exists submission_key uuid;
alter table public.leads add column if not exists image_paths jsonb not null default '[]'::jsonb;

-- Preserve older urgency values for compatibility with existing rows and callers.
alter table public.leads drop constraint if exists leads_urgency_check;
alter table public.leads add constraint leads_urgency_check check (
  urgency in (
    'Emergency', 'As soon as possible', 'Within this week', 'Flexible scheduling',
    'This week', 'Next month', 'Just researching'
  )
);

alter table public.leads drop constraint if exists leads_appointment_status_check;
alter table public.leads add constraint leads_appointment_status_check
  check (appointment_status in ('pending', 'confirmed', 'declined'));

create unique index if not exists leads_submission_key_idx
  on public.leads (submission_key) where submission_key is not null;

-- Lock the table down: only the server-side service_role key may touch it.
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant all on public.leads to service_role;

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_status_idx on public.leads (status);

-- Uploaded photos are private. The application uses the server-only service_role key
-- to upload and issue short-lived signed URLs; no public storage policy is created.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lead-photos', 'lead-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
