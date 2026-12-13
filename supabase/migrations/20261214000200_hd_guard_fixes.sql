-- Review fixes (2026-12-14): tighter guards so the figures in the approved monthly report cannot be faked.
-- Idempotent. No DROP or DELETE. Maintenance runs with no signed-in user (auth.uid() is null) skip the client checks.

-- Tickets: clients cannot write SLA timestamps; facility users cannot pick priority or link FAQs.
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
    new.created_at := old.created_at;
    new.requester_id := old.requester_id;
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

-- Account requests: facility users cannot pre-tick the checks; validated requests keep their system and checks.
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
  new.created_at := old.created_at;
  new.requested_by := old.requested_by;
  new.facility_id := old.facility_id;
  if not v_client then return new; end if;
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

-- Monthly reports: figures freeze when sent for approval; approval fields only change with the status.
create or replace function public.hd_monthly_reports_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := public.hd_role();
  v_client boolean := auth.uid() is not null;
begin
  if tg_op = 'INSERT' then
    if v_client then
      new.status := 'Draft'; new.prepared_by := auth.uid(); new.prepared_at := now();
      new.approved_by := null; new.approved_at := null; new.summary := null;
    end if;
    return new;
  end if;
  if not v_client then return new; end if;
  if old.status = 'Approved' then
    raise exception 'An approved report cannot be changed';
  end if;
  new.id := old.id; new.period := old.period;
  new.prepared_by := old.prepared_by; new.prepared_at := old.prepared_at;
  new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  if old.status = 'For approval' then
    new.summary := old.summary;
  end if;
  if new.status is distinct from old.status then
    if old.status = 'Draft' and new.status = 'For approval' then
      if new.summary is null then raise exception 'The report figures are missing'; end if;
      new.prepared_by := auth.uid(); new.prepared_at := now();
    elsif old.status = 'For approval' and new.status = 'Approved' then
      if v_role is distinct from 'supervisor' then raise exception 'Only the unit head can approve a report'; end if;
      new.approved_by := auth.uid(); new.approved_at := now();
    elsif old.status = 'For approval' and new.status = 'Draft' then
      if v_role is distinct from 'supervisor' then raise exception 'Only the unit head can return a report'; end if;
      new.summary := null;
    else
      raise exception 'A report cannot go from % to %', old.status, new.status;
    end if;
  end if;
  return new;
end $$;

-- FAQ: views do not count as an edit
create or replace function public.hd_touch_updated() returns trigger
language plpgsql set search_path = '' as $$
begin
  if to_jsonb(new) - 'views' - 'updated_at' - 'fts' is distinct from to_jsonb(old) - 'views' - 'updated_at' - 'fts' then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end $$;

-- Facility users see only their own facility (contact details of others stay with staff)
alter policy hd_facilities_read on public.hd_facilities
  using (public.hd_is_staff() or id = public.hd_facility());

-- Seed data corrections
update public.hd_account_requests set status = 'Validated', endorsed_at = null
 where system = 'eFHSIS' and status = 'Endorsed to KMITS';
update public.hd_account_requests set check_head_approval = false
 where status = 'Returned' and check_head_approval;
