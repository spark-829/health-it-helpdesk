-- Suggested FAQ answers ranked by relevance (any word matches), and auto-assign on first staff reply (like Zendesk).
-- Idempotent. No DROP or DELETE.

create or replace function public.hd_faq_suggest(p_q text) returns table (id bigint, question text, answer text, system text)
language sql stable security invoker set search_path = '' as $$
  with q as (select nullif(replace(websearch_to_tsquery('english', left(coalesce(p_q, ''), 200))::text, ' & ', ' | '), '')::tsquery as tq)
  select f.id, f.question, f.answer, f.system
    from public.hd_faqs f, q
   where q.tq is not null and f.is_published and f.fts @@ q.tq
   order by ts_rank(f.fts, q.tq) desc, f.views desc
   limit 4
$$;
revoke execute on function public.hd_faq_suggest(text) from anon, public;
grant execute on function public.hd_faq_suggest(text) to authenticated;

create or replace function public.hd_comment_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_staff boolean := exists (select 1 from public.hd_profiles where id = new.author_id and role in ('agent', 'supervisor'));
begin
  if v_staff and not new.is_internal then
    update public.hd_tickets
       set first_response_at = coalesce(first_response_at, new.created_at),
           assignee_id = coalesce(assignee_id, new.author_id),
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
