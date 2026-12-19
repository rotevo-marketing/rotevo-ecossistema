-- Detached lab only. Hosted application requires explicit approval.
begin;

-- Preserve legacy records and wire contracts. Change only the known CHECK shapes.
do $constraints$
declare c record;
begin
 for c in select conname from pg_constraint
  where conrelid='rotevo_workflow.client_action_assignments'::regclass and contype='c'
   and pg_get_constraintdef(oid) like '%in_progress%' and pg_get_constraintdef(oid) like '%correction_requested%'
 loop
  execute format('alter table rotevo_workflow.client_action_assignments drop constraint %I',c.conname);
 end loop;
 for c in select conname from pg_constraint
  where conrelid='rotevo_workflow.client_action_submissions'::regclass and contype='c'
   and pg_get_constraintdef(oid) like '%submission_url%'
 loop
  execute format('alter table rotevo_workflow.client_action_submissions drop constraint %I',c.conname);
 end loop;
 for c in select conname from pg_constraint
  where conrelid='public.rotevo_collaboration_messages'::regclass and contype='c'
   and pg_get_constraintdef(oid) like '%resource_type%' and pg_get_constraintdef(oid) like '%task%'
 loop
  execute format('alter table public.rotevo_collaboration_messages drop constraint %I',c.conname);
 end loop;
end;
$constraints$;
alter table rotevo_workflow.client_action_assignments add constraint client_action_journey_status
 check(status in ('pending','in_progress','submitted','in_review','validated','correction_requested','cancelled'));
alter table rotevo_workflow.client_action_assignments
 add column priority text check(priority in ('low','normal','high','urgent'));
alter table rotevo_workflow.client_action_submissions add constraint client_action_journey_url
 check(submission_url is null or (length(submission_url) between 1 and 2048 and submission_url ~ '^https://[^/?#@]+'));
alter table public.rotevo_collaboration_messages
 add constraint collaboration_resource_journey_type check(resource_type in ('task','content','assignment')),
 add column assignment_id uuid references rotevo_workflow.client_action_assignments(id) on delete restrict,
 add column request_key uuid,
 add constraint collaboration_assignment_identity check(
  (resource_type='assignment' and assignment_id is not null and resource_id=assignment_id::text and request_key is not null)
  or (resource_type<>'assignment' and assignment_id is null and request_key is null));
create unique index collaboration_assignment_request
 on public.rotevo_collaboration_messages(assignment_id,author_user_id,request_key)
 where assignment_id is not null;

create table rotevo_workflow.client_action_movements (
 id bigint generated always as identity primary key,
 assignment_id uuid not null references rotevo_workflow.client_action_assignments(id) on delete restrict,
 actor_user_id uuid not null,
 kind text not null check(kind in ('started','in_review','cancelled','due_changed','priority_changed')),
 previous_priority text check(previous_priority in ('low','normal','high','urgent')),
 priority text check(priority in ('low','normal','high','urgent')),
 created_at timestamptz not null default clock_timestamp()
);
create index client_action_movements_assignment on rotevo_workflow.client_action_movements(assignment_id,created_at desc);
alter table rotevo_workflow.client_action_movements enable row level security;
revoke all on rotevo_workflow.client_action_movements from public,anon,authenticated;

create function rotevo_workflow.client_action_team_access(p_user uuid,p_project uuid,p_write boolean)
returns boolean language sql stable set search_path='' as $fn$
 select exists (
  select 1 from public.team_members m join public.profiles p on p.id=m.user_id
   where m.user_id=p_user and m.active and p.role in ('staff','strategist')
   and (m.role='admin' or (
    exists(select 1 from public.team_project_assignments x where x.user_id=p_user and x.project_id=p_project)
    and exists(select 1 from public.team_member_permissions g where g.user_id=p_user
     and (g.permission in ('projects.write','editorial.write')
      or (not p_write and g.permission='projects.read')))))
 );
$fn$;
revoke all on function rotevo_workflow.client_action_team_access(uuid,uuid,boolean) from public,anon,authenticated;

