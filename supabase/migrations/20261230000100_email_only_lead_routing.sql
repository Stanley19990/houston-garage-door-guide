-- Email-only lead handoff foundation. Contractor assignment and billing remain
-- available in the earlier migration but are not required by this workflow.

create table if not exists public.lead_email_recipients (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(trim(label)) between 2 and 120),
  email text not null check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  recipient_type text not null check (recipient_type in ('team', 'contractor')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipient_type, email)
);

create table if not exists public.lead_email_jobs (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  recipient_id uuid references public.lead_email_recipients(id) on delete set null,
  recipient_label text not null,
  recipient_email text not null,
  recipient_type text not null check (recipient_type in ('team', 'contractor')),
  email_type text not null check (email_type in ('new_lead', 'manual_forward')),
  status text not null default 'queued' check (status in ('queued', 'processing', 'sent', 'failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 4 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  provider_message_id text,
  last_error text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lead_email_jobs_due_idx on public.lead_email_jobs (next_attempt_at, created_at) where status = 'queued';
create index if not exists lead_email_jobs_lead_created_idx on public.lead_email_jobs (lead_id, created_at desc);
create index if not exists lead_email_recipients_active_idx on public.lead_email_recipients (recipient_type, is_active);

create or replace function public.touch_lead_email_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger lead_email_recipients_touch_updated_at before update on public.lead_email_recipients
for each row execute function public.touch_lead_email_updated_at();
create trigger lead_email_jobs_touch_updated_at before update on public.lead_email_jobs
for each row execute function public.touch_lead_email_updated_at();

create or replace function public.queue_new_lead_emails(p_lead_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not exists (select 1 from public.leads where id = p_lead_id) then raise exception 'lead_not_found'; end if;
  insert into public.lead_email_jobs (lead_id, recipient_id, recipient_label, recipient_email, recipient_type, email_type, idempotency_key)
  select p_lead_id, r.id, r.label, r.email, 'team', 'new_lead', p_lead_id::text || ':team:' || r.id::text
  from public.lead_email_recipients r where r.recipient_type = 'team' and r.is_active
  on conflict (idempotency_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.queue_new_lead_emails(uuid) from public, anon, authenticated;
grant execute on function public.queue_new_lead_emails(uuid) to service_role;

create or replace function public.queue_manual_lead_forward(p_lead_id uuid, p_recipient_id uuid, p_idempotency_key text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads%rowtype;
  v_recipient public.lead_email_recipients%rowtype;
  v_job_id uuid;
begin
  if char_length(trim(coalesce(p_idempotency_key, ''))) < 12 then raise exception 'invalid_idempotency_key'; end if;
  select * into v_lead from public.leads where id = p_lead_id;
  if not found then raise exception 'lead_not_found'; end if;
  if v_lead.sharing_consent_at is null then raise exception 'lead_sharing_consent_required'; end if;
  select * into v_recipient from public.lead_email_recipients where id = p_recipient_id and is_active and recipient_type = 'contractor';
  if not found then raise exception 'forward_recipient_unavailable'; end if;
  insert into public.lead_email_jobs (lead_id, recipient_id, recipient_label, recipient_email, recipient_type, email_type, idempotency_key)
  values (p_lead_id, v_recipient.id, v_recipient.label, v_recipient.email, 'contractor', 'manual_forward', trim(p_idempotency_key))
  on conflict (idempotency_key) do nothing returning id into v_job_id;
  if v_job_id is null then select id into v_job_id from public.lead_email_jobs where idempotency_key = trim(p_idempotency_key); end if;
  return v_job_id;
end;
$$;
revoke all on function public.queue_manual_lead_forward(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.queue_manual_lead_forward(uuid, uuid, text) to service_role;

create or replace function public.claim_lead_email_jobs(p_worker text, p_limit integer default 20)
returns setof public.lead_email_jobs language plpgsql security definer set search_path = '' as $$
begin
  if char_length(trim(coalesce(p_worker, ''))) < 2 or p_limit < 1 or p_limit > 100 then raise exception 'invalid_worker_claim'; end if;
  return query
  with due as (
    select j.id from public.lead_email_jobs j
    where (j.status = 'queued' and j.next_attempt_at <= now())
       or (j.status = 'processing' and j.locked_at < now() - interval '10 minutes')
    order by j.next_attempt_at, j.created_at
    limit p_limit
    for update skip locked
  )
  update public.lead_email_jobs j set status = 'processing', attempt_count = j.attempt_count + 1,
    locked_at = now(), locked_by = left(trim(p_worker), 120)
  from due where j.id = due.id returning j.*;
end;
$$;
revoke all on function public.claim_lead_email_jobs(text, integer) from public, anon, authenticated;
grant execute on function public.claim_lead_email_jobs(text, integer) to service_role;

create or replace function public.complete_lead_email_job(p_job_id uuid, p_provider_message_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.lead_email_jobs set status = 'sent', provider_message_id = left(coalesce(p_provider_message_id, ''), 300),
    last_error = null, locked_at = null, locked_by = null
  where id = p_job_id and status = 'processing';
  if not found and not exists (select 1 from public.lead_email_jobs where id = p_job_id and status = 'sent') then raise exception 'email_job_not_processing'; end if;
end;
$$;
revoke all on function public.complete_lead_email_job(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_lead_email_job(uuid, text) to service_role;

create or replace function public.fail_lead_email_job(p_job_id uuid, p_error text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  update public.lead_email_jobs set
    status = case when attempt_count >= max_attempts then 'failed' else 'queued' end,
    next_attempt_at = now() + make_interval(mins => case attempt_count when 1 then 1 when 2 then 5 when 3 then 15 else 60 end),
    last_error = left(trim(coalesce(p_error, 'Email delivery failed.')), 1000), locked_at = null, locked_by = null
  where id = p_job_id and status = 'processing' returning status into v_status;
  if not found then raise exception 'email_job_not_processing'; end if;
  return v_status;
end;
$$;
revoke all on function public.fail_lead_email_job(uuid, text) from public, anon, authenticated;
grant execute on function public.fail_lead_email_job(uuid, text) to service_role;

alter table public.lead_email_recipients enable row level security;
alter table public.lead_email_jobs enable row level security;
revoke all on public.lead_email_recipients from anon, authenticated;
revoke all on public.lead_email_jobs from anon, authenticated;
grant all on public.lead_email_recipients to service_role;
grant all on public.lead_email_jobs to service_role;
