-- Notificacoes para toda a equipe autorizada (decisao do proprietario, 19/12/2026).
-- Estado: IMPLEMENTADA EM BRANCH, HOMOLOGAR EM LABORATORIO. NAO aplicar em producao sem autorizacao expressa.
-- Aditiva e reversivel: o padrao continua "pilot" (comportamento atual). A liberacao geral e um UPDATE
-- separado e autorizado: update rotevo_workflow.notification_release set audience='all';
-- Reversao: update ... set audience='pilot'; (a lista piloto continua valendo).
create table if not exists rotevo_workflow.notification_release(
 singleton boolean primary key default true check(singleton),
 audience text not null default 'pilot' check(audience in ('pilot','clients','all')),
 updated_at timestamptz not null default now()
);
alter table rotevo_workflow.notification_release enable row level security;
revoke all on rotevo_workflow.notification_release from PUBLIC, anon, authenticated;
insert into rotevo_workflow.notification_release(singleton,audience) values(true,'pilot') on conflict do nothing;

create or replace function rotevo_workflow.notification_user_enabled(p_user uuid)
returns boolean language sql stable security definer set search_path='' as $fn$
 select p_user is not null and (
  exists(select 1 from rotevo_workflow.notification_pilot_users n where n.user_id=p_user and n.enabled)
  or exists(select 1 from rotevo_workflow.notification_release r where r.singleton and r.audience='all')
  or exists(select 1 from rotevo_workflow.notification_release r join public.profiles p on p.id=p_user
            where r.singleton and r.audience='clients' and p.role='client'));
$fn$;
revoke all on function rotevo_workflow.notification_user_enabled(uuid) from PUBLIC, anon, authenticated;
grant execute on function rotevo_workflow.notification_user_enabled(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.rotevo_workflow_notification_access()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case
 when auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true' then null
 when not rotevo_workflow.notification_user_enabled(auth.uid()) then null
 when exists(select 1 from public.profiles p join public.client_users u on u.user_id=p.id and u.client_id=p.client_id
  join public.clients c on c.id=p.client_id where p.id=auth.uid() and p.role='client' and c.status='active') then 'client'
 when exists(select 1 from public.profiles p join public.team_members t on t.user_id=p.id where p.id=auth.uid() and p.role in ('strategist','staff') and t.active) then 'team'
 else null end
$function$;

CREATE OR REPLACE FUNCTION rotevo_workflow.can_view_event_v2(p_user uuid, p_event uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists (
 select 1
 from rotevo_workflow.operational_events e
 join public.planning_projects project on project.id=e.project_id
 join public.profiles profile on profile.id=p_user
 where e.id=p_event
   and rotevo_workflow.notification_user_enabled(p_user)
   and e.resource_type in ('content','task')
   and exists (
    select 1 from pg_catalog.jsonb_array_elements(
     case when pg_catalog.jsonb_typeof(project.data->
      (case when e.resource_type='task' then 'executionTimeline' else 'editorialCalendar' end))='array'
     then project.data->(case when e.resource_type='task' then 'executionTimeline' else 'editorialCalendar' end)
     else '[]'::jsonb end) element(value)
    where element.value->>'id'=e.resource_id
      and coalesce(element.value->>'deletedAt','')=''
      and coalesce(element.value->>'archivedAt','')=''
      and (
       profile.role in ('staff','strategist')
       or rotevo_workflow.client_resource_visible(e.resource_type,element.value)
      )
      and (
       e.resource_type<>'content'
       or e.resource_version is null
       or coalesce(element.value->>'version','')=e.resource_version
      )
   )
   and (
    (
     profile.role='client'
     and profile.client_id=project.client_id
     and exists(
       select 1 from public.client_users cu
       where cu.user_id=p_user and cu.client_id=project.client_id
     )
     and (
      -- A private client action may be viewed without granting the entire execution module.
      -- The same user must be the explicit assignee, and the event must be tied
      -- to exactly that assignment, project, resource and current version.
      (
       e.event_type in ('assignment_changed','item_ready','task_delivery_accepted','message_sent')
       and e.metadata->>'actionId' is not null
       and exists(
        select 1 from rotevo_workflow.client_action_assignments assignment
        where assignment.id::text=e.metadata->>'actionId'
          and assignment.project_id=e.project_id
          and assignment.resource_type=e.resource_type
          and assignment.resource_id=e.resource_id
          and coalesce(assignment.resource_version,'')=
              coalesce(e.resource_version,'')
          and assignment.client_user_id=p_user
          and assignment.released_at is not null
          and assignment.status<>'cancelled'
       )
      )
      or
      -- Ordinary editorial/task notifications still require module sharing.
      (
       (
        not (project.data ? 'portalModules')
        or (
         pg_catalog.jsonb_typeof(project.data->'portalModules')='array'
         and project.data->'portalModules'?
            (case when e.resource_type='task' then 'execution' else 'content' end)
        )
       )
       and exists(
        select 1 from public.client_workspaces w
        where w.client_id=project.client_id
         and pg_catalog.jsonb_typeof(w.data->'modules')='array'
         and w.data->'modules'?
           (case when e.resource_type='task' then 'execution' else 'content' end)
       )
       and (e.metadata->>'actionId' is null)
      )
     )
    )
    or
    (
     profile.role in ('staff','strategist')
     and exists(
      select 1 from public.team_members m
      where m.user_id=p_user and m.active
       and (
        m.role='admin'
        or (
         exists(select 1 from public.team_project_assignments a
                where a.user_id=p_user and a.project_id=project.id)
         and exists(select 1 from public.team_member_permissions g
           where g.user_id=p_user and g.permission in ('projects.read','editorial.read'))
        )
       )
     )
     and (
      e.metadata->>'actionId' is null
      or exists(
       select 1 from rotevo_workflow.client_action_assignments assignment
       where assignment.id::text=e.metadata->>'actionId'
        and assignment.project_id=e.project_id
        and assignment.resource_type=e.resource_type
        and assignment.resource_id=e.resource_id
        and coalesce(assignment.resource_version,'')=
            coalesce(e.resource_version,'')
        and (
         coalesce(assignment.internal_owner_user_id,assignment.created_by)=p_user
         or (e.event_type='message_sent' and assignment.status<>'cancelled'
           and exists(select 1 from rotevo_workflow.user_notifications sent
             where sent.event_id=e.id and sent.recipient_user_id=p_user)
           and rotevo_workflow.client_action_team_access(p_user,e.project_id,false))
        )
      )
     )
    )
   )
);
$function$;