-- Called within privileged RPCs. Authorization is derived from the stored assignment.
create function rotevo_workflow.client_action_journey_access(p_id uuid,p_role text,p_write boolean)
returns rotevo_workflow.client_action_assignments language plpgsql set search_path='' as $fn$
declare
 actor uuid:=auth.uid();
 a rotevo_workflow.client_action_assignments%rowtype;
 p public.planning_projects%rowtype;
 resource jsonb;
 matches integer;
begin
 if actor is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true'
 then raise exception 'Assignment unavailable' using errcode='42501'; end if;
 if p_write then
  select * into a from rotevo_workflow.client_action_assignments where id=p_id for update;
 else
  select * into a from rotevo_workflow.client_action_assignments where id=p_id;
 end if;
 if a.id is null or a.released_at is null then raise exception 'Assignment unavailable' using errcode='42501'; end if;
 select * into p from public.planning_projects where id=a.project_id;
 if p.id is null or not exists(
  select 1 from public.client_users u join public.profiles pr on pr.id=u.user_id
  where u.user_id=a.client_user_id and u.client_id=p.client_id and pr.client_id=p.client_id and pr.role='client'
 ) then raise exception 'Assignment unavailable' using errcode='42501'; end if;
 -- Formal responsibility scope is independent from module-wide access.
 if not (actor=a.client_user_id and p_role is distinct from 'team')
  and (p_role is not distinct from 'client' or not rotevo_workflow.client_action_team_access(actor,a.project_id,p_write)) then
  raise exception 'Assignment unavailable' using errcode='42501';
 end if;
 select count(*),jsonb_agg(r.value)->0 into matches,resource
 from jsonb_array_elements(case
  when a.resource_type='content' and jsonb_typeof(p.data->'editorialCalendar')='array' then p.data->'editorialCalendar'
  when a.resource_type='task' and jsonb_typeof(p.data->'executionTimeline')='array' then p.data->'executionTimeline'
  else '[]'::jsonb end) r(value) where r.value->>'id'=a.resource_id;
 if matches<>1 or not rotevo_workflow.client_resource_visible(a.resource_type,resource)
  or nullif(resource->>'archivedAt','') is not null or nullif(resource->>'deletedAt','') is not null
  or (a.resource_type='content' and resource->>'version' is distinct from a.resource_version)
 then raise exception 'Assignment origin unavailable' using errcode='42501'; end if;
 return a;
end;
$fn$;
revoke all on function rotevo_workflow.client_action_journey_access(uuid,text,boolean) from public,anon,authenticated;

