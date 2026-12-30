-- Additive foundation for multi-contractor lead operations.
-- Existing leads remain the source of homeowner submissions. All new tables are
-- server-only until authenticated admin and contractor policies are introduced.

create extension if not exists pgcrypto;

create table if not exists public.contractors (
  id uuid primary key default gen_random_uuid(),
  company_name text not null check (char_length(trim(company_name)) between 2 and 180),
  legal_business_name text,
  contact_person text not null check (char_length(trim(contact_person)) between 2 and 160),
  email text not null,
  phone text not null,
  alternate_phone text,
  website text,
  business_address text,
  city text not null,
  state char(2) not null default 'TX',
  postal_code char(5),
  status text not null default 'inactive' check (status in ('active', 'inactive', 'suspended')),
  assignment_status text not null default 'paused' check (assignment_status in ('enabled', 'paused')),
  assignment_priority integer not null default 100 check (assignment_priority >= 0),
  lead_capacity integer not null default 10 check (lead_capacity > 0),
  billing_period text not null default 'weekly' check (billing_period in ('weekly', 'monthly')),
  payment_terms_days integer not null default 7 check (payment_terms_days between 1 and 90),
  internal_notes text,
  notify_email boolean not null default true,
  notify_sms boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.contractor_users (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  auth_user_id uuid not null references auth.users(id) on delete restrict,
  role text not null default 'staff' check (role in ('owner', 'manager', 'staff')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contractor_id, auth_user_id),
  unique (auth_user_id)
);

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete restrict unique,
  email text not null,
  role text not null default 'operations' check (role in ('owner', 'admin', 'operations')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.contractor_activity (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  activity_type text not null,
  description text not null,
  old_value jsonb,
  new_value jsonb,
  performed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists contractor_activity_created_idx on public.contractor_activity (contractor_id, created_at desc);

create table if not exists public.contractor_services (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  service_code text not null check (service_code in (
    'garage_door_repair', 'garage_door_installation', 'garage_door_replacement',
    'opener_repair', 'opener_installation', 'opener_motor_replacement',
    'spring_repair', 'cable_repair', 'track_roller_repair', 'maintenance',
    'commercial_service', 'other'
  )),
  service_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (contractor_id, service_code)
);

create table if not exists public.contractor_service_areas (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  zip_code char(5) not null check (zip_code ~ '^[0-9]{5}$'),
  is_active boolean not null default true,
  priority integer not null default 100 check (priority >= 0),
  created_at timestamptz not null default now(),
  unique (contractor_id, zip_code)
);

alter table public.leads
  add column if not exists qualification_status text not null default 'pending'
    check (qualification_status in ('pending', 'qualified', 'unqualified', 'duplicate', 'spam')),
  add column if not exists qualification_reason text,
  add column if not exists qualified_at timestamptz,
  add column if not exists duplicate_of uuid references public.leads(id) on delete set null,
  add column if not exists sharing_consent_at timestamptz,
  add column if not exists sharing_consent_version text,
  add column if not exists homeowner_confirmation_token_hash text,
  add column if not exists homeowner_confirmation_expires_at timestamptz,
  add column if not exists homeowner_completion_status text check (homeowner_completion_status in ('pending', 'confirmed', 'disputed')),
  add column if not exists homeowner_completion_confirmed_at timestamptz;
alter table public.leads drop constraint if exists leads_status_check;
alter table public.leads add constraint leads_status_check check (status in (
  'new', 'contacted', 'quoted', 'sold', 'spam', 'qualifying', 'qualified', 'unassigned',
  'assigned', 'in_progress', 'scheduled', 'serviced', 'completed', 'lost', 'cancelled', 'unqualified'
));
create index if not exists leads_qualification_status_created_idx on public.leads (qualification_status, created_at desc);
create index if not exists leads_zip_service_idx on public.leads (zip, job_type);
create index if not exists leads_duplicate_lookup_idx on public.leads (zip, phone, job_type, created_at desc);

create table if not exists public.lead_assignments (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  assignment_sequence integer not null check (assignment_sequence > 0),
  assignment_type text not null check (assignment_type in ('automatic', 'manual')),
  status text not null default 'pending_notification' check (status in (
    'pending_notification', 'notified', 'acknowledged', 'accepted', 'rejected',
    'expired', 'cancelled', 'reassigned'
  )),
  agreed_price_cents integer not null check (agreed_price_cents >= 0),
  agreed_currency char(3) not null default 'USD',
  billing_trigger text not null check (billing_trigger in ('accepted_qualified_lead', 'qualified_lead_delivered')),
  assigned_at timestamptz not null default now(),
  notified_at timestamptz,
  acknowledged_at timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  expires_at timestamptz,
  rejection_reason text,
  contractor_notes text,
  fallback_processed_at timestamptz,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, assignment_sequence),
  check (status <> 'rejected' or rejection_reason is not null)
);
create unique index if not exists lead_assignments_one_active_per_lead_idx
  on public.lead_assignments (lead_id)
  where status in ('pending_notification', 'notified', 'acknowledged', 'accepted');
create index if not exists lead_assignments_contractor_status_idx on public.lead_assignments (contractor_id, status, assigned_at desc);
create index if not exists lead_assignments_expiration_idx on public.lead_assignments (expires_at)
  where status in ('pending_notification', 'notified', 'acknowledged');

create table if not exists public.lead_activity (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  assignment_id uuid references public.lead_assignments(id) on delete set null,
  contractor_id uuid references public.contractors(id) on delete set null,
  activity_type text not null,
  description text not null,
  old_value jsonb,
  new_value jsonb,
  performed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists lead_activity_lead_created_idx on public.lead_activity (lead_id, created_at desc);

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  assignment_id uuid references public.lead_assignments(id) on delete set null,
  contractor_id uuid references public.contractors(id) on delete set null,
  recipient text not null,
  channel text not null check (channel in ('email', 'sms')),
  notification_type text not null,
  provider text not null default 'unconfigured',
  provider_message_id text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'failed', 'unknown')),
  error_message text,
  attempt_number integer not null default 0 check (attempt_number >= 0),
  sent_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notification_logs_retry_idx on public.notification_logs (status, created_at) where status in ('queued', 'failed');

create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  lead_id uuid not null references public.leads(id) on delete restrict,
  assignment_id uuid not null references public.lead_assignments(id) on delete restrict,
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  recipient text not null,
  channel text not null check (channel in ('email', 'sms')),
  notification_type text not null,
  provider text not null default 'unconfigured',
  status text not null default 'queued' check (status in ('queued', 'processing', 'sent', 'failed', 'unavailable')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notification_jobs_due_idx on public.notification_jobs (next_attempt_at, created_at)
  where status = 'queued';
create index if not exists notification_jobs_assignment_idx on public.notification_jobs (assignment_id, created_at);

create table if not exists public.contractor_pricing (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  service_code text not null,
  price_cents integer not null check (price_cents >= 0),
  currency char(3) not null default 'USD',
  billing_trigger text not null default 'accepted_qualified_lead'
    check (billing_trigger in ('accepted_qualified_lead', 'qualified_lead_delivered')),
  is_active boolean not null default true,
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (effective_until is null or effective_until > effective_from)
);
create unique index if not exists contractor_pricing_one_active_rate_idx
  on public.contractor_pricing (contractor_id, service_code) where is_active and effective_until is null;

create or replace function public.set_contractor_price(
  p_contractor_id uuid,
  p_service_code text,
  p_price_cents integer,
  p_billing_trigger text default 'accepted_qualified_lead'
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_price_id uuid;
  v_old jsonb;
begin
  if p_price_cents < 0 or p_service_code not in (
    'garage_door_repair', 'garage_door_installation', 'garage_door_replacement', 'opener_repair',
    'opener_installation', 'opener_motor_replacement', 'spring_repair', 'cable_repair',
    'track_roller_repair', 'maintenance', 'commercial_service', 'other'
  ) or p_billing_trigger not in ('accepted_qualified_lead', 'qualified_lead_delivered') then
    raise exception 'invalid_pricing';
  end if;
  perform 1 from public.contractors where id = p_contractor_id for update;
  if not found then raise exception 'contractor_not_found'; end if;
  if not exists (select 1 from public.contractor_services where contractor_id = p_contractor_id and service_code = p_service_code and is_active) then
    raise exception 'service_not_enabled_for_contractor';
  end if;
  select jsonb_build_object('price_cents', price_cents, 'billing_trigger', billing_trigger)
  into v_old from public.contractor_pricing
  where contractor_id = p_contractor_id and service_code = p_service_code and is_active and effective_until is null
  for update;
  update public.contractor_pricing set is_active = false, effective_until = now(), updated_at = now()
  where contractor_id = p_contractor_id and service_code = p_service_code and is_active and effective_until is null;
  insert into public.contractor_pricing (contractor_id, service_code, price_cents, billing_trigger)
  values (p_contractor_id, p_service_code, p_price_cents, p_billing_trigger)
  returning id into v_price_id;
  insert into public.contractor_activity (contractor_id, activity_type, description, old_value, new_value)
  values (p_contractor_id, 'pricing_updated', 'Contractor service pricing changed; previous pricing remains in history.', v_old,
    jsonb_build_object('service_code', p_service_code, 'price_cents', p_price_cents, 'billing_trigger', p_billing_trigger));
  return v_price_id;
end;
$$;
revoke all on function public.set_contractor_price(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.set_contractor_price(uuid, text, integer, text) to service_role;

create or replace function public.update_lead_operations(
  p_lead_id uuid,
  p_status text default null,
  p_appointment_status text default null,
  p_notes text default null,
  p_update_notes boolean default false
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads%rowtype;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then raise exception 'lead_not_found'; end if;
  update public.leads set
    status = coalesce(p_status, status),
    appointment_status = coalesce(p_appointment_status, appointment_status),
    notes = case when p_update_notes then p_notes else notes end
  where id = p_lead_id;
  if p_status is not null and p_status is distinct from v_lead.status then
    insert into public.lead_activity (lead_id, activity_type, description, old_value, new_value)
    values (p_lead_id, 'lead_status_changed', 'Operator updated lead status.', to_jsonb(v_lead.status), to_jsonb(p_status));
  end if;
  if p_appointment_status is not null and p_appointment_status is distinct from v_lead.appointment_status then
    insert into public.lead_activity (lead_id, activity_type, description, old_value, new_value)
    values (p_lead_id, 'appointment_status_changed', 'Operator updated appointment confirmation status.', to_jsonb(v_lead.appointment_status), to_jsonb(p_appointment_status));
  end if;
  if p_update_notes and p_notes is distinct from v_lead.notes then
    insert into public.lead_activity (lead_id, activity_type, description)
    values (p_lead_id, 'internal_note_updated', 'Operator changed internal lead notes.');
  end if;
end;
$$;
revoke all on function public.update_lead_operations(uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.update_lead_operations(uuid, text, text, text, boolean) to service_role;

create table if not exists public.contractor_invoices (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  invoice_number text not null unique,
  period_start date not null,
  period_end date not null,
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  credits_cents integer not null default 0 check (credits_cents >= 0),
  total_cents integer not null default 0 check (total_cents >= 0),
  currency char(3) not null default 'USD',
  status text not null default 'draft' check (status in ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void')),
  issued_at timestamptz,
  due_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (total_cents = greatest(subtotal_cents - credits_cents, 0))
);
create index if not exists contractor_invoices_contractor_period_idx on public.contractor_invoices (contractor_id, period_end desc);

create table if not exists public.contractor_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.contractor_invoices(id) on delete restrict,
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  lead_id uuid references public.leads(id) on delete restrict,
  description text not null,
  quantity integer not null default 1 check (quantity > 0),
  unit_amount_cents integer not null check (unit_amount_cents >= 0),
  total_amount_cents integer not null check (total_amount_cents = quantity * unit_amount_cents),
  created_at timestamptz not null default now()
);

create table if not exists public.contractor_ledger (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  lead_id uuid references public.leads(id) on delete restrict,
  invoice_id uuid references public.contractor_invoices(id) on delete restrict,
  transaction_type text not null check (transaction_type in ('lead_charge', 'credit', 'payment', 'adjustment')),
  amount_cents bigint not null check (amount_cents <> 0),
  currency char(3) not null default 'USD',
  description text not null,
  idempotency_key text not null unique,
  payment_method text,
  payment_reference text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists contractor_ledger_one_lead_charge_idx
  on public.contractor_ledger (contractor_id, lead_id)
  where transaction_type = 'lead_charge' and lead_id is not null;
create index if not exists contractor_ledger_contractor_created_idx on public.contractor_ledger (contractor_id, created_at desc);

create table if not exists public.lead_disputes (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors(id) on delete restrict,
  lead_id uuid not null references public.leads(id) on delete restrict,
  reason text not null,
  description text not null,
  evidence_reference text,
  status text not null default 'open' check (status in ('open', 'under_review', 'approved', 'rejected')),
  resolution_notes text,
  credit_amount_cents integer check (credit_amount_cents is null or credit_amount_cents >= 0),
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists lead_disputes_contractor_status_idx on public.lead_disputes (contractor_id, status, created_at desc);
create unique index if not exists lead_disputes_one_open_per_contractor_lead_idx
  on public.lead_disputes (contractor_id, lead_id) where status in ('open', 'under_review');

create table if not exists public.lead_call_logs (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  assignment_id uuid references public.lead_assignments(id) on delete set null,
  contractor_id uuid references public.contractors(id) on delete set null,
  called_at timestamptz not null default now(),
  person_contacted text,
  call_result text not null,
  lead_received boolean,
  contractor_accepts boolean,
  will_contact_homeowner boolean,
  follow_up_at timestamptz,
  notes text,
  performed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists lead_call_logs_follow_up_idx on public.lead_call_logs (follow_up_at) where follow_up_at is not null;

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (key, value)
values ('lead_duplicate_window_days', '30'::jsonb),
       ('lead_response_targets_minutes', '{"Emergency":5,"As soon as possible":15,"Within this week":60,"Flexible scheduling":240}'::jsonb)
on conflict (key) do nothing;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['contractors', 'contractor_users', 'admin_users', 'lead_assignments', 'notification_jobs', 'contractor_pricing', 'contractor_invoices'] loop
    execute format('drop trigger if exists %I_touch_updated_at on public.%I', table_name, table_name);
    execute format('create trigger %I_touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', table_name, table_name);
  end loop;
end;
$$;

create or replace function public.assign_lead_exclusively(
  p_lead_id uuid,
  p_contractor_id uuid,
  p_assignment_type text default 'automatic',
  p_assigned_by uuid default null,
  p_expires_at timestamptz default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads%rowtype;
  v_contractor public.contractors%rowtype;
  v_pricing public.contractor_pricing%rowtype;
  v_service_code text;
  v_sequence integer;
  v_assignment_id uuid;
  v_active_count integer;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then raise exception 'lead_not_found'; end if;
  if v_lead.qualification_status <> 'qualified' then raise exception 'lead_not_qualified'; end if;
  if p_assignment_type not in ('automatic', 'manual') then raise exception 'invalid_assignment_type'; end if;
  if exists (select 1 from public.lead_assignments where lead_id = p_lead_id and status in ('pending_notification', 'notified', 'acknowledged', 'accepted')) then
    raise exception 'lead_already_has_active_assignment';
  end if;

  v_service_code := case v_lead.job_type
    when 'Garage Door Repair' then 'garage_door_repair'
    when 'Garage Door Installation' then 'garage_door_installation'
    when 'Garage Door Replacement' then 'garage_door_replacement'
    when 'Garage Door Opener Repair' then 'opener_repair'
    when 'Garage Door Opener Installation' then 'opener_installation'
    when 'Garage Door Opener Motor Replacement' then 'opener_motor_replacement'
    when 'Broken Spring Repair' then 'spring_repair'
    when 'Cable Repair' then 'cable_repair'
    when 'Track and Roller Repair' then 'track_roller_repair'
    when 'Garage Door Maintenance' then 'maintenance'
    when 'Commercial Garage Door Service' then 'commercial_service'
    else 'other'
  end;

  select * into v_contractor from public.contractors c
  where c.id = p_contractor_id and c.status = 'active' and c.assignment_status = 'enabled'
    and exists (select 1 from public.contractor_services s where s.contractor_id = c.id and s.service_code = v_service_code and s.is_active)
    and exists (select 1 from public.contractor_service_areas a where a.contractor_id = c.id and a.zip_code = v_lead.zip and a.is_active)
    and exists (select 1 from public.contractor_pricing p where p.contractor_id = c.id and p.service_code = v_service_code
      and p.is_active and p.effective_from <= now() and (p.effective_until is null or p.effective_until > now()))
  for update;
  if not found then raise exception 'contractor_not_eligible'; end if;
  select * into v_pricing from public.contractor_pricing p
  where p.contractor_id = p_contractor_id and p.service_code = v_service_code
    and p.is_active and p.effective_from <= now() and (p.effective_until is null or p.effective_until > now())
  order by p.effective_from desc limit 1;
  if not found then raise exception 'active_price_missing'; end if;

  select count(*) into v_active_count from public.lead_assignments a
  where a.contractor_id = p_contractor_id and a.status in ('pending_notification', 'notified', 'acknowledged', 'accepted');
  if v_active_count >= v_contractor.lead_capacity then raise exception 'contractor_at_capacity'; end if;
  select coalesce(max(a.assignment_sequence), 0) + 1 into v_sequence from public.lead_assignments a where a.lead_id = p_lead_id;

  insert into public.lead_assignments (lead_id, contractor_id, assignment_sequence, assignment_type, status, agreed_price_cents, agreed_currency, billing_trigger, assigned_by, expires_at)
  values (p_lead_id, p_contractor_id, v_sequence, p_assignment_type, 'pending_notification', v_pricing.price_cents, v_pricing.currency, v_pricing.billing_trigger, p_assigned_by, p_expires_at)
  returning id into v_assignment_id;
  insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description, performed_by, new_value)
  values (p_lead_id, v_assignment_id, p_contractor_id, 'contractor_assigned',
    case when p_assignment_type = 'manual' then 'Lead manually assigned.' else 'Lead assigned by configured service and ZIP priority.' end,
    p_assigned_by, jsonb_build_object('contractor_id', p_contractor_id, 'sequence', v_sequence, 'type', p_assignment_type));
  if v_pricing.billing_trigger = 'qualified_lead_delivered' then
    insert into public.contractor_ledger (contractor_id, lead_id, transaction_type, amount_cents, description, idempotency_key)
    values (p_contractor_id, p_lead_id, 'lead_charge', v_pricing.price_cents,
      'Qualified lead delivered under contractor pricing agreement.', v_assignment_id::text || ':lead-charge'
    )
    on conflict (idempotency_key) do nothing;
  end if;
  if v_contractor.notify_email and nullif(trim(v_contractor.email), '') is not null then
    insert into public.notification_jobs (idempotency_key, lead_id, assignment_id, contractor_id, recipient, channel, notification_type)
    values (v_assignment_id::text || ':contractor-email', p_lead_id, v_assignment_id, p_contractor_id, v_contractor.email, 'email', 'contractor_lead_assigned')
    on conflict (idempotency_key) do nothing;
    insert into public.notification_logs (lead_id, assignment_id, contractor_id, recipient, channel, notification_type, provider, status)
    values (p_lead_id, v_assignment_id, p_contractor_id, v_contractor.email, 'email', 'contractor_lead_assigned', 'unconfigured', 'queued');
  end if;
  if v_contractor.notify_sms and nullif(trim(v_contractor.phone), '') is not null then
    insert into public.notification_jobs (idempotency_key, lead_id, assignment_id, contractor_id, recipient, channel, notification_type)
    values (v_assignment_id::text || ':contractor-sms', p_lead_id, v_assignment_id, p_contractor_id, v_contractor.phone, 'sms', 'contractor_lead_assigned')
    on conflict (idempotency_key) do nothing;
    insert into public.notification_logs (lead_id, assignment_id, contractor_id, recipient, channel, notification_type, provider, status)
    values (p_lead_id, v_assignment_id, p_contractor_id, v_contractor.phone, 'sms', 'contractor_lead_assigned', 'unconfigured', 'queued');
  end if;
  update public.leads set status = 'assigned' where id = p_lead_id;
  return v_assignment_id;
end;
$$;
revoke all on function public.assign_lead_exclusively(uuid, uuid, text, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.assign_lead_exclusively(uuid, uuid, text, uuid, timestamptz) to service_role;

create or replace function public.record_assignment_response(
  p_assignment_id uuid,
  p_response text,
  p_rejection_reason text default null,
  p_performed_by uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_assignment public.lead_assignments%rowtype;
begin
  if p_response not in ('accepted', 'rejected') then raise exception 'invalid_response'; end if;
  if p_response = 'rejected' and char_length(trim(coalesce(p_rejection_reason, ''))) < 3 then
    raise exception 'rejection_reason_required';
  end if;
  select * into v_assignment from public.lead_assignments where id = p_assignment_id for update;
  if not found then raise exception 'assignment_not_found'; end if;
  if v_assignment.status not in ('pending_notification', 'notified', 'acknowledged') then
    raise exception 'assignment_not_awaiting_response';
  end if;
  if p_performed_by is not null and not exists (
    select 1 from public.contractor_users u join public.contractors c on c.id = u.contractor_id
    where u.auth_user_id = p_performed_by and u.contractor_id = v_assignment.contractor_id
      and u.status = 'active' and c.status = 'active'
  ) then raise exception 'contractor_access_denied'; end if;
  perform 1 from public.leads where id = v_assignment.lead_id for update;
  if p_response = 'accepted' then
    update public.lead_assignments set status = 'accepted', accepted_at = now() where id = p_assignment_id;
    if v_assignment.billing_trigger = 'accepted_qualified_lead' then
      insert into public.contractor_ledger (contractor_id, lead_id, transaction_type, amount_cents, description, idempotency_key, created_by)
      values (v_assignment.contractor_id, v_assignment.lead_id, 'lead_charge', v_assignment.agreed_price_cents,
        'Accepted qualified lead under contractor pricing agreement.', p_assignment_id::text || ':lead-charge', p_performed_by)
      on conflict (idempotency_key) do nothing;
    end if;
    insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description, performed_by)
    values (v_assignment.lead_id, p_assignment_id, v_assignment.contractor_id, 'contractor_accepted',
      case when p_performed_by is null then 'Operator recorded contractor acceptance confirmed outside the portal.' else 'Contractor accepted the lead through the company portal.' end, p_performed_by);
  else
    update public.lead_assignments set status = 'rejected', rejected_at = now(), rejection_reason = trim(p_rejection_reason) where id = p_assignment_id;
    update public.leads set status = 'unassigned' where id = v_assignment.lead_id;
    insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description, performed_by)
    values (v_assignment.lead_id, p_assignment_id, v_assignment.contractor_id, 'contractor_rejected',
      case when p_performed_by is null then 'Operator recorded contractor decline: ' else 'Contractor declined through the company portal: ' end || trim(p_rejection_reason), p_performed_by);
  end if;
end;
$$;
revoke all on function public.record_assignment_response(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.record_assignment_response(uuid, text, text, uuid) to service_role;

create or replace function public.contractor_update_assignment(
  p_assignment_id uuid,
  p_auth_user_id uuid,
  p_status text default null,
  p_notes text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_assignment public.lead_assignments%rowtype;
  v_old_status text;
begin
  if p_status is not null and p_status not in ('contacted', 'in_progress', 'scheduled', 'serviced', 'completed') then
    raise exception 'invalid_contractor_status';
  end if;
  select * into v_assignment from public.lead_assignments where id = p_assignment_id for update;
  if not found or v_assignment.status <> 'accepted' then raise exception 'accepted_assignment_not_found'; end if;
  if not exists (
    select 1 from public.contractor_users u join public.contractors c on c.id = u.contractor_id
    where u.auth_user_id = p_auth_user_id and u.contractor_id = v_assignment.contractor_id
      and u.status = 'active' and c.status = 'active'
  ) then raise exception 'contractor_access_denied'; end if;
  select status into v_old_status from public.leads where id = v_assignment.lead_id for update;
  if p_status is not null then update public.leads set status = p_status where id = v_assignment.lead_id; end if;
  if p_notes is not null then
    update public.lead_assignments set contractor_notes = left(trim(p_notes), 3000) where id = p_assignment_id;
  end if;
  if p_status is not null and p_status is distinct from v_old_status then
    insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description, performed_by, old_value, new_value)
    values (v_assignment.lead_id, p_assignment_id, v_assignment.contractor_id, 'contractor_job_status_updated',
      'Contractor updated the assigned job status.', p_auth_user_id, to_jsonb(v_old_status), to_jsonb(p_status));
  end if;
  if p_notes is not null then
    insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description, performed_by)
    values (v_assignment.lead_id, p_assignment_id, v_assignment.contractor_id, 'contractor_note_added',
      'Contractor updated private assignment notes.', p_auth_user_id);
  end if;
end;
$$;
revoke all on function public.contractor_update_assignment(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.contractor_update_assignment(uuid, uuid, text, text) to service_role;

create or replace function public.expire_and_reassign_leads(p_batch_size integer default 100)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_item record;
  v_lead public.leads%rowtype;
  v_candidate record;
  v_service_code text;
  v_minutes integer;
  v_assignment_id uuid;
  v_expired integer := 0;
  v_declined integer := 0;
  v_reassigned integer := 0;
  v_unassigned integer := 0;
begin
  if p_batch_size < 1 or p_batch_size > 500 then raise exception 'invalid_batch_size'; end if;
  for v_item in
    select a.id, a.lead_id, a.contractor_id, a.status
    from public.lead_assignments a
    where (a.status in ('pending_notification', 'notified', 'acknowledged') and a.expires_at is not null and a.expires_at <= now())
       or (a.status = 'rejected' and a.fallback_processed_at is null)
    order by a.expires_at
    limit p_batch_size
    for update skip locked
  loop
    select * into v_lead from public.leads where id = v_item.lead_id for update;
    if v_item.status = 'rejected' then
      v_declined := v_declined + 1;
    else
      update public.lead_assignments set status = 'expired' where id = v_item.id;
      insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description)
      values (v_item.lead_id, v_item.id, v_item.contractor_id, 'assignment_expired', 'Contractor response target passed without acceptance; assignment expired by scheduler.');
      v_expired := v_expired + 1;
    end if;
    if exists (select 1 from public.lead_assignments a where a.lead_id = v_lead.id
      and a.status in ('pending_notification', 'notified', 'acknowledged', 'accepted')) then
      update public.lead_assignments set fallback_processed_at = now() where id = v_item.id;
      continue;
    end if;
    v_service_code := case v_lead.job_type
      when 'Garage Door Repair' then 'garage_door_repair'
      when 'Garage Door Installation' then 'garage_door_installation'
      when 'Garage Door Replacement' then 'garage_door_replacement'
      when 'Garage Door Opener Repair' then 'opener_repair'
      when 'Garage Door Opener Installation' then 'opener_installation'
      when 'Garage Door Opener Motor Replacement' then 'opener_motor_replacement'
      when 'Broken Spring Repair' then 'spring_repair'
      when 'Cable Repair' then 'cable_repair'
      when 'Track and Roller Repair' then 'track_roller_repair'
      when 'Garage Door Maintenance' then 'maintenance'
      when 'Commercial Garage Door Service' then 'commercial_service'
      else 'other'
    end;
    for v_candidate in
      select c.id, c.assignment_priority
      from public.contractors c
      where c.status = 'active' and c.assignment_status = 'enabled'
        and exists (select 1 from public.contractor_services s where s.contractor_id = c.id and s.service_code = v_service_code and s.is_active)
        and exists (select 1 from public.contractor_service_areas a where a.contractor_id = c.id and a.zip_code = v_lead.zip and a.is_active)
        and exists (select 1 from public.contractor_pricing p where p.contractor_id = c.id and p.service_code = v_service_code and p.is_active and p.effective_from <= now() and (p.effective_until is null or p.effective_until > now()))
        and not exists (select 1 from public.lead_assignments old where old.lead_id = v_lead.id and old.contractor_id = c.id)
        and (select count(*) from public.lead_assignments active where active.contractor_id = c.id and active.status in ('pending_notification', 'notified', 'acknowledged', 'accepted')) < c.lead_capacity
      order by c.assignment_priority asc, c.created_at asc
    loop
      begin
        select case v_lead.urgency
          when 'Emergency' then 5 when 'As soon as possible' then 15
          when 'Within this week' then 60 when 'Flexible scheduling' then 240 else 60 end
        into v_minutes;
        select coalesce((value ->> v_lead.urgency)::integer, v_minutes) into v_minutes
        from public.platform_settings where key = 'lead_response_targets_minutes';
        v_minutes := greatest(1, least(coalesce(v_minutes, 60), 10080));
        v_assignment_id := public.assign_lead_exclusively(v_lead.id, v_candidate.id, 'automatic', null, now() + make_interval(mins => v_minutes));
        insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description)
        values (v_lead.id, v_assignment_id, v_candidate.id, 'lead_reassigned', 'Expired lead offered to the next eligible contractor by configured priority.');
        v_reassigned := v_reassigned + 1;
        exit;
      exception when others then
        -- A concurrently reached capacity or changed contractor is skipped safely.
        continue;
      end;
    end loop;
    if v_assignment_id is null then
      update public.leads set status = 'unassigned' where id = v_lead.id;
      insert into public.lead_activity (lead_id, activity_type, description)
      values (v_lead.id, 'lead_unassigned', 'No new eligible contractor was available after the response target expired.');
      v_unassigned := v_unassigned + 1;
    end if;
    update public.lead_assignments set fallback_processed_at = now() where id = v_item.id;
    v_assignment_id := null;
  end loop;
  return jsonb_build_object('expired', v_expired, 'declined_processed', v_declined, 'reassigned', v_reassigned, 'unassigned', v_unassigned);
end;
$$;
revoke all on function public.expire_and_reassign_leads(integer) from public, anon, authenticated;
grant execute on function public.expire_and_reassign_leads(integer) to service_role;

create or replace function public.generate_contractor_invoice(
  p_contractor_id uuid,
  p_period_start date,
  p_period_end date,
  p_created_by uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_invoice_id uuid;
  v_number text;
  v_subtotal bigint;
  v_credits bigint;
  v_entry_count integer;
begin
  if p_period_start is null or p_period_end is null or p_period_end < p_period_start then raise exception 'invalid_invoice_period'; end if;
  perform 1 from public.contractors where id = p_contractor_id for update;
  if not found then raise exception 'contractor_not_found'; end if;
  select count(*), coalesce(sum(greatest(amount_cents, 0)), 0), coalesce(sum(abs(least(amount_cents, 0))), 0)
  into v_entry_count, v_subtotal, v_credits
  from public.contractor_ledger
  where contractor_id = p_contractor_id and invoice_id is null
    and created_at >= (p_period_start::timestamp at time zone 'UTC')
    and created_at < ((p_period_end + 1)::timestamp at time zone 'UTC')
    and transaction_type in ('lead_charge', 'credit', 'adjustment');
  if v_entry_count = 0 then raise exception 'no_uninvoiced_ledger_entries'; end if;
  if v_subtotal > 2147483647 or v_credits > 2147483647 then raise exception 'invoice_amount_too_large'; end if;
  v_number := 'HGD-' || to_char(p_period_end, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.contractor_invoices (contractor_id, invoice_number, period_start, period_end, subtotal_cents, credits_cents, total_cents, status)
  values (p_contractor_id, v_number, p_period_start, p_period_end, v_subtotal::integer, v_credits::integer, greatest(v_subtotal - v_credits, 0)::integer, 'draft')
  returning id into v_invoice_id;
  insert into public.contractor_invoice_items (invoice_id, contractor_id, lead_id, description, quantity, unit_amount_cents, total_amount_cents)
  select v_invoice_id, p_contractor_id, l.lead_id,
    case when l.amount_cents < 0 then 'Credit: ' else '' end || l.description,
    1, abs(l.amount_cents)::integer, abs(l.amount_cents)::integer
  from public.contractor_ledger l
  where l.contractor_id = p_contractor_id and l.invoice_id is null
    and l.created_at >= (p_period_start::timestamp at time zone 'UTC')
    and l.created_at < ((p_period_end + 1)::timestamp at time zone 'UTC')
    and l.transaction_type in ('lead_charge', 'credit', 'adjustment');
  update public.contractor_ledger set invoice_id = v_invoice_id
  where contractor_id = p_contractor_id and invoice_id is null
    and created_at >= (p_period_start::timestamp at time zone 'UTC')
    and created_at < ((p_period_end + 1)::timestamp at time zone 'UTC')
    and transaction_type in ('lead_charge', 'credit', 'adjustment');
  insert into public.contractor_activity (contractor_id, activity_type, description, performed_by, new_value)
  values (p_contractor_id, 'invoice_drafted', 'Operator generated an invoice from uninvoiced ledger entries.', p_created_by,
    jsonb_build_object('invoice_id', v_invoice_id, 'invoice_number', v_number, 'total_cents', greatest(v_subtotal - v_credits, 0)));
  return v_invoice_id;
end;
$$;
revoke all on function public.generate_contractor_invoice(uuid, date, date, uuid) from public, anon, authenticated;
grant execute on function public.generate_contractor_invoice(uuid, date, date, uuid) to service_role;

create or replace function public.issue_contractor_invoice(p_invoice_id uuid, p_issued_by uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_invoice public.contractor_invoices%rowtype;
  v_terms integer;
begin
  select * into v_invoice from public.contractor_invoices where id = p_invoice_id for update;
  if not found then raise exception 'draft_invoice_not_found'; end if;
  if v_invoice.status <> 'draft' then
    if v_invoice.status in ('issued', 'partially_paid', 'paid', 'overdue') then return; end if;
    raise exception 'draft_invoice_not_found';
  end if;
  select payment_terms_days into v_terms from public.contractors where id = v_invoice.contractor_id;
  update public.contractor_invoices set status = 'issued', issued_at = now(), due_at = now() + make_interval(days => v_terms) where id = p_invoice_id;
  insert into public.contractor_activity (contractor_id, activity_type, description, performed_by, new_value)
  values (v_invoice.contractor_id, 'invoice_issued', 'Operator issued an invoice. Payment remains offline.', p_issued_by,
    jsonb_build_object('invoice_id', p_invoice_id, 'invoice_number', v_invoice.invoice_number, 'total_cents', v_invoice.total_cents));
end;
$$;
revoke all on function public.issue_contractor_invoice(uuid, uuid) from public, anon, authenticated;
grant execute on function public.issue_contractor_invoice(uuid, uuid) to service_role;

create or replace function public.mark_overdue_contractor_invoices()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with changed as (
    update public.contractor_invoices i set status = 'overdue'
    where i.status in ('issued', 'partially_paid') and i.due_at is not null and i.due_at <= now()
      and i.total_cents > coalesce((select -sum(l.amount_cents)::integer from public.contractor_ledger l
        where l.invoice_id = i.id and l.transaction_type = 'payment'), 0)
    returning i.contractor_id, i.id, i.invoice_number
  )
  insert into public.contractor_activity (contractor_id, activity_type, description, new_value)
  select c.contractor_id, 'invoice_overdue', 'Invoice passed its due date with a balance outstanding.',
    jsonb_build_object('invoice_id', c.id, 'invoice_number', c.invoice_number)
  from changed c;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.mark_overdue_contractor_invoices() from public, anon, authenticated;
grant execute on function public.mark_overdue_contractor_invoices() to service_role;

create or replace function public.record_contractor_payment(
  p_invoice_id uuid,
  p_amount_cents integer,
  p_payment_method text,
  p_payment_reference text,
  p_idempotency_key text,
  p_created_by uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_invoice public.contractor_invoices%rowtype;
  v_paid bigint;
  v_entry_id uuid;
  v_remaining bigint;
  v_existing public.contractor_ledger%rowtype;
begin
  if p_amount_cents <= 0 or char_length(trim(coalesce(p_payment_method, ''))) < 2
     or char_length(trim(coalesce(p_idempotency_key, ''))) < 12 then raise exception 'invalid_payment'; end if;
  select * into v_existing from public.contractor_ledger where idempotency_key = trim(p_idempotency_key);
  if found then
    if v_existing.invoice_id <> p_invoice_id or v_existing.amount_cents <> -p_amount_cents or v_existing.transaction_type <> 'payment' then raise exception 'idempotency_key_conflict'; end if;
    return v_existing.id;
  end if;
  select * into v_invoice from public.contractor_invoices where id = p_invoice_id for update;
  if not found or v_invoice.status not in ('issued', 'partially_paid', 'overdue') then raise exception 'invoice_not_payable'; end if;
  select coalesce(-sum(amount_cents), 0) into v_paid from public.contractor_ledger
  where invoice_id = p_invoice_id and transaction_type = 'payment';
  v_remaining := greatest(v_invoice.total_cents - v_paid, 0);
  if p_amount_cents > v_remaining then raise exception 'payment_exceeds_balance'; end if;
  insert into public.contractor_ledger (contractor_id, invoice_id, transaction_type, amount_cents, description, idempotency_key, payment_method, payment_reference, created_by)
  values (v_invoice.contractor_id, p_invoice_id, 'payment', -p_amount_cents,
    'Offline payment recorded by operator.', trim(p_idempotency_key), left(trim(p_payment_method), 80), nullif(left(trim(coalesce(p_payment_reference, '')), 200), ''), p_created_by)
  on conflict (idempotency_key) do nothing returning id into v_entry_id;
  if v_entry_id is null then
    select id into v_entry_id from public.contractor_ledger where idempotency_key = trim(p_idempotency_key);
    return v_entry_id;
  end if;
  if p_amount_cents = v_remaining then
    update public.contractor_invoices set status = 'paid', paid_at = now() where id = p_invoice_id;
  else
    update public.contractor_invoices set status = 'partially_paid' where id = p_invoice_id;
  end if;
  insert into public.contractor_activity (contractor_id, activity_type, description, performed_by, new_value)
  values (v_invoice.contractor_id, 'payment_recorded', 'Operator recorded an offline contractor payment.', p_created_by,
    jsonb_build_object('invoice_id', p_invoice_id, 'amount_cents', p_amount_cents, 'payment_method', p_payment_method));
  return v_entry_id;
end;
$$;
revoke all on function public.record_contractor_payment(uuid, integer, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.record_contractor_payment(uuid, integer, text, text, text, uuid) to service_role;

create or replace function public.record_contractor_credit(
  p_contractor_id uuid,
  p_amount_cents integer,
  p_description text,
  p_invoice_id uuid default null,
  p_idempotency_key text default null,
  p_created_by uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_invoice public.contractor_invoices%rowtype;
  v_entry_id uuid;
  v_existing public.contractor_ledger%rowtype;
  v_paid bigint;
begin
  if p_amount_cents <= 0 or char_length(trim(coalesce(p_description, ''))) < 3
     or char_length(trim(coalesce(p_idempotency_key, ''))) < 12 then raise exception 'invalid_credit'; end if;
  select * into v_existing from public.contractor_ledger where idempotency_key = trim(p_idempotency_key);
  if found then
    if v_existing.contractor_id <> p_contractor_id or v_existing.invoice_id is distinct from p_invoice_id or v_existing.amount_cents <> -p_amount_cents or v_existing.transaction_type <> 'credit' then raise exception 'idempotency_key_conflict'; end if;
    return v_existing.id;
  end if;
  if p_invoice_id is not null then
    select * into v_invoice from public.contractor_invoices where id = p_invoice_id and contractor_id = p_contractor_id for update;
    if not found or v_invoice.status in ('paid', 'void') then raise exception 'invoice_not_creditable'; end if;
    select coalesce(-sum(amount_cents), 0) into v_paid from public.contractor_ledger
    where invoice_id = p_invoice_id and transaction_type = 'payment';
    if p_amount_cents > greatest(v_invoice.total_cents - v_paid, 0) then raise exception 'credit_exceeds_open_balance'; end if;
  end if;
  insert into public.contractor_ledger (contractor_id, invoice_id, transaction_type, amount_cents, description, idempotency_key, created_by)
  values (p_contractor_id, p_invoice_id, 'credit', -p_amount_cents, left(trim(p_description), 500), trim(p_idempotency_key), p_created_by)
  on conflict (idempotency_key) do nothing returning id into v_entry_id;
  if v_entry_id is null then
    select id into v_entry_id from public.contractor_ledger where idempotency_key = trim(p_idempotency_key);
    return v_entry_id;
  end if;
  if p_invoice_id is not null then
    update public.contractor_invoices set credits_cents = credits_cents + p_amount_cents,
      total_cents = greatest(subtotal_cents - credits_cents - p_amount_cents, 0)
    where id = p_invoice_id;
    insert into public.contractor_invoice_items (invoice_id, contractor_id, description, quantity, unit_amount_cents, total_amount_cents)
    values (p_invoice_id, p_contractor_id, 'Credit adjustment: ' || left(trim(p_description), 450), 1, p_amount_cents, p_amount_cents);
  end if;
  insert into public.contractor_activity (contractor_id, activity_type, description, performed_by, new_value)
  values (p_contractor_id, 'credit_recorded', 'Operator recorded an auditable contractor credit.', p_created_by,
    jsonb_build_object('invoice_id', p_invoice_id, 'amount_cents', p_amount_cents, 'description', left(trim(p_description), 500)));
  return v_entry_id;
end;
$$;
revoke all on function public.record_contractor_credit(uuid, integer, text, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.record_contractor_credit(uuid, integer, text, uuid, text, uuid) to service_role;

create or replace function public.resolve_lead_dispute(
  p_dispute_id uuid,
  p_resolution text,
  p_resolution_notes text,
  p_credit_cents integer default null,
  p_reviewed_by uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_dispute public.lead_disputes%rowtype;
  v_charged bigint;
  v_credited bigint;
  v_invoice_id uuid;
  v_invoice_status text;
  v_invoice_total integer;
  v_paid bigint;
begin
  if p_resolution not in ('approved', 'rejected') or char_length(trim(coalesce(p_resolution_notes, ''))) < 3 then raise exception 'invalid_dispute_resolution'; end if;
  select * into v_dispute from public.lead_disputes where id = p_dispute_id for update;
  if not found or v_dispute.status not in ('open', 'under_review') then raise exception 'dispute_not_reviewable'; end if;
  if p_resolution = 'approved' then
    if p_credit_cents is null or p_credit_cents <= 0 then raise exception 'approved_dispute_requires_credit'; end if;
    select coalesce(sum(amount_cents), 0) into v_charged from public.contractor_ledger
    where contractor_id = v_dispute.contractor_id and lead_id = v_dispute.lead_id and transaction_type = 'lead_charge';
    select coalesce(-sum(amount_cents), 0) into v_credited from public.contractor_ledger
    where contractor_id = v_dispute.contractor_id and lead_id = v_dispute.lead_id and transaction_type = 'credit';
    if p_credit_cents > greatest(v_charged - v_credited, 0) then raise exception 'credit_exceeds_lead_charge'; end if;
    select i.id, i.status, i.total_cents into v_invoice_id, v_invoice_status, v_invoice_total
    from public.contractor_ledger l join public.contractor_invoices i on i.id = l.invoice_id
    where l.contractor_id = v_dispute.contractor_id and l.lead_id = v_dispute.lead_id and l.transaction_type = 'lead_charge'
    order by l.created_at desc limit 1 for update of i;
    if v_invoice_id is not null then
      select coalesce(-sum(amount_cents), 0) into v_paid from public.contractor_ledger
      where invoice_id = v_invoice_id and transaction_type = 'payment';
      if v_invoice_status in ('paid', 'void') or p_credit_cents > greatest(v_invoice_total - v_paid, 0) then v_invoice_id := null; end if;
    end if;
    perform public.record_contractor_credit(v_dispute.contractor_id, p_credit_cents,
      'Approved credit for lead dispute ' || p_dispute_id::text, v_invoice_id,
      p_dispute_id::text || ':dispute-credit', p_reviewed_by);
  end if;
  update public.lead_disputes set status = p_resolution, resolution_notes = left(trim(p_resolution_notes), 3000),
    credit_amount_cents = case when p_resolution = 'approved' then p_credit_cents else null end,
    reviewed_by = p_reviewed_by, resolved_at = now() where id = p_dispute_id;
  insert into public.lead_activity (lead_id, contractor_id, activity_type, description, performed_by)
  values (v_dispute.lead_id, v_dispute.contractor_id, 'lead_dispute_' || p_resolution,
    'Operator ' || p_resolution || ' a contractor dispute: ' || left(trim(p_resolution_notes), 500), p_reviewed_by);
end;
$$;
revoke all on function public.resolve_lead_dispute(uuid, text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.resolve_lead_dispute(uuid, text, text, integer, uuid) to service_role;

create or replace function public.contractor_ledger_balance(p_contractor_id uuid, p_auth_user_id uuid)
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare
  v_balance bigint;
begin
  if not exists (select 1 from public.contractor_users u join public.contractors c on c.id = u.contractor_id
    where u.contractor_id = p_contractor_id and u.auth_user_id = p_auth_user_id and u.status = 'active' and c.status = 'active') then
    raise exception 'contractor_access_denied';
  end if;
  select coalesce(sum(amount_cents), 0) into v_balance from public.contractor_ledger where contractor_id = p_contractor_id;
  return v_balance;
end;
$$;
revoke all on function public.contractor_ledger_balance(uuid, uuid) from public, anon, authenticated;
grant execute on function public.contractor_ledger_balance(uuid, uuid) to service_role;

create or replace function public.contractor_open_dispute(p_assignment_id uuid, p_auth_user_id uuid, p_reason text, p_description text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_assignment public.lead_assignments%rowtype;
  v_dispute_id uuid;
begin
  if p_reason not in ('duplicate', 'invalid_contact', 'outside_service_area', 'service_mismatch', 'other')
    or char_length(trim(coalesce(p_description, ''))) < 10 then raise exception 'invalid_dispute'; end if;
  select * into v_assignment from public.lead_assignments where id = p_assignment_id and status = 'accepted' for update;
  if not found then raise exception 'accepted_assignment_not_found'; end if;
  if not exists (select 1 from public.contractor_users u join public.contractors c on c.id = u.contractor_id
    where u.auth_user_id = p_auth_user_id and u.contractor_id = v_assignment.contractor_id and u.status = 'active' and c.status = 'active') then
    raise exception 'contractor_access_denied';
  end if;
  insert into public.lead_disputes (contractor_id, lead_id, reason, description, status)
  values (v_assignment.contractor_id, v_assignment.lead_id, p_reason, left(trim(p_description), 3000), 'open')
  returning id into v_dispute_id;
  insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description, performed_by)
  values (v_assignment.lead_id, v_assignment.id, v_assignment.contractor_id, 'contractor_dispute_opened',
    'Contractor submitted a lead dispute for operator review.', p_auth_user_id);
  return v_dispute_id;
end;
$$;
revoke all on function public.contractor_open_dispute(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.contractor_open_dispute(uuid, uuid, text, text) to service_role;

create or replace function public.admin_contractor_balances()
returns table(contractor_id uuid, balance_cents bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, coalesce(sum(l.amount_cents), 0)::bigint
  from public.contractors c left join public.contractor_ledger l on l.contractor_id = c.id
  group by c.id
$$;
revoke all on function public.admin_contractor_balances() from public, anon, authenticated;
grant execute on function public.admin_contractor_balances() to service_role;

create or replace function public.issue_homeowner_confirmation(p_lead_id uuid, p_token_hash text, p_expires_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads%rowtype;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' or p_expires_at <= now() then raise exception 'invalid_confirmation_token'; end if;
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found or v_lead.status not in ('serviced', 'completed') then raise exception 'service_not_ready_for_confirmation'; end if;
  if not exists (select 1 from public.lead_assignments a where a.lead_id = p_lead_id and a.status = 'accepted') then raise exception 'accepted_assignment_not_found'; end if;
  update public.leads set homeowner_confirmation_token_hash = p_token_hash,
    homeowner_confirmation_expires_at = p_expires_at, homeowner_completion_status = 'pending',
    homeowner_completion_confirmed_at = null where id = p_lead_id;
  insert into public.lead_activity (lead_id, activity_type, description)
  values (p_lead_id, 'homeowner_confirmation_requested', 'Operator prepared a one-time homeowner service confirmation link.');
end;
$$;
revoke all on function public.issue_homeowner_confirmation(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.issue_homeowner_confirmation(uuid, text, timestamptz) to service_role;

create or replace function public.submit_homeowner_confirmation(p_token_hash text, p_outcome text, p_feedback text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads%rowtype;
  v_assignment public.lead_assignments%rowtype;
begin
  if p_outcome not in ('confirmed', 'disputed') then raise exception 'invalid_homeowner_outcome'; end if;
  if p_outcome = 'disputed' and char_length(trim(coalesce(p_feedback, ''))) < 5 then raise exception 'dispute_feedback_required'; end if;
  select * into v_lead from public.leads
  where homeowner_confirmation_token_hash = p_token_hash and homeowner_confirmation_expires_at > now()
    and homeowner_completion_status = 'pending' and status in ('serviced', 'completed')
  for update;
  if not found then raise exception 'confirmation_link_invalid_or_expired'; end if;
  select * into v_assignment from public.lead_assignments a
  where a.lead_id = v_lead.id and a.status = 'accepted'
  order by a.assigned_at desc limit 1;
  if not found then raise exception 'accepted_assignment_not_found'; end if;
  if p_outcome = 'disputed' and exists (select 1 from public.lead_disputes d
    where d.contractor_id = v_assignment.contractor_id and d.lead_id = v_lead.id and d.status in ('open', 'under_review')) then
    raise exception 'completion_dispute_already_open';
  end if;
  update public.leads set homeowner_completion_status = p_outcome,
    homeowner_completion_confirmed_at = case when p_outcome = 'confirmed' then now() else null end,
    homeowner_confirmation_token_hash = null, homeowner_confirmation_expires_at = null
  where id = v_lead.id;
  if p_outcome = 'confirmed' then
    insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description)
    values (v_lead.id, v_assignment.id, v_assignment.contractor_id, 'homeowner_completion_confirmed', 'Homeowner confirmed service completion using a one-time link.');
  else
    insert into public.lead_disputes (contractor_id, lead_id, reason, description, status)
    values (v_assignment.contractor_id, v_lead.id, 'homeowner_completion', left(trim(p_feedback), 3000), 'open');
    insert into public.lead_activity (lead_id, assignment_id, contractor_id, activity_type, description)
    values (v_lead.id, v_assignment.id, v_assignment.contractor_id, 'homeowner_completion_disputed', 'Homeowner disputed service completion; an operator review is required.');
  end if;
  return jsonb_build_object('outcome', p_outcome, 'lead_reference', upper(substr(replace(v_lead.id::text, '-', ''), 1, 10)));
end;
$$;
revoke all on function public.submit_homeowner_confirmation(text, text, text) from public, anon, authenticated;
grant execute on function public.submit_homeowner_confirmation(text, text, text) to service_role;

create or replace function public.process_new_lead(p_lead_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
  v_duplicate_id uuid;
  v_duplicate_window integer := 30;
  v_response_minutes integer := 60;
  v_service_code text;
  v_candidate record;
  v_assignment_id uuid;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then raise exception 'lead_not_found'; end if;

  if v_lead.qualification_status <> 'pending' then
    return jsonb_build_object('qualification_status', v_lead.qualification_status, 'duplicate_of', v_lead.duplicate_of);
  end if;

  if not exists (select 1 from public.lead_activity where lead_id = p_lead_id and activity_type = 'lead_received') then
    insert into public.lead_activity (lead_id, activity_type, description)
    values (p_lead_id, 'lead_received', 'Homeowner service request was saved.');
  end if;

  if v_lead.sharing_consent_at is null then
    update public.leads set qualification_reason = 'Homeowner sharing consent was not recorded.' where id = p_lead_id;
    return jsonb_build_object('qualification_status', 'pending', 'assignment_id', null);
  end if;

  if char_length(trim(v_lead.name)) < 2
     or length(regexp_replace(v_lead.phone, '[^0-9]', '', 'g')) < 10
     or v_lead.email is null
     or v_lead.email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or v_lead.zip !~ '^7[0-9]{4}$'
     or (char_length(trim(coalesce(v_lead.message, ''))) < 8 and coalesce(v_lead.issue_answers, '{}'::jsonb) = '{}'::jsonb) then
    update public.leads set qualification_status = 'unqualified', qualification_reason = 'Required contact, Houston-area ZIP, or service details did not pass server-side qualification.', status = 'unqualified' where id = p_lead_id;
    insert into public.lead_activity (lead_id, activity_type, description)
    values (p_lead_id, 'lead_unqualified', 'Server-side qualification checks failed.');
    return jsonb_build_object('qualification_status', 'unqualified', 'assignment_id', null);
  end if;

  select coalesce((select (value #>> '{}')::integer from public.platform_settings where key = 'lead_duplicate_window_days'), 30)
    into v_duplicate_window;
  v_duplicate_window := greatest(1, least(v_duplicate_window, 365));
  select l.id into v_duplicate_id
  from public.leads l
  where l.id <> p_lead_id
    and l.zip = v_lead.zip
    and l.job_type = v_lead.job_type
    and regexp_replace(l.phone, '[^0-9]', '', 'g') = regexp_replace(v_lead.phone, '[^0-9]', '', 'g')
    and l.created_at >= v_lead.created_at - make_interval(days => v_duplicate_window)
    and l.created_at <= v_lead.created_at
    and l.status <> 'spam'
    and coalesce(l.qualification_status, 'pending') <> 'spam'
  order by l.created_at desc
  limit 1;

  if v_duplicate_id is not null then
    update public.leads set qualification_status = 'duplicate', qualification_reason = 'Same normalized phone, service, and ZIP as a recent request.', duplicate_of = v_duplicate_id, status = 'unqualified' where id = p_lead_id;
    insert into public.lead_activity (lead_id, activity_type, description, old_value, new_value)
    values (p_lead_id, 'lead_duplicate_detected', 'Potential duplicate requires operator review.', null, jsonb_build_object('duplicate_of', v_duplicate_id));
    return jsonb_build_object('qualification_status', 'duplicate', 'duplicate_of', v_duplicate_id, 'assignment_id', null);
  end if;

  update public.leads set qualification_status = 'qualified', qualification_reason = 'Valid contact details, service request, ZIP, and sharing consent.', qualified_at = now(), status = 'qualified'
  where id = p_lead_id;
  insert into public.lead_activity (lead_id, activity_type, description)
  values (p_lead_id, 'lead_qualified', 'Server-side qualification checks passed.');

  v_service_code := case v_lead.job_type
    when 'Garage Door Repair' then 'garage_door_repair'
    when 'Garage Door Installation' then 'garage_door_installation'
    when 'Garage Door Replacement' then 'garage_door_replacement'
    when 'Garage Door Opener Repair' then 'opener_repair'
    when 'Garage Door Opener Installation' then 'opener_installation'
    when 'Garage Door Opener Motor Replacement' then 'opener_motor_replacement'
    when 'Broken Spring Repair' then 'spring_repair'
    when 'Cable Repair' then 'cable_repair'
    when 'Track and Roller Repair' then 'track_roller_repair'
    when 'Garage Door Maintenance' then 'maintenance'
    when 'Commercial Garage Door Service' then 'commercial_service'
    else 'other'
  end;
  select coalesce((value ->> v_lead.urgency)::integer, case v_lead.urgency
    when 'Emergency' then 5 when 'As soon as possible' then 15 when 'Within this week' then 60 else 240 end)
  into v_response_minutes from public.platform_settings where key = 'lead_response_targets_minutes';
  v_response_minutes := coalesce(v_response_minutes, case v_lead.urgency
    when 'Emergency' then 5 when 'As soon as possible' then 15 when 'Within this week' then 60 else 240 end);

  for v_candidate in
    select c.id, c.assignment_priority, a.priority as area_priority
    from public.contractors c
    join public.contractor_services s on s.contractor_id = c.id and s.service_code = v_service_code and s.is_active
    join public.contractor_service_areas a on a.contractor_id = c.id and a.zip_code = v_lead.zip and a.is_active
    where c.status = 'active' and c.assignment_status = 'enabled'
    order by c.assignment_priority asc, a.priority asc, c.created_at asc, c.id
  loop
    begin
      v_assignment_id := public.assign_lead_exclusively(
        p_lead_id, v_candidate.id, 'automatic', null, now() + make_interval(mins => v_response_minutes)
      );
      return jsonb_build_object('qualification_status', 'qualified', 'assignment_id', v_assignment_id);
    exception when others then
      if sqlerrm not in ('contractor_at_capacity', 'contractor_not_eligible', 'lead_already_has_active_assignment') then raise; end if;
    end;
  end loop;

  insert into public.lead_activity (lead_id, activity_type, description)
  values (p_lead_id, 'lead_unassigned', 'No active contractor matched the service, ZIP code, and lead capacity.');
  update public.leads set status = 'unassigned' where id = p_lead_id;
  return jsonb_build_object('qualification_status', 'qualified', 'assignment_id', null);
end;
$$;
revoke all on function public.process_new_lead(uuid) from public, anon, authenticated;
grant execute on function public.process_new_lead(uuid) to service_role;

create or replace function public.replace_contractor_coverage(
  p_contractor_id uuid,
  p_service_codes text[],
  p_zip_codes text[]
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_invalid boolean;
begin
  perform 1 from public.contractors where id = p_contractor_id for update;
  if not found then raise exception 'contractor_not_found'; end if;
  if coalesce(cardinality(p_service_codes), 0) > 50 or coalesce(cardinality(p_zip_codes), 0) > 500 then raise exception 'coverage_limit_exceeded'; end if;
  select exists (select 1 from unnest(coalesce(p_service_codes, '{}'::text[])) code where code not in (
    'garage_door_repair', 'garage_door_installation', 'garage_door_replacement', 'opener_repair',
    'opener_installation', 'opener_motor_replacement', 'spring_repair', 'cable_repair',
    'track_roller_repair', 'maintenance', 'commercial_service', 'other'
  )) or exists (select 1 from unnest(coalesce(p_zip_codes, '{}'::text[])) zip where zip !~ '^[0-9]{5}$') into v_invalid;
  if v_invalid then raise exception 'invalid_service_or_zip'; end if;
  if exists (select 1 from public.contractors where id = p_contractor_id and status = 'active')
    and (coalesce(cardinality(p_service_codes), 0) = 0 or coalesce(cardinality(p_zip_codes), 0) = 0) then
    raise exception 'active_contractor_requires_coverage';
  end if;

  delete from public.contractor_services where contractor_id = p_contractor_id;
  delete from public.contractor_service_areas where contractor_id = p_contractor_id;
  insert into public.contractor_services (contractor_id, service_code, service_name)
  select p_contractor_id, code,
    case code
      when 'garage_door_repair' then 'Garage Door Repair'
      when 'garage_door_installation' then 'Garage Door Installation'
      when 'garage_door_replacement' then 'Garage Door Replacement'
      when 'opener_repair' then 'Garage Door Opener Repair'
      when 'opener_installation' then 'Garage Door Opener Installation'
      when 'opener_motor_replacement' then 'Garage Door Opener Motor Replacement'
      when 'spring_repair' then 'Broken Spring Repair'
      when 'cable_repair' then 'Cable Repair'
      when 'track_roller_repair' then 'Track and Roller Repair'
      when 'maintenance' then 'Garage Door Maintenance'
      when 'commercial_service' then 'Commercial Garage Door Service'
      else 'Other'
    end
  from (select distinct unnest(coalesce(p_service_codes, '{}'::text[])) as code) services;
  insert into public.contractor_service_areas (contractor_id, zip_code, priority)
  select p_contractor_id, zip, (row_number() over (order by zip) - 1)::integer
  from (select distinct unnest(coalesce(p_zip_codes, '{}'::text[])) as zip) zips;
  insert into public.contractor_activity (contractor_id, activity_type, description, new_value)
  values (p_contractor_id, 'coverage_updated', 'Contractor service and ZIP coverage was replaced.',
    jsonb_build_object('service_codes', coalesce(p_service_codes, '{}'::text[]), 'zip_codes', coalesce(p_zip_codes, '{}'::text[])));
end;
$$;
revoke all on function public.replace_contractor_coverage(uuid, text[], text[]) from public, anon, authenticated;
grant execute on function public.replace_contractor_coverage(uuid, text[], text[]) to service_role;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'contractors', 'contractor_users', 'admin_users', 'contractor_activity', 'contractor_services', 'contractor_service_areas',
    'lead_assignments', 'lead_activity', 'notification_logs', 'notification_jobs', 'contractor_pricing',
    'contractor_invoices', 'contractor_invoice_items', 'contractor_ledger',
    'lead_disputes', 'lead_call_logs', 'platform_settings'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
    execute format('grant all on public.%I to service_role', table_name);
  end loop;
end;
$$;

revoke update, delete, truncate on public.lead_activity from anon, authenticated;
revoke update, delete, truncate on public.notification_logs from anon, authenticated;
revoke update, delete, truncate on public.lead_activity from service_role;
revoke update, delete, truncate on public.contractor_activity from anon, authenticated, service_role;
revoke update, delete, truncate on public.contractor_ledger from anon, authenticated, service_role;
