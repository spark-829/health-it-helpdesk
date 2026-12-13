-- Health IT Helpdesk demo: schema, access rules (RLS), guard and audit triggers.
-- Lives in the shared Supabase project next to the RMS (rms_) tables; every object here is prefixed hd_.
-- Idempotent: safe to run more than once. No DROP or DELETE.
-- Demo only: fictional facilities, people and numbers. No patient data is stored anywhere.

-- ---------------------------------------------------------------- tables
create table if not exists public.hd_facilities (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type text not null check (type in ('RHU', 'Health Center', 'BHS', 'Hospital')),
  province text not null,
  municipality text not null,
  systems text[] not null default '{}',            -- e.g. {iClinicSys,eFHSIS} or {iHOMIS,eFHSIS}
  emr_status text not null default 'Not started'
    check (emr_status in ('Not started', 'Installed', 'Trained', 'Live')),
  readiness jsonb not null default '{}'::jsonb,     -- iHOMIS readiness checklist, hospitals only: {item_key: true/false}
  readiness_updated_at timestamptz,
  contact_person text,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.hd_profiles (
  id uuid primary key references auth.users (id),
  full_name text not null,
  title text,
  role text not null check (role in ('agent', 'supervisor', 'facility')),
  facility_id uuid references public.hd_facilities (id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (role <> 'facility' or facility_id is not null)
);

create table if not exists public.hd_faqs (
  id bigint generated always as identity primary key,
  question text not null check (length(question) between 5 and 300),
  answer text not null check (length(answer) between 5 and 8000),
  system text not null check (system in ('iClinicSys', 'iHOMIS', 'eFHSIS', 'Network', 'Hardware', 'Other')),
  is_published boolean not null default true,
  views integer not null default 0,
  source_ticket_id bigint,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (to_tsvector('english', question || ' ' || answer)) stored
);

create table if not exists public.hd_tickets (
  id bigint generated always as identity (start with 1001) primary key,
  facility_id uuid not null references public.hd_facilities (id),
  requester_id uuid references auth.users (id),
  requester_name text not null check (length(requester_name) between 2 and 120),
  channel text not null default 'Phone' check (channel in ('Phone', 'Walk-in', 'Email', 'Portal', 'Site visit')),
  system text not null check (system in ('iClinicSys', 'iHOMIS', 'eFHSIS', 'Network', 'Hardware', 'Other')),
  category text not null check (category in ('Login and account', 'Data entry', 'Sync and upload', 'Installation',
                                              'Report generation', 'Hardware and network', 'Training request', 'Other')),
  subject text not null check (length(subject) between 5 and 200),
  description text not null check (length(description) between 5 and 8000),
  priority text not null default 'Normal' check (priority in ('Low', 'Normal', 'High', 'Urgent')),
  status text not null default 'New' check (status in ('New', 'Open', 'Pending', 'Solved', 'Closed')),
  assignee_id uuid references auth.users (id),
  faq_id bigint references public.hd_faqs (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  first_response_due timestamptz,
  resolve_due timestamptz,
  first_response_at timestamptz,
  solved_at timestamptz
);
create index if not exists hd_tickets_status_idx on public.hd_tickets (status);
create index if not exists hd_tickets_facility_idx on public.hd_tickets (facility_id);
create index if not exists hd_tickets_created_idx on public.hd_tickets (created_at);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'hd_faqs_source_ticket_fk') then
    alter table public.hd_faqs add constraint hd_faqs_source_ticket_fk
      foreign key (source_ticket_id) references public.hd_tickets (id);
  end if;
end $$;

create table if not exists public.hd_ticket_comments (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.hd_tickets (id),
  author_id uuid not null references auth.users (id) default auth.uid(),
  body text not null check (length(body) between 1 and 8000),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists hd_ticket_comments_ticket_idx on public.hd_ticket_comments (ticket_id);

create table if not exists public.hd_visits (
  id bigint generated always as identity primary key,
  facility_id uuid not null references public.hd_facilities (id),
  visit_date date not null,
  visit_type text not null check (visit_type in ('Installation', 'Training', 'Troubleshooting', 'Monitoring', 'Readiness assessment')),
  systems text[] not null default '{}',
  purpose text not null check (length(purpose) between 3 and 500),
  findings text,
  actions_taken text,
  persons_trained integer not null default 0 check (persons_trained between 0 and 500),
  ticket_id bigint references public.hd_tickets (id),
  staff_id uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists hd_visits_date_idx on public.hd_visits (visit_date);

create table if not exists public.hd_account_requests (
  id bigint generated always as identity primary key,
  facility_id uuid not null references public.hd_facilities (id),
  system text not null check (system in ('iClinicSys', 'iHOMIS', 'eFHSIS')),
  request_type text not null default 'New account' check (request_type in ('New account', 'Password reset', 'Deactivate')),
  applicant_name text not null check (length(applicant_name) between 2 and 120),
  position text not null check (length(position) between 2 and 120),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  check_employment boolean not null default false,   -- appointment / employment verified
  check_head_approval boolean not null default false, -- signed by the facility head
  check_training boolean not null default false,     -- finished the system orientation
  status text not null default 'Submitted'
    check (status in ('Submitted', 'Validated', 'Endorsed to KMITS', 'Issued', 'Returned')),
  remarks text,
  requested_by uuid references auth.users (id) default auth.uid(),
  validated_by uuid references auth.users (id),
  validated_at timestamptz,
  endorsed_at timestamptz,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hd_account_requests_status_idx on public.hd_account_requests (status);

create table if not exists public.hd_efhsis_submissions (
  id bigint generated always as identity primary key,
  facility_id uuid not null references public.hd_facilities (id),
  period date not null check (extract(day from period) = 1),  -- first day of the reported month
  form text not null check (form in ('M1', 'M2')),
  submitted_on date not null,
  remarks text,
  recorded_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (facility_id, period, form)
);

create table if not exists public.hd_monthly_reports (
  id bigint generated always as identity primary key,
  period date not null unique check (extract(day from period) = 1),
  status text not null default 'Draft' check (status in ('Draft', 'For approval', 'Approved')),
  summary jsonb,                 -- figures frozen when sent for approval
  remarks text,
  prepared_by uuid references auth.users (id) default auth.uid(),
  prepared_at timestamptz not null default now(),
  approved_by uuid references auth.users (id),
  approved_at timestamptz
);

create table if not exists public.hd_audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id text not null,
  action text not null,
  actor uuid,
  changes jsonb,
  at timestamptz not null default now()
);
create index if not exists hd_audit_log_row_idx on public.hd_audit_log (table_name, row_id);

-- ---------------------------------------------------------------- helpers
create or replace function public.hd_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.hd_profiles where id = auth.uid() and is_active
$$;

create or replace function public.hd_facility() returns uuid
language sql stable security definer set search_path = '' as $$
  select facility_id from public.hd_profiles where id = auth.uid() and is_active
$$;

create or replace function public.hd_is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('agent', 'supervisor') from public.hd_profiles where id = auth.uid() and is_active), false)
$$;

-- Demo assumption: eFHSIS accounts are issued by the region (delegated); iClinicSys and iHOMIS go to KMITS.
create or replace function public.hd_is_delegated(p_system text) returns boolean
language sql immutable set search_path = '' as $$
  select p_system = 'eFHSIS'
$$;

-- ---------------------------------------------------------------- ticket guard
create or replace function public.hd_tickets_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := public.hd_role();
  v_resp int;
  v_res int;
begin
  if tg_op = 'INSERT' then
    if v_role is null and auth.uid() is not null then
      raise exception 'No helpdesk access';
    end if;
    if v_role = 'facility' then
      new.facility_id := public.hd_facility();
      new.requester_id := auth.uid();
      new.requester_name := (select full_name from public.hd_profiles where id = auth.uid());
      new.channel := 'Portal';
      new.status := 'New';
      new.assignee_id := null;
      new.first_response_at := null;
      new.solved_at := null;
      new.created_at := now();
    end if;
    new.updated_at := greatest(new.created_at, coalesce(new.updated_at, new.created_at));
  else
    if old.status = 'Closed' and v_role is not null then
      raise exception 'Closed tickets cannot be changed. Open a follow-up ticket instead.';
    end if;
    new.id := old.id;
    new.created_at := old.created_at;
    new.requester_id := old.requester_id;
    if auth.uid() is not null then new.updated_at := now(); end if;
    if new.status = 'Solved' and old.status <> 'Solved' and new.solved_at is null then
      new.solved_at := now();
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

  -- SLA targets in hours: first response / resolution
  select r, s into v_resp, v_res from (values
    ('Urgent', 1, 8), ('High', 4, 24), ('Normal', 8, 72), ('Low', 24, 120)) as t(p, r, s)
  where p = new.priority;
  new.first_response_due := new.created_at + make_interval(hours => v_resp);
  new.resolve_due := new.created_at + make_interval(hours => v_res);
  return new;
end $$;

create or replace trigger hd_tickets_guard before insert or update on public.hd_tickets
  for each row execute function public.hd_tickets_guard();

-- After a comment: first response time, reopen on requester reply
create or replace function public.hd_comment_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_staff boolean := exists (select 1 from public.hd_profiles where id = new.author_id and role in ('agent', 'supervisor'));
begin
  if v_staff and not new.is_internal then
    update public.hd_tickets
       set first_response_at = coalesce(first_response_at, new.created_at),
           status = case when status = 'New' then 'Open' else status end,
           updated_at = new.created_at
     where id = new.ticket_id and status <> 'Closed';
  elsif not v_staff then
    update public.hd_tickets
       set status = case when status in ('Pending', 'Solved') then 'Open' else status end,
           updated_at = new.created_at
     where id = new.ticket_id and status <> 'Closed';
  else
    update public.hd_tickets set updated_at = new.created_at where id = new.ticket_id and status <> 'Closed';
  end if;
  return new;
end $$;

create or replace trigger hd_comment_after after insert on public.hd_ticket_comments
  for each row execute function public.hd_comment_after();

create or replace function public.hd_comment_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.author_id := auth.uid();
    new.created_at := now();
    if public.hd_role() = 'facility' then new.is_internal := false; end if;
  end if;
  if auth.uid() is not null and exists (select 1 from public.hd_tickets where id = new.ticket_id and status = 'Closed') then
    raise exception 'This ticket is closed. Open a follow-up ticket instead.';
  end if;
  return new;
end $$;

create or replace trigger hd_comment_guard before insert on public.hd_ticket_comments
  for each row execute function public.hd_comment_guard();

-- ---------------------------------------------------------------- account request guard
create or replace function public.hd_account_requests_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := public.hd_role();
  ok boolean := false;
begin
  if tg_op = 'INSERT' then
    if v_role = 'facility' then
      new.facility_id := public.hd_facility();
    end if;
    if auth.uid() is not null then
      new.requested_by := auth.uid();
      new.status := 'Submitted';
      new.validated_by := null; new.validated_at := null; new.endorsed_at := null; new.issued_at := null;
      new.created_at := now();
    end if;
    new.updated_at := new.created_at;
    return new;
  end if;

  new.id := old.id;
  new.created_at := old.created_at;
  new.requested_by := old.requested_by;
  new.facility_id := old.facility_id;
  if auth.uid() is not null then new.updated_at := now(); end if;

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
      if not (new.check_employment and new.check_head_approval and new.check_training) then
        raise exception 'Tick all three checks before validating';
      end if;
      new.validated_by := coalesce(auth.uid(), new.validated_by);
      new.validated_at := coalesce(new.validated_at, now());
    elsif new.status = 'Returned' and coalesce(btrim(new.remarks), '') = '' then
      raise exception 'Say what is missing when returning a request';
    elsif new.status = 'Endorsed to KMITS' then
      new.endorsed_at := coalesce(new.endorsed_at, now());
    elsif new.status = 'Issued' then
      new.issued_at := coalesce(new.issued_at, now());
    elsif new.status = 'Submitted' then
      new.validated_by := null; new.validated_at := null;
    end if;
  elsif old.status in ('Endorsed to KMITS', 'Issued') and auth.uid() is not null then
    -- once endorsed, only remarks may change
    declare v_remarks text := new.remarks;
    begin
      new := old;
      new.remarks := v_remarks;
      new.updated_at := now();
    end;
  end if;
  return new;
end $$;

create or replace trigger hd_account_requests_guard before insert or update on public.hd_account_requests
  for each row execute function public.hd_account_requests_guard();

-- ---------------------------------------------------------------- monthly report guard
create or replace function public.hd_monthly_reports_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := public.hd_role();
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.status := 'Draft'; new.prepared_by := auth.uid(); new.prepared_at := now();
      new.approved_by := null; new.approved_at := null;
    end if;
    return new;
  end if;
  if old.status = 'Approved' and auth.uid() is not null then
    raise exception 'An approved report cannot be changed';
  end if;
  new.id := old.id; new.period := old.period;
  if new.status is distinct from old.status then
    if old.status = 'Draft' and new.status = 'For approval' then
      new.prepared_by := coalesce(auth.uid(), new.prepared_by); new.prepared_at := now();
    elsif old.status = 'For approval' and new.status = 'Approved' then
      if v_role is distinct from 'supervisor' and auth.uid() is not null then
        raise exception 'Only the unit head can approve a report';
      end if;
      new.approved_by := coalesce(auth.uid(), new.approved_by); new.approved_at := now();
    elsif old.status = 'For approval' and new.status = 'Draft' then
      if v_role is distinct from 'supervisor' and auth.uid() is not null then
        raise exception 'Only the unit head can return a report';
      end if;
    else
      raise exception 'A report cannot go from % to %', old.status, new.status;
    end if;
  end if;
  return new;
end $$;

create or replace trigger hd_monthly_reports_guard before insert or update on public.hd_monthly_reports
  for each row execute function public.hd_monthly_reports_guard();

create or replace function public.hd_touch_updated() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create or replace trigger hd_faqs_touch before update on public.hd_faqs
  for each row execute function public.hd_touch_updated();

-- ---------------------------------------------------------------- audit
create or replace function public.hd_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_changes jsonb;
begin
  if tg_op = 'INSERT' then
    v_changes := null;
  else
    select jsonb_object_agg(n.key, jsonb_build_array(o.value, n.value)) into v_changes
      from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key not in ('updated_at', 'fts', 'views');
    if v_changes is null then return new; end if;
  end if;
  insert into public.hd_audit_log (table_name, row_id, action, actor, changes, at)
  values (tg_table_name, to_jsonb(new) ->> 'id', lower(tg_op), auth.uid(), v_changes, now());
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['hd_facilities', 'hd_profiles', 'hd_faqs', 'hd_tickets', 'hd_visits',
                           'hd_account_requests', 'hd_efhsis_submissions', 'hd_monthly_reports'] loop
    execute format('create or replace trigger hd_audit after insert or update on public.%I for each row execute function public.hd_audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- FAQ view counter
create or replace function public.hd_faq_viewed(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  update public.hd_faqs set views = views + 1
   where id = p_id and is_published and public.hd_role() is not null
$$;

-- ---------------------------------------------------------------- access rules
do $$
declare t text;
begin
  foreach t in array array['hd_facilities', 'hd_profiles', 'hd_faqs', 'hd_tickets', 'hd_ticket_comments', 'hd_visits',
                           'hd_account_requests', 'hd_efhsis_submissions', 'hd_monthly_reports', 'hd_audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke delete, truncate on public.%I from authenticated', t);
  end loop;
end $$;
revoke insert, update on public.hd_audit_log from authenticated;
revoke insert, update on public.hd_profiles from authenticated;
revoke execute on function public.hd_faq_viewed(bigint) from anon, public;
grant execute on function public.hd_faq_viewed(bigint) to authenticated;

do $$
begin
  -- facilities: everyone in the helpdesk reads; staff edit
  if not exists (select 1 from pg_policies where policyname = 'hd_facilities_read') then
    create policy hd_facilities_read on public.hd_facilities for select to authenticated using (public.hd_role() is not null);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_facilities_staff_ins') then
    create policy hd_facilities_staff_ins on public.hd_facilities for insert to authenticated with check (public.hd_is_staff());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_facilities_staff_upd') then
    create policy hd_facilities_staff_upd on public.hd_facilities for update to authenticated
      using (public.hd_is_staff()) with check (public.hd_is_staff());
  end if;

  -- profiles: own row, staff names (for "assigned to"), staff see everyone
  if not exists (select 1 from pg_policies where policyname = 'hd_profiles_read') then
    create policy hd_profiles_read on public.hd_profiles for select to authenticated
      using (id = auth.uid() or public.hd_is_staff() or (public.hd_role() is not null and role in ('agent', 'supervisor')));
  end if;

  -- FAQ
  if not exists (select 1 from pg_policies where policyname = 'hd_faqs_read') then
    create policy hd_faqs_read on public.hd_faqs for select to authenticated
      using (public.hd_is_staff() or (is_published and public.hd_role() is not null));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_faqs_staff_ins') then
    create policy hd_faqs_staff_ins on public.hd_faqs for insert to authenticated with check (public.hd_is_staff());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_faqs_staff_upd') then
    create policy hd_faqs_staff_upd on public.hd_faqs for update to authenticated
      using (public.hd_is_staff()) with check (public.hd_is_staff());
  end if;

  -- tickets
  if not exists (select 1 from pg_policies where policyname = 'hd_tickets_read') then
    create policy hd_tickets_read on public.hd_tickets for select to authenticated
      using (public.hd_is_staff() or (public.hd_role() = 'facility' and facility_id = public.hd_facility()));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_tickets_ins') then
    create policy hd_tickets_ins on public.hd_tickets for insert to authenticated
      with check (public.hd_is_staff() or (public.hd_role() = 'facility' and facility_id = public.hd_facility()));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_tickets_staff_upd') then
    create policy hd_tickets_staff_upd on public.hd_tickets for update to authenticated
      using (public.hd_is_staff()) with check (public.hd_is_staff());
  end if;

  -- comments: requesters never see internal notes
  if not exists (select 1 from pg_policies where policyname = 'hd_comments_read') then
    create policy hd_comments_read on public.hd_ticket_comments for select to authenticated
      using (public.hd_is_staff() or (public.hd_role() = 'facility' and not is_internal and exists (
        select 1 from public.hd_tickets t where t.id = ticket_id and t.facility_id = public.hd_facility())));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_comments_ins') then
    create policy hd_comments_ins on public.hd_ticket_comments for insert to authenticated
      with check (author_id = auth.uid() and (public.hd_is_staff() or (public.hd_role() = 'facility' and not is_internal and exists (
        select 1 from public.hd_tickets t where t.id = ticket_id and t.facility_id = public.hd_facility()))));
  end if;

  -- visits
  if not exists (select 1 from pg_policies where policyname = 'hd_visits_read') then
    create policy hd_visits_read on public.hd_visits for select to authenticated
      using (public.hd_is_staff() or (public.hd_role() = 'facility' and facility_id = public.hd_facility()));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_visits_staff_ins') then
    create policy hd_visits_staff_ins on public.hd_visits for insert to authenticated with check (public.hd_is_staff());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_visits_staff_upd') then
    create policy hd_visits_staff_upd on public.hd_visits for update to authenticated
      using (public.hd_is_staff()) with check (public.hd_is_staff());
  end if;

  -- account requests
  if not exists (select 1 from pg_policies where policyname = 'hd_accounts_read') then
    create policy hd_accounts_read on public.hd_account_requests for select to authenticated
      using (public.hd_is_staff() or (public.hd_role() = 'facility' and facility_id = public.hd_facility()));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_accounts_ins') then
    create policy hd_accounts_ins on public.hd_account_requests for insert to authenticated
      with check (public.hd_is_staff() or (public.hd_role() = 'facility' and facility_id = public.hd_facility()));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_accounts_staff_upd') then
    create policy hd_accounts_staff_upd on public.hd_account_requests for update to authenticated
      using (public.hd_is_staff()) with check (public.hd_is_staff());
  end if;

  -- eFHSIS submissions
  if not exists (select 1 from pg_policies where policyname = 'hd_efhsis_read') then
    create policy hd_efhsis_read on public.hd_efhsis_submissions for select to authenticated
      using (public.hd_is_staff() or (public.hd_role() = 'facility' and facility_id = public.hd_facility()));
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_efhsis_staff_ins') then
    create policy hd_efhsis_staff_ins on public.hd_efhsis_submissions for insert to authenticated with check (public.hd_is_staff());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_efhsis_staff_upd') then
    create policy hd_efhsis_staff_upd on public.hd_efhsis_submissions for update to authenticated
      using (public.hd_is_staff()) with check (public.hd_is_staff());
  end if;

  -- monthly reports: staff only
  if not exists (select 1 from pg_policies where policyname = 'hd_reports_read') then
    create policy hd_reports_read on public.hd_monthly_reports for select to authenticated using (public.hd_is_staff());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_reports_ins') then
    create policy hd_reports_ins on public.hd_monthly_reports for insert to authenticated with check (public.hd_is_staff());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'hd_reports_upd') then
    create policy hd_reports_upd on public.hd_monthly_reports for update to authenticated
      using (public.hd_is_staff()) with check (public.hd_is_staff());
  end if;

  -- audit log: staff read only
  if not exists (select 1 from pg_policies where policyname = 'hd_audit_read') then
    create policy hd_audit_read on public.hd_audit_log for select to authenticated using (public.hd_is_staff());
  end if;
end $$;
