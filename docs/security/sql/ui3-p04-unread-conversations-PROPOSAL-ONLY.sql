-- P04-02 proposal only. Never apply automatically.
begin;
create or replace function public.rotevo_workflow_unread_conversations()
returns table(project_id uuid,resource_type text,resource_id text,unread_count bigint)
language sql stable security definer set search_path='' as $$
 select e.project_id, case when e.metadata->>'actionId' is not null then 'assignment' else e.resource_type end,
 coalesce(e.metadata->>'actionId',e.resource_id), count(*)
 from rotevo_workflow.user_notifications n
 join rotevo_workflow.operational_events e on e.id=n.event_id
 where auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')<>'true'
 and n.recipient_user_id=auth.uid() and n.read_at is null and e.event_type='message_sent'
 and rotevo_workflow.can_view_event_v2(auth.uid(),e.id)
 group by 1,2,3;
$$;
create or replace function public.rotevo_workflow_read_conversation(p_project_id uuid,p_resource_type text,p_resource_id text,p_message_ids uuid[])
returns bigint language plpgsql security definer set search_path='' as $$
declare affected bigint;
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true' then raise exception 'Access denied' using errcode='42501'; end if;
 if p_resource_type not in ('task','content','assignment') or coalesce(cardinality(p_message_ids),0) not between 1 and 100 then raise exception 'Invalid input' using errcode='22023'; end if;
 update rotevo_workflow.user_notifications n set read_at=pg_catalog.clock_timestamp()
 from rotevo_workflow.operational_events e
 where n.event_id=e.id and n.recipient_user_id=auth.uid() and n.read_at is null
 and e.event_type='message_sent' and e.project_id=p_project_id
 and (case when e.metadata->>'actionId' is not null then 'assignment' else e.resource_type end)=p_resource_type
 and coalesce(e.metadata->>'actionId',e.resource_id)=p_resource_id
 and e.source_message_id=any(p_message_ids) and rotevo_workflow.can_view_event_v2(auth.uid(),e.id);
 get diagnostics affected=row_count; return affected;
end; $$;
revoke all on function public.rotevo_workflow_unread_conversations() from public,anon;
revoke all on function public.rotevo_workflow_read_conversation(uuid,text,text,uuid[]) from public,anon;
grant execute on function public.rotevo_workflow_unread_conversations() to authenticated;
grant execute on function public.rotevo_workflow_read_conversation(uuid,text,text,uuid[]) to authenticated;
commit;
