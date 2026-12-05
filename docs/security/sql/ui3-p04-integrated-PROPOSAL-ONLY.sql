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
-- Resolve current participants without exposing a global user directory.
create or replace function public.rotevo_workflow_mention_candidates(p_project_id uuid,p_resource_type text,p_resource_id text)
returns table(user_id uuid,display_name text)
language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); a rotevo_workflow.client_action_assignments%rowtype; project public.planning_projects%rowtype; item jsonb; matches integer; module_name text; client_scope boolean; actor_team boolean; actor_client boolean;
begin
 if actor is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true' or p_resource_type not in ('task','content','assignment') then return; end if;
 select * into project from public.planning_projects where id=p_project_id;
 if not found then return; end if;
 if p_resource_type='assignment' then
  if p_resource_id !~ '^[0-9a-fA-F-]{36}$' then return; end if;
  a:=rotevo_workflow.client_action_journey_access(p_resource_id::uuid,null,false);
  if a.project_id is distinct from p_project_id or a.status='cancelled' then return; end if;
  -- Only the formal assignee and responsible team participants receive assignment notices.
  return query select distinct p.id,coalesce(nullif(btrim(pref.display_name),''),nullif(btrim(p.full_name),''),case when p.role='client' then 'Cliente' else 'Equipe Rotevo' end)
  from public.profiles p left join public.user_preferences pref on pref.user_id=p.id
  where p.id<>actor and (
   p.id=a.client_user_id
   or (rotevo_workflow.client_action_team_access(p.id,a.project_id,false) and (p.id in (a.created_by,a.internal_owner_user_id) or exists(select 1 from public.rotevo_collaboration_messages prior where prior.assignment_id=a.id and prior.author_user_id=p.id)))
  ) order by 2,1 limit 100;
  return;
 end if;
 module_name:=case when p_resource_type='task' then 'execution' else 'content' end;
 select count(*),jsonb_agg(r.value)->0 into matches,item from jsonb_array_elements(case when jsonb_typeof(project.data->(case when p_resource_type='task' then 'executionTimeline' else 'editorialCalendar' end))='array' then project.data->(case when p_resource_type='task' then 'executionTimeline' else 'editorialCalendar' end) else '[]'::jsonb end) r(value) where r.value->>'id'=p_resource_id;
 if matches<>1 or not coalesce(rotevo_workflow.client_resource_visible(p_resource_type,item),false) or nullif(item->>'archivedAt','') is not null or nullif(item->>'deletedAt','') is not null then return; end if;
 client_scope:=item->>'visibleToClient'='true' and (not(project.data?'portalModules') or (jsonb_typeof(project.data->'portalModules')='array' and project.data->'portalModules'?module_name)) and exists(select 1 from public.client_workspaces w where w.client_id=project.client_id and jsonb_typeof(w.data->'modules')='array' and w.data->'modules'?module_name);
 actor_team:=rotevo_workflow.client_action_team_access(actor,p_project_id,false);
 actor_client:=client_scope and exists(select 1 from public.client_users u join public.profiles p on p.id=u.user_id where u.user_id=actor and u.client_id=project.client_id and p.client_id=project.client_id and p.role='client');
 if not(coalesce(actor_team,false) or coalesce(actor_client,false)) then return; end if;
 return query select distinct p.id,coalesce(nullif(btrim(pref.display_name),''),nullif(btrim(p.full_name),''),case when p.role='client' then 'Cliente' else 'Equipe Rotevo' end)
 from public.profiles p left join public.user_preferences pref on pref.user_id=p.id
 where p.id<>actor and (
  (p.role in ('staff','strategist') and exists(select 1 from public.team_members m where m.user_id=p.id and m.active and (m.role='admin' or (exists(select 1 from public.team_project_assignments x where x.user_id=p.id and x.project_id=p_project_id) and exists(select 1 from public.team_member_permissions g where g.user_id=p.id and g.permission in ('projects.read','editorial.read'))))))
  or (actor_team and client_scope and p.role='client' and p.client_id=project.client_id and exists(select 1 from public.client_users u where u.user_id=p.id and u.client_id=project.client_id))
 ) order by 2,1 limit 100;
end;
$fn$;
create or replace function public.rotevo_workflow_list_notifications_p04(p_limit integer default 30,p_unread_only boolean default false,p_before_at timestamptz default null,p_before_id uuid default null,p_search text default '',p_filter text default 'all')
returns table(notification_id uuid,event_id uuid,project_id uuid,project_title text,resource_id text,resource_version text,event_type text,event_phase text,action_id text,occurred_at timestamptz,read_at timestamptz,is_mention boolean,is_assigned_to_me boolean)
language sql stable security definer set search_path='' as $fn$
 with visible as (
 select n.id notification_id,e.id event_id,e.project_id,p.title project_title,e.resource_id,e.resource_version,e.event_type,e.metadata->>'phase' event_phase,e.metadata->>'actionId' action_id,e.occurred_at,n.read_at,
 coalesce(e.event_type='message_sent' and strpos(m.body,'@{'||auth.uid()::text||'}')>0,false) is_mention,
 exists(select 1 from rotevo_workflow.client_action_assignments a where a.id::text=e.metadata->>'actionId' and a.project_id=e.project_id and a.status<>'cancelled' and (a.client_user_id=auth.uid() or coalesce(a.internal_owner_user_id,a.created_by)=auth.uid())) is_assigned_to_me,
 regexp_replace(coalesce(m.body,''),'@\{[0-9a-f-]{36}\}','','gi') message_text
 from rotevo_workflow.user_notifications n join rotevo_workflow.operational_events e on e.id=n.event_id join public.planning_projects p on p.id=e.project_id
 left join public.rotevo_collaboration_messages m on m.id=e.source_message_id and m.author_user_id=e.actor_user_id
 where auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')<>'true'
 and n.recipient_user_id=auth.uid() and rotevo_workflow.can_view_event_v2(auth.uid(),e.id)
 and (not coalesce(p_unread_only,false) or n.read_at is null)
 and ((p_before_at is null and p_before_id is null) or (e.occurred_at,e.id)<(p_before_at,p_before_id))
 )
 select v.notification_id,v.event_id,v.project_id,v.project_title,v.resource_id,v.resource_version,v.event_type,v.event_phase,v.action_id,v.occurred_at,v.read_at,v.is_mention,v.is_assigned_to_me
 from visible v where (p_filter='all' or (p_filter='mentions' and v.is_mention) or (p_filter='assigned' and v.is_assigned_to_me))
 and (coalesce(p_search,'')='' or strpos(lower(concat_ws(' ',v.project_title,v.event_type,v.message_text)),lower(left(p_search,200)))>0)
 order by v.occurred_at desc,v.event_id desc limit greatest(1,least(coalesce(p_limit,30),50));
$fn$;
revoke all on function public.rotevo_workflow_mention_candidates(uuid,text,text) from public,anon;
revoke all on function public.rotevo_workflow_list_notifications_p04(integer,boolean,timestamptz,uuid,text,text) from public,anon;
grant execute on function public.rotevo_workflow_mention_candidates(uuid,text,text) to authenticated;
grant execute on function public.rotevo_workflow_list_notifications_p04(integer,boolean,timestamptz,uuid,text,text) to authenticated;
commit;