create function public.rotevo_client_action_move(p_assignment_id uuid,p_expected_status text,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 a rotevo_workflow.client_action_assignments%rowtype;
 movement text;
 event_at timestamptz:=clock_timestamp();
begin
 if p_status is null or p_status not in ('in_progress','in_review','cancelled') then
  raise exception 'Invalid transition' using errcode='22023';
 end if;
 a:=rotevo_workflow.client_action_journey_access(p_assignment_id,case when p_status='in_progress' then null else 'team' end,true);
 if a.status=p_status then return jsonb_build_object('id',a.id,'status',a.status,'replayed',true); end if;
 if a.status is distinct from p_expected_status
  or not ((a.status='pending' and p_status='in_progress')
   or (a.status='submitted' and p_status='in_review')
   or (a.status not in ('validated','cancelled') and p_status='cancelled'))
 then raise exception 'Assignment changed' using errcode='40001'; end if;
 movement:=case when p_status='in_progress' then 'started' else p_status end;
 update rotevo_workflow.client_action_assignments
 set status=p_status,updated_at=event_at,completed_at=case when p_status='cancelled' then event_at else null end
 where id=a.id;
 insert into rotevo_workflow.client_action_movements(assignment_id,actor_user_id,kind,created_at)
 values(a.id,auth.uid(),movement,event_at);
 return jsonb_build_object('id',a.id,'status',p_status,'updatedAt',event_at);
end;
$fn$;
revoke all on function public.rotevo_client_action_move(uuid,text,text) from public,anon;
grant execute on function public.rotevo_client_action_move(uuid,text,text) to authenticated;

create function public.rotevo_client_action_details(p_assignment_id uuid,p_project_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 a rotevo_workflow.client_action_assignments%rowtype;
 history jsonb;
 deliveries jsonb;
begin
 a:=rotevo_workflow.client_action_journey_access(p_assignment_id,null,false);
 if a.project_id is distinct from p_project_id then raise exception 'Assignment unavailable' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('kind',e.kind,'at',e.event_at,'author',
  coalesce(nullif(btrim(pr.full_name),''),case when e.actor=a.client_user_id then 'Cliente' else 'Equipe Rotevo' end),
  'previousPriority',e.previous_priority,'priority',e.priority)
  order by e.event_at desc,e.tie desc),'[]'::jsonb)
 into history
 from (
  select 'created' kind,a.created_at as event_at,a.created_by actor,0 tie,null::text previous_priority,null::text priority
  union all select 'assigned',a.released_at,a.created_by,1,null,null
  union all select m.kind,m.created_at,m.actor_user_id,2,m.previous_priority,m.priority
   from rotevo_workflow.client_action_movements m where m.assignment_id=a.id
  union all select case when s.attempt_number=1 then 'submitted' else 'resubmitted' end,s.created_at,s.submitted_by,3,null,null
   from rotevo_workflow.client_action_submissions s where s.assignment_id=a.id and s.submitted_by=a.client_user_id
  union all select s.review_status,s.reviewed_at,s.reviewed_by,4,null,null
   from rotevo_workflow.client_action_submissions s
   where s.assignment_id=a.id and s.submitted_by=a.client_user_id and s.reviewed_at is not null
 ) e left join public.profiles pr on pr.id=e.actor;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'url',s.submission_url,'note',s.note,'attempt',s.attempt_number,
  'createdAt',s.created_at,'reviewedAt',s.reviewed_at,
  'feedback',case when auth.uid()<>a.client_user_id or s.review_status='correction_requested' then s.reviewer_feedback end,
  'status',s.review_status)
  order by s.attempt_number desc),'[]'::jsonb) into deliveries
 from rotevo_workflow.client_action_submissions s where s.assignment_id=a.id and s.submitted_by=a.client_user_id;
 return jsonb_build_object('status',a.status,'priority',a.priority,'history',history,'deliveries',deliveries);
end;
$fn$;
revoke all on function public.rotevo_client_action_details(uuid,uuid) from public,anon;
grant execute on function public.rotevo_client_action_details(uuid,uuid) to authenticated;

