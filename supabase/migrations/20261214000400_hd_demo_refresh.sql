-- Keep the demo current: every night the demo data moves forward in time, so tickets, visits and
-- eFHSIS months stay recent for whoever opens the demo later. Maintenance runs (no signed-in user)
-- may move created_at; the audit log skips them. Idempotent. No DROP or DELETE.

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
    new.updated_at := greatest(new.created_at, coalesce(new.updated_at, new.created_at));
  else
    if old.status = 'Closed' and v_client then
      raise exception 'Closed tickets cannot be changed. Open a follow-up ticket instead.';
    end if;
    new.id := old.id;
    new.requester_id := old.requester_id;
    if v_client then new.created_at := old.created_at; end if;
    if v_client then
      new.updated_at := now();
      if pg_trigger_depth() = 1 then
        -- a direct update from the app; the comment trigger (depth 2) may still set the first response
        new.first_response_at := old.first_response_at;
        new.solved_at := old.solved_at;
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
    end if;
    new.updated_at := new.created_at;
    return new;
  end if;

  new.id := old.id;
  new.requested_by := old.requested_by;
  new.facility_id := old.facility_id;
  if not v_client then return new; end if;
  new.created_at := old.created_at;
  new.updated_at := now();

  if old.status in ('Validated', 'Endorsed to KMITS', 'Issued') then
    new.system := old.system;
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
     where n.value is distinct from o.value and n.key not in ('updated_at', 'fts', 'views');
    if v_changes is null then return new; end if;
  end if;
  insert into public.hd_audit_log (table_name, row_id, action, actor, changes, at)
  values (tg_table_name, to_jsonb(new) ->> 'id', lower(tg_op), auth.uid(), v_changes, now());
  return new;
end $$;

create table if not exists public.hd_demo_state (
  id int primary key check (id = 1),
  shifted_to date not null
);
alter table public.hd_demo_state enable row level security;
revoke all on public.hd_demo_state from anon, authenticated;
insert into public.hd_demo_state (id, shifted_to) values (1, date '2026-12-14') on conflict (id) do nothing;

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
         first_response_at = first_response_at + di, solved_at = solved_at + di
   where id is not null;
  update public.hd_ticket_comments set created_at = created_at + di where id is not null;
  update public.hd_visits set visit_date = visit_date + d, created_at = created_at + di where id is not null;
  update public.hd_account_requests set created_at = created_at + di, updated_at = updated_at + di,
         validated_at = validated_at + di, endorsed_at = endorsed_at + di, issued_at = issued_at + di
   where id is not null;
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

do $$
begin
  perform cron.schedule('hd-demo-refresh', '5 16 * * *', 'select public.hd_demo_refresh()');  -- 00:05 Manila
end $$;
