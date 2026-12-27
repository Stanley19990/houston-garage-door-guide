-- Houston Garage Door Guide — lead capture schema
-- Run against the linked project: supabase db query --remote -f supabase/schema.sql

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (char_length(phone) between 7 and 30),
  email text,
  zip text not null check (zip ~ '^[0-9]{5}$'),
  job_type text not null check (char_length(job_type) between 1 and 120),
  urgency text not null check (urgency in ('Emergency', 'This week', 'Next month', 'Just researching')),
  message text,
  source_path text,
  user_agent text,
  status text not null default 'new' check (status in ('new', 'contacted', 'quoted', 'sold', 'spam')),
  notes text
);

-- Lock the table down: only the server-side service_role key may touch it.
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant all on public.leads to service_role;

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_status_idx on public.leads (status);