-- A conversation has the formal assignment UUID, independently of its resource.
create function public.rotevo_client_action_message(p_assignment_id uuid,p_project_id uuid,p_request_key uuid,p_body text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare
 a rotevo_workflow.client_action_assignments%rowtype;
 actor uuid:=auth.uid();
 message public.rotevo_collaboration_messages%rowtype;
 notice_id uuid;
 actor_role text;
begin
 a:=rotevo_workflow.client_action_journey_access(p_assignment_id,null,true);
 if a.project_id is distinct from p_project_id or a.status='cancelled' then raise exception 'Conversation closed' using errcode='42501'; end if;
 if p_request_key is null or p_body is null or length(btrim(p_body)) not between 1 and 3000 or length(p_body)>3000
 then raise exception 'Invalid message' using errcode='22023'; end if;
 select * into message from public.rotevo_collaboration_messages
  where assignment_id=a.id and author_user_id=actor and request_key=p_request_key;
 if found then
  if message.body is distinct from btrim(p_body) then raise exception 'Message changed' using errcode='23505'; end if;
  return message.id;
 end if;
 select pr.role into actor_role from public.profiles pr where pr.id=actor;
 insert into public.rotevo_collaboration_messages(project_id,resource_type,resource_id,assignment_id,request_key,author_user_id,author_role,body)
 values(a.project_id,'assignment',a.id::text,a.id,p_request_key,actor,actor_role,btrim(p_body)) returning * into message;
 insert into rotevo_workflow.operational_events(project_id,resource_type,resource_id,resource_version,
  event_type,actor_user_id,source_message_id,idempotency_key,metadata)
 values(a.project_id,a.resource_type,a.resource_id,a.resource_version,'message_sent',actor,message.id,
  'assignment-message:'||message.id,jsonb_build_object('phase',a.resource_type,'actionId',a.id,'origin','conversation'))
 returning id into notice_id;
 insert into rotevo_workflow.user_notifications(event_id,recipient_user_id)
 select notice_id,recipient from (
  select a.client_user_id recipient
  union
  select m.user_id from public.team_members m where
   (m.user_id in (a.created_by,a.internal_owner_user_id) or exists(
    select 1 from public.rotevo_collaboration_messages prior where prior.assignment_id=a.id and prior.author_user_id=m.user_id))
   and rotevo_workflow.client_action_team_access(m.user_id,a.project_id,false)
 ) people where recipient<>actor
 on conflict(event_id,recipient_user_id) do nothing;
 return message.id;
end;
$fn$;
revoke all on function public.rotevo_client_action_message(uuid,uuid,uuid,text) from public,anon;
grant execute on function public.rotevo_client_action_message(uuid,uuid,uuid,text) to authenticated;

-- Preserve API signatures, grants and existing notification triggers.
create or replace function public.rotevo_client_action_submit(
 p_assignment_id uuid,p_note text,p_request_key text,p_drive_url text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 v_actor uuid:=auth.uid();
 v_assignment rotevo_workflow.client_action_assignments%rowtype;
 v_drive boolean;
 v_attempt integer;
 v_submission uuid;
 v_existing rotevo_workflow.client_action_submissions%rowtype;
begin
 v_assignment:=rotevo_workflow.client_action_journey_access(p_assignment_id,'client',true);
 v_drive:=v_assignment.action_type='record_video';
 if p_note is null or length(p_note)>4000
  or p_request_key is null or p_request_key !~ '^[A-Za-z0-9:_-]{8,250}$'
  or (v_assignment.action_type='provide_information' and p_note !~ '[^[:space:]]')
  or (v_assignment.action_type in ('record_video','send_material') and p_drive_url is null)
  or (p_drive_url is not null and (length(p_drive_url)>2048 or
   p_drive_url !~ '^https://[^/?#@]+'
   or p_drive_url ~ '[[:space:][:cntrl:]@]' or position(chr(92) in p_drive_url)>0))
  or (v_drive and (p_drive_url ~ '#' or not (
   p_drive_url ~ '^https://drive[.]google[.]com/(file/d/|drive/folders/|drive/u/[0-9]+/folders/)[A-Za-z0-9_-]+'
   or p_drive_url ~ '^https://drive[.]google[.]com/(open|uc)[?]([^#]*&)?id=[A-Za-z0-9_-]+'
   or p_drive_url ~ '^https://docs[.]google[.]com/(document|spreadsheets|presentation|forms|drawings|videos)/d/[A-Za-z0-9_-]+'
  )))
 then raise exception 'Invalid submission' using errcode='22023'; end if;
 select * into v_existing from rotevo_workflow.client_action_submissions
 where request_key=p_request_key;
 if found then
  if v_existing.assignment_id<>p_assignment_id or v_existing.submitted_by<>v_actor
   or v_existing.note<>btrim(p_note) or v_existing.submission_url is distinct from p_drive_url
  then raise exception 'Idempotency key reused with changed payload' using errcode='23505';end if;
  return jsonb_build_object('id',v_existing.id,'status',v_existing.review_status,'replayed',true);
 end if;
 if v_assignment.status not in ('pending','in_progress','correction_requested')
 then raise exception 'Assignment does not accept new submission' using errcode='40001';end if;
 select coalesce(max(attempt_number),0)+1 into v_attempt
 from rotevo_workflow.client_action_submissions where assignment_id=p_assignment_id;
 insert into rotevo_workflow.client_action_submissions(
  assignment_id,submitted_by,note,submission_url,attempt_number,request_key)
 values(p_assignment_id,v_actor,btrim(p_note),p_drive_url,v_attempt,p_request_key)
 returning id into v_submission;
 update rotevo_workflow.client_action_assignments
 set status='submitted',updated_at=clock_timestamp() where id=p_assignment_id;
 return jsonb_build_object('id',v_submission,'status','submitted','replayed',false);
end;
$fn$;

CREATE OR REPLACE FUNCTION public.rotevo_client_action_review(p_assignment_id uuid, p_submission_id uuid, p_decision text, p_feedback text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid:=auth.uid();
 v_role text;
 v_assignment rotevo_workflow.client_action_assignments%rowtype;
 v_submission rotevo_workflow.client_action_submissions%rowtype;
 v_project public.planning_projects%rowtype;
 v_resource jsonb;
 v_matches integer;
 v_new_status text;
begin
 if v_actor is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true'
 then raise exception 'Authentication required' using errcode='42501';end if;
 if p_decision is null or p_decision not in ('validated','correction_requested')
   or p_feedback is null or length(p_feedback)>4000
   or (p_decision='correction_requested' and length(btrim(p_feedback))<3)
 then raise exception 'Invalid review decision or feedback' using errcode='22023';end if;
 select role into v_role from public.profiles where id=v_actor;
 if v_role is distinct from 'staff' and v_role is distinct from 'strategist'
 then raise exception 'Only team can review assignments' using errcode='42501';end if;

 select * into v_assignment from rotevo_workflow.client_action_assignments
  where id=p_assignment_id for update;
 if not found or v_assignment.released_at is null or v_assignment.status='cancelled'
 then raise exception 'Assignment unavailable' using errcode='42501';end if;
 select * into v_project from public.planning_projects where id=v_assignment.project_id;
 if not found then raise exception 'Project unavailable' using errcode='42501';end if;
 if not exists(
  select 1 from public.team_members m where m.user_id=v_actor and m.active
   and (m.role='admin' or (
     exists(select 1 from public.team_project_assignments a
       where a.user_id=v_actor and a.project_id=v_assignment.project_id)
     and exists(select 1 from public.team_member_permissions g
       where g.user_id=v_actor and g.permission in ('projects.write','editorial.write'))
   ))
 ) then raise exception 'G2 review denied' using errcode='42501';end if;

 -- A revoked client must not have its unreviewed submission implicitly approved.
 if not exists(
  select 1 from public.client_users u join public.profiles p on p.id=u.user_id
  where u.client_id=v_project.client_id and u.user_id=v_assignment.client_user_id
    and p.client_id=v_project.client_id and p.role='client'
 ) then raise exception 'Assigned client was unlinked' using errcode='42501';end if;

 select count(*),(jsonb_agg(e.value)->0) into v_matches,v_resource
 from jsonb_array_elements(
  case when jsonb_typeof(v_project.data->(
   case when v_assignment.resource_type='content' then 'editorialCalendar' else 'executionTimeline' end))='array'
  then v_project.data->(
   case when v_assignment.resource_type='content' then 'editorialCalendar' else 'executionTimeline' end)
  else '[]'::jsonb end) e(value)
 where e.value->>'id'=v_assignment.resource_id;
 if v_matches<>1 or not rotevo_workflow.client_resource_visible(v_assignment.resource_type,v_resource)
 or coalesce(v_resource->>'deletedAt','')<>'' or coalesce(v_resource->>'archivedAt','')<>''
 or (v_assignment.resource_type='content'
   and coalesce(v_resource->>'version','')<>v_assignment.resource_version)
 then raise exception 'Resource revoked or version changed' using errcode='40001';end if;

 select * into v_submission from rotevo_workflow.client_action_submissions
 where id=p_submission_id and assignment_id=p_assignment_id for update;
 if not found then raise exception 'Submission unavailable' using errcode='42501';end if;
 if v_submission.submitted_by<>v_assignment.client_user_id
 then raise exception 'Unexpected submission owner' using errcode='42501';end if;

 -- Replaying an identical successful decision is safe; a different decision is a conflict.
 if v_submission.reviewed_at is not null then
  if v_submission.reviewed_by=v_actor
   and v_submission.review_status=p_decision
   and coalesce(v_submission.reviewer_feedback,'')=coalesce(nullif(btrim(p_feedback),''),'')
  then return jsonb_build_object('submissionId',v_submission.id,
    'status',v_submission.review_status,'replayed',true);end if;
  raise exception 'Submission already reviewed' using errcode='40001';
 end if;
 if v_assignment.status not in ('submitted','in_review')
 then raise exception 'Assignment no longer awaiting review' using errcode='40001';end if;
 if exists(
  select 1 from rotevo_workflow.client_action_submissions newer
  where newer.assignment_id=p_assignment_id
    and newer.attempt_number>v_submission.attempt_number
 ) then raise exception 'Cannot review a stale submission' using errcode='40001';end if;

 v_new_status:=p_decision;
 update rotevo_workflow.client_action_submissions
 set review_status=v_new_status,reviewed_by=v_actor,reviewed_at=clock_timestamp(),
   reviewer_feedback=nullif(btrim(p_feedback),'')
 where id=p_submission_id;
 update rotevo_workflow.client_action_assignments
 set status=v_new_status,
     completed_at=case when v_new_status='validated' then clock_timestamp() else null end,
     updated_at=clock_timestamp()
 where id=p_assignment_id;
 return jsonb_build_object('submissionId',p_submission_id,'status',v_new_status,'replayed',false);
end;
$function$;

create or replace function public.rotevo_client_action_review_queue(p_project_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 v_actor uuid:=auth.uid();
 v_project public.planning_projects%rowtype;
 v_role text;
 v_rows jsonb;
begin
 if v_actor is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true'
 then raise exception 'Authentication required' using errcode='42501';end if;
 select role into v_role from public.profiles where id=v_actor;
 if v_role is distinct from 'staff' and v_role is distinct from 'strategist'
 then raise exception 'Team only' using errcode='42501';end if;
 select * into v_project from public.planning_projects where id=p_project_id;
 if not found then raise exception 'Unknown project' using errcode='42501';end if;
 if not exists(
   select 1 from public.team_members m where m.user_id=v_actor and m.active
    and (m.role='admin' or (
      exists(select 1 from public.team_project_assignments a
        where a.user_id=v_actor and a.project_id=p_project_id)
      and exists(select 1 from public.team_member_permissions g
        where g.user_id=v_actor and g.permission in ('projects.write','editorial.write'))
    ))
 ) then raise exception 'G2 review access denied' using errcode='42501';end if;

 select coalesce(jsonb_agg(jsonb_build_object(
  'assignmentId',q.assignment_id,'submissionId',q.submission_id,
  'resourceType',q.resource_type,'resourceId',q.resource_id,
  'resourceVersion',q.resource_version,'clientUserId',q.client_user_id,
  'actionType',q.action_type,'instructions',q.instructions,
  'submittedAt',q.submitted_at,'note',q.note,'driveUrl',q.submission_url,
  'attemptNumber',q.attempt_number,'dueDate',q.due_date,'status',q.status
 ) order by q.submitted_at,q.assignment_id), '[]'::jsonb) into v_rows
 from (
 select a.id assignment_id,s.id submission_id,
 a.resource_type,a.resource_id,a.resource_version,a.client_user_id,
 a.action_type,a.instructions,s.created_at submitted_at,s.note,
 s.attempt_number,a.due_date,s.submission_url,a.status
 from rotevo_workflow.client_action_assignments a
 join rotevo_workflow.client_action_submissions s on s.assignment_id=a.id
 where a.project_id=p_project_id and a.status in ('submitted','in_review') and s.review_status='submitted'
  and s.reviewed_at is null and a.released_at is not null
  and exists(
   select 1 from public.client_users cu join public.profiles p on p.id=cu.user_id
   where cu.user_id=a.client_user_id and cu.client_id=v_project.client_id
    and p.client_id=v_project.client_id and p.role='client'
  )
  and exists(
   select 1 from jsonb_array_elements(
    case when jsonb_typeof(v_project.data->(
      case when a.resource_type='content' then 'editorialCalendar' else 'executionTimeline' end))='array'
     then v_project.data->(
      case when a.resource_type='content' then 'editorialCalendar' else 'executionTimeline' end)
     else '[]'::jsonb end
   ) e(value)
   where e.value->>'id'=a.resource_id
    and rotevo_workflow.client_resource_visible(a.resource_type,e.value)
    and coalesce(e.value->>'archivedAt','')=''
    and coalesce(e.value->>'deletedAt','')=''
    and (a.resource_type<>'content' or coalesce(e.value->>'version','')=a.resource_version)
  )
 order by s.created_at,s.id limit 100
 ) q;
 return v_rows;
end;
$fn$;

CREATE OR REPLACE FUNCTION public.rotevo_project_client_assignments(p_project_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid:=auth.uid();
 project_row public.planning_projects%rowtype;
 result jsonb;
begin
 if actor is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true'
 then raise exception 'Authentication required' using errcode='42501';end if;
 if not exists (
  select 1 from public.profiles p join public.team_members m on m.user_id=p.id
   where p.id=actor and p.role in ('strategist','staff') and m.active
    and (m.role='admin' or (
     exists(select 1 from public.team_project_assignments t where t.user_id=actor and t.project_id=p_project_id)
     and exists(select 1 from public.team_member_permissions g where g.user_id=actor and g.permission in ('projects.write','editorial.write'))
    ))
 ) then raise exception 'G2 assignment access denied' using errcode='42501';end if;

 select * into project_row from public.planning_projects where id=p_project_id;
 if not found then raise exception 'Project unavailable' using errcode='42501';end if;

 select coalesce(jsonb_agg(jsonb_build_object(
  'id',a.id,'projectId',a.project_id,'resourceType',a.resource_type,'resourceId',a.resource_id,
  'resourceVersion',a.resource_version,'clientUserId',a.client_user_id,'actionType',a.action_type,
  'instructions',a.instructions,'priority',a.priority,'dueDate',a.due_date,'status',a.status,'completedAt',a.completed_at,
  'updatedAt',a.updated_at,
  'responsible',(select nullif(btrim(to_jsonb(p)->>'full_name'),'') from public.profiles p where p.id=a.client_user_id),
  'deliveries',coalesce((select jsonb_agg(jsonb_build_object(
   'id',d.id,'driveUrl',d.submission_url,'note',d.note,'attempt',d.attempt_number,
   'status',d.review_status,'feedback',d.reviewer_feedback,'createdAt',d.created_at
  ) order by d.attempt_number desc)
  from rotevo_workflow.client_action_submissions d where d.assignment_id=a.id and d.submitted_by=a.client_user_id),'[]'::jsonb)
 ) order by a.due_date nulls last,a.created_at,a.id),'[]'::jsonb)
 into result
 from rotevo_workflow.client_action_assignments a
 where a.project_id=p_project_id and a.released_at is not null
 and exists (
  select 1 from public.client_users u join public.profiles p on p.id=u.user_id
  where u.client_id=project_row.client_id and u.user_id=a.client_user_id and p.client_id=project_row.client_id and p.role='client'
 )
 and exists (
  select 1 from jsonb_array_elements(
   case
    when a.resource_type='content' and jsonb_typeof(project_row.data->'editorialCalendar')='array' then project_row.data->'editorialCalendar'
    when a.resource_type='task' and jsonb_typeof(project_row.data->'executionTimeline')='array' then project_row.data->'executionTimeline'
    else '[]'::jsonb
   end
  ) as r(value)
  where r.value->>'id'=a.resource_id and rotevo_workflow.client_resource_visible(a.resource_type,r.value)
   and coalesce(r.value->>'deletedAt','')='' and coalesce(r.value->>'archivedAt','')=''
   and (a.resource_type<>'content' or coalesce(r.value->>'version','')=a.resource_version)
 );
 return result;
end;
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
   and exists(select 1 from rotevo_workflow.notification_pilot_users pilot
              where pilot.user_id=p_user and pilot.enabled=true)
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
-- Keep the deployed signature for application rollback and callers without priority.
create function public.rotevo_client_action_create_with_priority(
 p_project_id uuid,p_resource_type text,p_resource_id text,p_resource_version text,
 p_client_user_id uuid,p_action_type text,p_instructions text,p_due_date date,p_request_key text,p_priority text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare result jsonb;
begin
 if p_priority is null or p_priority not in ('low','normal','high','urgent')
 then raise exception 'Invalid priority' using errcode='22023';end if;
 result:=public.rotevo_client_action_create(p_project_id,p_resource_type,p_resource_id,p_resource_version,
  p_client_user_id,p_action_type,p_instructions,p_due_date,p_request_key);
 if (result->>'replayed')::boolean is false then
  update rotevo_workflow.client_action_assignments set priority=p_priority where id=(result->>'id')::uuid;
 end if;
 return result;
end;
$fn$;
revoke all on function public.rotevo_client_action_create_with_priority(uuid,text,text,text,uuid,text,text,date,text,text) from public,anon;
grant execute on function public.rotevo_client_action_create_with_priority(uuid,text,text,text,uuid,text,text,date,text,text) to authenticated;

create function public.rotevo_client_action_priority(p_assignment_id uuid,p_expected_priority text,p_priority text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a rotevo_workflow.client_action_assignments%rowtype;
begin
 if p_priority is null or p_priority not in ('low','normal','high','urgent')
  or (p_expected_priority is not null and p_expected_priority not in ('low','normal','high','urgent'))
 then raise exception 'Invalid priority' using errcode='22023';end if;
 a:=rotevo_workflow.client_action_journey_access(p_assignment_id,'team',true);
 if a.priority=p_priority then return jsonb_build_object('id',a.id,'priority',a.priority,'replayed',true);end if;
 if a.priority is distinct from p_expected_priority then raise exception 'Priority changed' using errcode='40001';end if;
 update rotevo_workflow.client_action_assignments set priority=p_priority,updated_at=clock_timestamp() where id=a.id;
 insert into rotevo_workflow.client_action_movements(assignment_id,actor_user_id,kind,previous_priority,priority)
 values(a.id,auth.uid(),'priority_changed',a.priority,p_priority);
 return jsonb_build_object('id',a.id,'priority',p_priority);
end;
$fn$;
revoke all on function public.rotevo_client_action_priority(uuid,text,text) from public,anon;
grant execute on function public.rotevo_client_action_priority(uuid,text,text) to authenticated;

CREATE OR REPLACE FUNCTION public.rotevo_client_action_list(p_project_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid:=auth.uid();
 v_project public.planning_projects%rowtype;
 v_results jsonb;
begin
 if v_actor is null or coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true'
 then raise exception 'Authentication required' using errcode='42501';end if;
 select * into v_project from public.planning_projects where id=p_project_id;
 if not found or not exists(
  select 1 from public.client_users cu join public.profiles p on p.id=cu.user_id
  where cu.user_id=v_actor and cu.client_id=v_project.client_id
   and p.role='client' and p.client_id=v_project.client_id
 ) then raise exception 'Client tenant access denied' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',a.id,'projectId',a.project_id,'resourceType',a.resource_type,
  'resourceId',a.resource_id,'resourceVersion',a.resource_version,
  'actionType',a.action_type,'instructions',a.instructions,
  'priority',a.priority,'dueDate',a.due_date,'status',a.status,'updatedAt',a.updated_at,'completedAt',a.completed_at)
  order by a.due_date nulls last,a.created_at), '[]'::jsonb)
 into v_results
 from rotevo_workflow.client_action_assignments a
 where a.project_id=p_project_id and a.client_user_id=v_actor
  and a.released_at is not null and a.status<>'cancelled'
  and exists (
   select 1 from jsonb_array_elements(
    case when jsonb_typeof(v_project.data->(case when a.resource_type='content' then 'editorialCalendar' else 'executionTimeline' end))='array'
    then v_project.data->(case when a.resource_type='content' then 'editorialCalendar' else 'executionTimeline' end)
    else '[]'::jsonb end
   ) e(value)
   where e.value->>'id'=a.resource_id and rotevo_workflow.client_resource_visible(a.resource_type,e.value)
    and coalesce(e.value->>'archivedAt','')='' and coalesce(e.value->>'deletedAt','')=''
    and (a.resource_type<>'content' or coalesce(e.value->>'version','')=a.resource_version)
  );
 return v_results;
end;
$function$;
commit;

