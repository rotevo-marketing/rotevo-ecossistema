-- P04-04 proposal only. No production application or backfill.
-- Mentions classify existing recipient notifications, never broaden their audience.
begin;
create or replace function public.rotevo_workflow_mention_candidates(p_project_id uuid,p_resource_type text,p_resource_id text)
returns table(user_id uuid,display_name text)
language sql stable security definer set search_path='' as $fn$
 select distinct p.id, coalesce(nullif(btrim(pref.display_name),''),nullif(btrim(p.full_name),''),case when p.role='client' then 'Cliente' else 'Equipe Rotevo' end)
 from rotevo_workflow.operational_events e
 join rotevo_workflow.user_notifications n on n.event_id=e.id
 join public.profiles p on p.id=n.recipient_user_id
 left join public.user_preferences pref on pref.user_id=p.id
 where auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')<>'true'
 and p_resource_type in ('task','content','assignment')
 and e.project_id=p_project_id and e.event_type='message_sent'
 and (case when e.metadata->>'actionId' is not null then 'assignment' else e.resource_type end)=p_resource_type
 and coalesce(e.metadata->>'actionId',e.resource_id)=p_resource_id
 and p.id<>auth.uid() and rotevo_workflow.can_view_event_v2(auth.uid(),e.id)
 and rotevo_workflow.can_view_event_v2(p.id,e.id)
 order by 2,1 limit 100;
$fn$;
create or replace function public.rotevo_workflow_list_notifications_p04(p_limit integer default 30,p_unread_only boolean default false)
returns table(notification_id uuid,event_id uuid,project_id uuid,project_title text,resource_id text,resource_version text,event_type text,event_phase text,action_id text,occurred_at timestamptz,read_at timestamptz,is_mention boolean,is_assigned_to_me boolean)
language sql stable security definer set search_path='' as $fn$
 select v.notification_id,v.event_id,v.project_id,v.project_title,v.resource_id,v.resource_version,v.event_type,v.event_phase,v.action_id,v.occurred_at,v.read_at,
 coalesce(v.event_type='message_sent' and strpos(m.body,'@{'||auth.uid()::text||'}')>0,false),
 exists(select 1 from rotevo_workflow.client_action_assignments a where a.id::text=v.action_id and a.project_id=v.project_id and a.status<>'cancelled' and (a.client_user_id=auth.uid() or coalesce(a.internal_owner_user_id,a.created_by)=auth.uid()))
 from public.rotevo_workflow_list_notifications_v2(p_limit,p_unread_only) v
 join rotevo_workflow.operational_events e on e.id=v.event_id
 left join public.rotevo_collaboration_messages m on m.id=e.source_message_id and m.author_user_id=e.actor_user_id
 where auth.uid() is not null and rotevo_workflow.can_view_event_v2(auth.uid(),e.id)
 order by v.occurred_at desc,v.event_id desc;
$fn$;
revoke all on function public.rotevo_workflow_mention_candidates(uuid,text,text) from public,anon;
revoke all on function public.rotevo_workflow_list_notifications_p04(integer,boolean) from public,anon;
grant execute on function public.rotevo_workflow_mention_candidates(uuid,text,text) to authenticated;
grant execute on function public.rotevo_workflow_list_notifications_p04(integer,boolean) to authenticated;
commit;
