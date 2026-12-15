-- DOH process alignment (demo): KMITS ICTARF account requests, NHFR codes, ARTA deadlines (RA 11032),
-- PACD intake (Facebook page channel, acknowledged, endorsed to another unit) and the CSM form.
-- Fictional data only. Idempotent. No DROP TABLE or DELETE; the only DROPs are two "drop constraint"
-- statements inside DO blocks (Postgres cannot change the expression of a check constraint).
-- Seed rows are updated with hd.maintenance on, so hd_audit skips them.

-- ---------------------------------------------------------------- columns
alter table public.hd_facilities add column if not exists nhfr_code text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'hd_facilities_nhfr_code_chk') then
    alter table public.hd_facilities add constraint hd_facilities_nhfr_code_chk
      check (nhfr_code is null or nhfr_code ~ '^NHFR-DEMO-[0-9]{5}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hd_facilities_nhfr_code_key') then
    alter table public.hd_facilities add constraint hd_facilities_nhfr_code_key unique (nhfr_code);
  end if;
end $$;

alter table public.hd_tickets add column if not exists arta_class text;
alter table public.hd_tickets add column if not exists acknowledged_at timestamptz;
alter table public.hd_tickets add column if not exists endorsed_unit text;
alter table public.hd_tickets add column if not exists endorsed_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'hd_tickets_arta_class_chk') then
    alter table public.hd_tickets add constraint hd_tickets_arta_class_chk
      check (arta_class in ('Simple', 'Complex', 'Highly technical'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hd_tickets_endorsed_unit_chk') then
    alter table public.hd_tickets add constraint hd_tickets_endorsed_unit_chk
      check (endorsed_unit is null or length(endorsed_unit) between 2 and 120);
  end if;
end $$;

alter table public.hd_account_requests add column if not exists employee_id text;
alter table public.hd_account_requests add column if not exists employee_id_masked text;
alter table public.hd_account_requests add column if not exists employment_status text;
alter table public.hd_account_requests add column if not exists head_name text;
alter table public.hd_account_requests add column if not exists head_approved_on date;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'hd_account_requests_employee_id_chk') then
    alter table public.hd_account_requests add constraint hd_account_requests_employee_id_chk
      check (employee_id is null or employee_id ~ '^[A-Z0-9-]{3,20}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hd_account_requests_employment_status_chk') then
    alter table public.hd_account_requests add constraint hd_account_requests_employment_status_chk
      check (employment_status is null or employment_status in
        ('Regular', 'Contractual', 'Job Order', 'Coterminous', 'Consultant', 'Others'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'hd_account_requests_head_name_chk') then
    alter table public.hd_account_requests add constraint hd_account_requests_head_name_chk
      check (head_name is null or length(btrim(head_name)) between 2 and 120);
  end if;
end $$;

create table if not exists public.hd_csm_responses (
  id bigint generated always as identity primary key,
  ticket_id bigint not null unique references public.hd_tickets (id),
  facility_id uuid not null references public.hd_facilities (id),
  respondent_id uuid references auth.users (id) default auth.uid(),  -- null = paper or phone form (seed only)
  sqd_time smallint not null check (sqd_time between 1 and 5),
  sqd_communication smallint not null check (sqd_communication between 1 and 5),
  sqd_courtesy smallint not null check (sqd_courtesy between 1 and 5),
  sqd_outcome smallint not null check (sqd_outcome between 1 and 5),
  comment text check (comment is null or length(comment) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists hd_csm_responses_created_idx on public.hd_csm_responses (created_at);

-- ---------------------------------------------------------------- constraint swaps
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.hd_tickets'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%channel%' and pg_get_constraintdef(oid) not like '%Facebook page%' loop
    execute format('alter table public.hd_tickets drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'hd_tickets_channel_chk') then
    alter table public.hd_tickets add constraint hd_tickets_channel_chk
      check (channel in ('Phone', 'Walk-in', 'Email', 'Portal', 'Site visit', 'Facebook page'));
  end if;
end $$;

do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.hd_account_requests'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%request_type%' and pg_get_constraintdef(oid) not like '%Edit information%' loop
    execute format('alter table public.hd_account_requests drop constraint %I', c.conname);
  end loop;
  perform set_config('hd.maintenance', 'on', true);
  update public.hd_account_requests set request_type = 'Add account' where request_type = 'New account';
  update public.hd_account_requests set request_type = 'Delete/disable account' where request_type = 'Deactivate';
  perform set_config('hd.maintenance', 'off', true);
  if not exists (select 1 from pg_constraint where conname = 'hd_account_requests_request_type_chk') then
    alter table public.hd_account_requests add constraint hd_account_requests_request_type_chk
      check (request_type in ('Add account', 'Edit information', 'Delete/disable account', 'Password reset'));
  end if;
  alter table public.hd_account_requests alter column request_type set default 'Add account';
end $$;

-- ---------------------------------------------------------------- helpers
create or replace function public.hd_arta_default(p_category text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_category = 'Installation' then 'Highly technical'
    when p_category in ('Sync and upload', 'Hardware and network', 'Training request') then 'Complex'
    else 'Simple' end
$$;

-- ---------------------------------------------------------------- ticket guard
create or replace function public.hd_tickets_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := public.hd_role();
  v_client boolean := auth.uid() is not null;
  v_resp int;
  v_res int;
begin
  if tg_op = 'INSERT' then
    if v_client then
      if v_role is null then raise exception 'No helpdesk access'; end if;
      new.created_at := now();
      new.first_response_at := null;
      new.solved_at := null;
      new.acknowledged_at := case when v_role in ('agent', 'supervisor') then now() end;
      new.endorsed_unit := null;
      new.endorsed_at := null;
      if new.status not in ('New', 'Open', 'Pending') then new.status := 'Open'; end if;
    end if;
    if v_role = 'facility' then
      new.facility_id := public.hd_facility();
      new.requester_id := auth.uid();
      new.requester_name := (select full_name from public.hd_profiles where id = auth.uid());
      new.channel := 'Portal';
      new.status := 'New';
      new.priority := 'Normal';
      new.assignee_id := null;
      new.faq_id := null;
    end if;
    if v_role = 'facility' or new.arta_class is null then
      new.arta_class := public.hd_arta_default(new.category);
    end if;
    new.updated_at := greatest(new.created_at, coalesce(new.updated_at, new.created_at));
  else
    if old.status = 'Closed' and v_client then
      raise exception 'Closed tickets cannot be changed. Open a follow-up ticket instead.';
    end if;
    new.id := old.id;
    new.requester_id := old.requester_id;
    if v_client then new.created_at := old.created_at; end if;
    new.arta_class := coalesce(new.arta_class, old.arta_class, public.hd_arta_default(new.category));
    if v_client then
      new.updated_at := now();
      if pg_trigger_depth() = 1 then
        -- a direct update from the app; the comment trigger (depth 2) may still set the first response
        new.first_response_at := old.first_response_at;
        new.solved_at := old.solved_at;
      end if;
      if v_role = 'facility' then new.arta_class := old.arta_class; end if;
      if old.acknowledged_at is not null or v_role is null or v_role not in ('agent', 'supervisor') then
        new.acknowledged_at := old.acknowledged_at;
      else
        new.acknowledged_at := now();
      end if;
      if old.endorsed_unit is null and new.endorsed_unit is not null then
        if new.status <> 'Closed' then raise exception 'Endorsing a ticket to another unit closes it'; end if;
        new.endorsed_unit := btrim(new.endorsed_unit);
        new.endorsed_at := now();
      else
        new.endorsed_unit := old.endorsed_unit;
        new.endorsed_at := old.endorsed_at;
      end if;
    end if;
    if new.status in ('Solved', 'Closed') and old.status not in ('Solved', 'Closed') then
      new.solved_at := case when v_client then now() else coalesce(new.solved_at, now()) end;
    elsif new.status in ('New', 'Open', 'Pending') then
      new.solved_at := null;
    end if;
  end if;

  if new.assignee_id is not null and not exists (
      select 1 from public.hd_profiles where id = new.assignee_id and role in ('agent', 'supervisor') and is_active) then
    raise exception 'Tickets can only be assigned to ICT support staff';
  end if;
  if new.status = 'New' and new.assignee_id is not null then
    new.status := 'Open';
  end if;

  select r, s into v_resp, v_res from (values
    ('Urgent', 1, 8), ('High', 4, 24), ('Normal', 8, 72), ('Low', 24, 120)) as t(p, r, s)
  where p = new.priority;
  new.first_response_due := new.created_at + make_interval(hours => v_resp);
  new.resolve_due := new.created_at + make_interval(hours => v_res);
  return new;
end $$;

-- ---------------------------------------------------------------- account request guard
create or replace function public.hd_account_requests_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := public.hd_role();
  v_client boolean := auth.uid() is not null;
  ok boolean := false;
  v_remarks text;
begin
  if tg_op = 'INSERT' then
    if v_role = 'facility' then
      new.facility_id := public.hd_facility();
      new.check_employment := false; new.check_head_approval := false; new.check_training := false;
      new.remarks := null;
    end if;
    if v_client then
      new.requested_by := auth.uid();
      new.status := 'Submitted';
      new.validated_by := null; new.validated_at := null; new.endorsed_at := null; new.issued_at := null;
      new.created_at := now();
      if not exists (select 1 from public.hd_facilities where id = new.facility_id and nhfr_code is not null) then
        raise exception 'Register the facility in NHFR first.';
      end if;
      new.employee_id := nullif(upper(btrim(new.employee_id)), '');
      if new.employee_id is null then raise exception 'Enter the applicant''s employee ID number'; end if;
      if new.employment_status is null then raise exception 'Choose the employment status'; end if;
      if coalesce(btrim(new.head_name), '') = '' or new.head_approved_on is null then
        raise exception 'Record the office head''s approval (name and date) before submitting';
      end if;
      if new.head_approved_on > (now() at time zone 'Asia/Manila')::date then
        raise exception 'The approval date cannot be in the future';
      end if;
    end if;
    new.updated_at := new.created_at;
    return new;
  end if;

  new.id := old.id;
  new.requested_by := old.requested_by;
  new.facility_id := old.facility_id;
  if not v_client then return new; end if;
  new.employee_id := old.employee_id;   -- written once, never changed from the app
  new.created_at := old.created_at;
  new.updated_at := now();
  if new.head_approved_on > (now() at time zone 'Asia/Manila')::date then
    raise exception 'The approval date cannot be in the future';
  end if;

  if old.status in ('Validated', 'Endorsed to KMITS', 'Issued') then
    new.system := old.system;
    new.request_type := old.request_type;
    new.employment_status := old.employment_status;
    new.head_name := old.head_name;
    new.head_approved_on := old.head_approved_on;
    new.check_employment := old.check_employment;
    new.check_head_approval := old.check_head_approval;
    new.check_training := old.check_training;
    new.validated_by := old.validated_by; new.validated_at := old.validated_at;
  end if;

  if new.status is distinct from old.status then
    ok := case
      when old.status = 'Submitted' and new.status in ('Validated', 'Returned') then true
      when old.status = 'Validated' and new.status = 'Endorsed to KMITS' and not public.hd_is_delegated(new.system) then true
      when old.status = 'Validated' and new.status = 'Issued' and public.hd_is_delegated(new.system) then true
      when old.status = 'Endorsed to KMITS' and new.status = 'Issued' then true
      when old.status = 'Returned' and new.status = 'Submitted' then true
      else false end;
    if not ok then
      raise exception 'A request cannot go from % to %', old.status, new.status;
    end if;
    if new.status = 'Validated' then
      if coalesce(btrim(new.head_name), '') = '' or new.head_approved_on is null then
        raise exception 'The office head''s approval comes before ICT validation';
      end if;
      if not (new.check_employment and new.check_head_approval and new.check_training) then
        raise exception 'Tick all three checks before validating';
      end if;
      new.validated_by := auth.uid();
      new.validated_at := now();
    elsif new.status = 'Returned' and coalesce(btrim(new.remarks), '') = '' then
      raise exception 'Say what is missing when returning a request';
    elsif new.status = 'Endorsed to KMITS' then
      new.endorsed_at := now();
    elsif new.status = 'Issued' then
      new.issued_at := now();
    elsif new.status = 'Submitted' then
      new.validated_by := null; new.validated_at := null;
    end if;
  else
    new.endorsed_at := old.endorsed_at; new.issued_at := old.issued_at;
    if old.status in ('Endorsed to KMITS', 'Issued') then
      v_remarks := new.remarks;
      new := old;
      new.remarks := v_remarks;
      new.updated_at := now();
    end if;
  end if;
  return new;
end $$;

-- Masked employee ID (last 3 characters). Trigger name sorts after hd_account_requests_guard, so it runs second.
create or replace function public.hd_account_requests_mask() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.employee_id_masked := case when new.employee_id is null then null else '****' || right(new.employee_id, 3) end;
  return new;
end $$;
create or replace trigger hd_account_requests_mask before insert or update on public.hd_account_requests
  for each row execute function public.hd_account_requests_mask();

-- ---------------------------------------------------------------- facilities, visits: NHFR first
create or replace function public.hd_facilities_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  new.nhfr_code := nullif(upper(btrim(new.nhfr_code)), '');
  if tg_op = 'UPDATE' and old.nhfr_code is not null and new.nhfr_code is null then
    raise exception 'An NHFR code cannot be removed';
  end if;
  if new.emr_status <> 'Not started' and new.nhfr_code is null
     and (tg_op = 'INSERT' or new.emr_status is distinct from old.emr_status) then
    raise exception 'Register the facility in NHFR first.';
  end if;
  return new;
end $$;
create or replace trigger hd_facilities_guard before insert or update on public.hd_facilities
  for each row execute function public.hd_facilities_guard();

create or replace function public.hd_visits_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.visit_type = 'Installation'
     and (tg_op = 'INSERT' or new.visit_type is distinct from old.visit_type or new.facility_id is distinct from old.facility_id)
     and not exists (select 1 from public.hd_facilities where id = new.facility_id and nhfr_code is not null) then
    raise exception 'Register the facility in NHFR first.';
  end if;
  return new;
end $$;
create or replace trigger hd_visits_guard before insert or update on public.hd_visits
  for each row execute function public.hd_visits_guard();

-- ---------------------------------------------------------------- CSM guard
create or replace function public.hd_csm_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t record;
begin
  if tg_op = 'UPDATE' then
    if auth.uid() is not null then raise exception 'A survey answer cannot be changed'; end if;
    return new;
  end if;
  select requester_id, facility_id, status into t from public.hd_tickets where id = new.ticket_id;
  if not found then raise exception 'Ticket not found'; end if;
  new.facility_id := t.facility_id;
  if auth.uid() is not null then
    if t.requester_id is distinct from auth.uid() or t.status not in ('Solved', 'Closed') then
      raise exception 'Only the requester can rate a ticket, once it is solved';
    end if;
    new.respondent_id := auth.uid();
    new.created_at := now();
  end if;
  return new;
end $$;
create or replace trigger hd_csm_guard before insert or update on public.hd_csm_responses
  for each row execute function public.hd_csm_guard();

-- ---------------------------------------------------------------- audit (the raw employee ID never reaches the log)
create or replace function public.hd_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_changes jsonb;
begin
  if current_setting('hd.maintenance', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    v_changes := null;
  else
    select jsonb_object_agg(n.key, jsonb_build_array(o.value, n.value)) into v_changes
      from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key not in ('updated_at', 'fts', 'views', 'employee_id');
    if v_changes is null then return new; end if;
  end if;
  insert into public.hd_audit_log (table_name, row_id, action, actor, changes, at)
  values (tg_table_name, to_jsonb(new) ->> 'id', lower(tg_op), auth.uid(), v_changes, now());
  return new;
end $$;
create or replace trigger hd_audit after insert or update on public.hd_csm_responses
  for each row execute function public.hd_audit();

-- ---------------------------------------------------------------- endorse to another unit (PACD)
create or replace function public.hd_ticket_endorse(p_id bigint, p_unit text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_unit text := btrim(coalesce(p_unit, ''));
begin
  if not public.hd_is_staff() then raise exception 'Only ICT support staff can endorse a ticket'; end if;
  if length(v_unit) not between 2 and 120 then raise exception 'Enter the unit name (2 to 120 characters)'; end if;
  if not exists (select 1 from public.hd_tickets where id = p_id and status <> 'Closed') then
    raise exception 'This ticket is closed or was not found';
  end if;
  insert into public.hd_ticket_comments (ticket_id, body, is_internal)
  values (p_id, format('Your request was endorsed to %s, the unit that handles it. They will contact you directly. This ticket is now closed; mention ticket #%s if you follow up.', v_unit, p_id), false);
  update public.hd_tickets set endorsed_unit = v_unit, status = 'Closed' where id = p_id;
end $$;
revoke execute on function public.hd_ticket_endorse(bigint, text) from public, anon;
grant execute on function public.hd_ticket_endorse(bigint, text) to authenticated;

-- ---------------------------------------------------------------- access rules
alter table public.hd_csm_responses enable row level security;
revoke all on public.hd_csm_responses from anon;
revoke update, delete, truncate on public.hd_csm_responses from authenticated;
grant select, insert on public.hd_csm_responses to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where policyname = 'hd_csm_read') then
    create policy hd_csm_read on public.hd_csm_responses for select to authenticated
      using (public.hd_is_staff() or respondent_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_csm_ins') then
    create policy hd_csm_ins on public.hd_csm_responses for insert to authenticated
      with check (respondent_id = auth.uid() and public.hd_role() = 'facility' and exists (
        select 1 from public.hd_tickets t where t.id = ticket_id and t.requester_id = auth.uid() and t.status in ('Solved', 'Closed')));
  end if;
end $$;

-- The full employee ID is write-only for clients: select is granted per column, without employee_id.
-- Any column added to hd_account_requests later must be added to this grant.
revoke select on public.hd_account_requests from authenticated;
grant select (id, facility_id, system, request_type, applicant_name, position, email, employee_id_masked,
              employment_status, check_employment, check_head_approval, check_training, head_name, head_approved_on,
              status, remarks, requested_by, validated_by, validated_at, endorsed_at, issued_at, created_at, updated_at)
  on public.hd_account_requests to authenticated;

-- ---------------------------------------------------------------- demo backfill (fictional values)
create or replace function public.hd_demo_backfill_doh() returns text
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_unit text;
  v_author uuid;
  n_nhfr int := 0; n_acc int := 0; n_arta int := 0; n_ack int := 0; n_fb int := 0; n_end int := 0; n_csm int := 0;
begin
  perform set_config('hd.maintenance', 'on', true);

  -- 1 NHFR codes (three facilities stay unregistered on purpose)
  -- Number only the uncoded rows, after the highest code in use, so a rerun never collides.
  update public.hd_facilities f set nhfr_code = 'NHFR-DEMO-' || lpad((s.base + s.rn * 37)::text, 5, '0')
    from (select id, row_number() over (order by code) as rn,
                 coalesce((select max(substr(nhfr_code, 11)::int) from public.hd_facilities where nhfr_code is not null), 10000) as base
            from public.hd_facilities
           where nhfr_code is null and code not in ('BEN-TUB-BHS', 'APA-PUD-RHU', 'BAG-LOA-HC')) s
   where f.id = s.id;
  get diagnostics n_nhfr = row_count;
  update public.hd_facilities set emr_status = 'Not started' where nhfr_code is null and emr_status <> 'Not started';
  update public.hd_visits set visit_type = 'Monitoring', purpose = 'Regular monitoring of system use',
         findings = 'Encoding is up to date. Sync runs daily.',
         actions_taken = 'Checked backups and reminded staff of the eFHSIS deadline.'
   where visit_type = 'Installation'
     and facility_id in (select id from public.hd_facilities where nhfr_code is null);

  -- 2 account requests: ICTARF fields
  update public.hd_account_requests
     set employment_status = (array['Regular', 'Regular', 'Regular', 'Regular', 'Contractual', 'Job Order', 'Job Order',
                                    'Coterminous', 'Consultant', 'Others'])[1 + (id % 10)::int]
   where employment_status is null;
  get diagnostics n_acc = row_count;
  update public.hd_account_requests set employee_id = 'DEMO-' || lpad(((id * 7919) % 100000)::text, 5, '0')
   where employee_id is null;
  update public.hd_account_requests
     set head_name = (array['Dr. Liza Ambrosio', 'Dr. Ramon Balangue', 'Dr. Celia Tindaan', 'Dr. Joel Ayson',
                            'Dr. Marife Gumabay', 'Dr. Arthur Dumalsin'])[1 + (id % 6)::int],
         head_approved_on = (created_at at time zone 'Asia/Manila')::date - (id % 3)::int
   where head_name is null and status <> 'Returned';
  if not exists (select 1 from public.hd_account_requests where request_type = 'Edit information') then
    update public.hd_account_requests set request_type = 'Edit information'
     where request_type = 'Add account' and id % 11 = 0;
  end if;

  -- 3 ARTA class
  update public.hd_tickets set arta_class = public.hd_arta_default(category) where arta_class is null;
  get diagnostics n_arta = row_count;

  -- 4 acknowledged
  update public.hd_tickets set acknowledged_at = case
      when channel in ('Phone', 'Walk-in', 'Site visit') then created_at
      else least(coalesce(first_response_at, now()), created_at + make_interval(mins => 5 + (id % 30)::int), now()) end
   where acknowledged_at is null and (status <> 'New' or first_response_at is not null);
  get diagnostics n_ack = row_count;

  -- 5 Facebook page channel
  if not exists (select 1 from public.hd_tickets where channel = 'Facebook page') then
    update public.hd_tickets set channel = 'Facebook page' where channel = 'Email' and requester_id is null and id % 3 = 0;
    get diagnostics n_fb = row_count;
  end if;

  -- 6 endorsed to another unit
  if not exists (select 1 from public.hd_tickets where endorsed_unit is not null) then
    for r in select id, assignee_id, solved_at, updated_at from public.hd_tickets
              where status = 'Closed' and category in ('Other', 'Hardware and network') and id % 5 = 0 loop
      v_unit := (array['Health Facility Development Unit', 'Procurement and Supply Unit', 'Records Section',
                       'Provincial DOH Office'])[1 + (r.id % 4)::int];
      v_author := coalesce(r.assignee_id,
                           (select id from public.hd_profiles where role in ('agent', 'supervisor') order by full_name limit 1));
      insert into public.hd_ticket_comments (ticket_id, author_id, body, is_internal, created_at)
      values (r.id, v_author,
              format('Your request was endorsed to %s, the unit that handles it. They will contact you directly. This ticket is now closed; mention ticket #%s if you follow up.', v_unit, r.id),
              false, coalesce(r.solved_at, r.updated_at) + interval '1 minute');
      update public.hd_tickets set endorsed_unit = v_unit, endorsed_at = coalesce(r.solved_at, r.updated_at) where id = r.id;
      n_end := n_end + 1;
    end loop;
  end if;

  -- 7 CSM answers (the latest solved ticket of each requester stays unrated so the demo can show the form)
  if not exists (select 1 from public.hd_csm_responses) then
    insert into public.hd_csm_responses (ticket_id, respondent_id, facility_id, sqd_time, sqd_communication, sqd_courtesy,
                                         sqd_outcome, comment, created_at)
    select t.id, t.requester_id, t.facility_id,
           (array[5, 5, 4, 5, 4, 3, 5, 4, 5, 2])[1 + ((t.id * 7 + 1) % 10)::int],
           (array[5, 5, 4, 5, 4, 3, 5, 4, 5, 2])[1 + ((t.id * 11 + 3) % 10)::int],
           (array[5, 5, 4, 5, 4, 3, 5, 4, 5, 2])[1 + ((t.id * 13 + 5) % 10)::int],
           (array[5, 5, 4, 5, 4, 3, 5, 4, 5, 2])[1 + ((t.id * 17 + 7) % 10)::int],
           case when t.id % 7 = 0 then (array['Fast and clear help, thank you.', 'The phone instructions were easy to follow.',
                                              'Took a while but the problem was fixed.', 'Please send the steps by email next time.'])[1 + ((t.id / 7) % 4)::int] end,
           least(t.solved_at + make_interval(hours => 2 + (t.id % 20)::int), now())
      from public.hd_tickets t
     where t.status in ('Solved', 'Closed') and t.solved_at is not null
       and (t.id % 3 = 0 or t.requester_id is not null)
       and not (t.requester_id is not null
                and t.id = (select max(x.id) from public.hd_tickets x where x.requester_id = t.requester_id and x.status = 'Solved'))
    on conflict (ticket_id) do nothing;
    get diagnostics n_csm = row_count;
  end if;

  perform set_config('hd.maintenance', 'off', true);
  return format('nhfr %s, accounts %s, arta %s, acknowledged %s, facebook %s, endorsed %s, csm %s',
                n_nhfr, n_acc, n_arta, n_ack, n_fb, n_end, n_csm);
end $$;
revoke execute on function public.hd_demo_backfill_doh() from public, anon, authenticated;

select public.hd_demo_backfill_doh();
alter table public.hd_tickets alter column arta_class set not null;

-- ---------------------------------------------------------------- nightly refresh: shift the new date columns too
create or replace function public.hd_demo_refresh() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_from date := (select shifted_to from public.hd_demo_state where id = 1);
  d int;
  m int;
  di interval;
  mi interval;
begin
  if v_from is null or v_today <= v_from then return 'nothing to do'; end if;
  d := v_today - v_from;
  m := (extract(year from v_today) * 12 + extract(month from v_today)) - (extract(year from v_from) * 12 + extract(month from v_from));
  di := make_interval(days => d);
  mi := make_interval(months => m);
  perform set_config('hd.maintenance', 'on', true);

  update public.hd_tickets set created_at = created_at + di, updated_at = updated_at + di,
         first_response_at = first_response_at + di, solved_at = solved_at + di,
         acknowledged_at = acknowledged_at + di, endorsed_at = endorsed_at + di
   where id is not null;
  update public.hd_ticket_comments set created_at = created_at + di where id is not null;
  update public.hd_visits set visit_date = visit_date + d, created_at = created_at + di where id is not null;
  update public.hd_account_requests set created_at = created_at + di, updated_at = updated_at + di,
         validated_at = validated_at + di, endorsed_at = endorsed_at + di, issued_at = issued_at + di,
         head_approved_on = head_approved_on + d
   where id is not null;
  update public.hd_csm_responses set created_at = created_at + di where id is not null;
  update public.hd_faqs set created_at = created_at + di, updated_at = updated_at + di where id is not null;
  update public.hd_facilities set readiness_updated_at = readiness_updated_at + di where readiness_updated_at is not null;
  update public.hd_audit_log set at = at + di where id is not null;

  if m > 0 then
    -- two steps so the unique (facility, period, form) and (period) keys never collide mid-update
    update public.hd_efhsis_submissions set period = period + interval '100 years' where id is not null;
    update public.hd_efhsis_submissions
       set period = (period - interval '100 years' + mi)::date,
           submitted_on = least((submitted_on + mi)::date, v_today)
     where id is not null;
    update public.hd_monthly_reports set period = period + interval '100 years' where id is not null;
    update public.hd_monthly_reports
       set period = (period - interval '100 years' + mi)::date,
           prepared_at = prepared_at + mi, approved_at = approved_at + mi, summary = null
     where id is not null;
  end if;

  update public.hd_demo_state set shifted_to = v_today where id = 1;
  return format('moved %s days, %s months', d, m);
end $$;
revoke execute on function public.hd_demo_refresh() from public, anon, authenticated;

notify pgrst, 'reload schema';
