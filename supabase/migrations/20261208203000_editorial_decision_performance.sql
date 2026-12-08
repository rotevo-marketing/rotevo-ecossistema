-- Apply only after isolated validation and explicit production authorization.
begin;

create or replace function public.rotevo_editorial_workflow_decide(
 p_project_id uuid,
 p_content_id text,
 p_content_version text,
 p_phase text,
 p_decision text,
 p_adjustment_body text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
 v_actor uuid := auth.uid();
 v_client uuid;
 v_client_approver_count integer;
 v_project public.planning_projects%rowtype;
 v_item jsonb;
 v_position bigint;
 v_matches integer;
 v_locked boolean;
 v_conflict text;
 v_new_status text;
 v_request_id uuid;
 v_legacy_id uuid;
 v_message_id uuid;
 v_event_id uuid;
 v_key text;
 v_kind text;
 v_comment text;
 v_result jsonb;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='42501';end if;
 if coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true' then
  raise exception 'Initial password change required' using errcode='42501';
 end if;
 select client_id into v_client from public.profiles where id=v_actor and role='client';
 if v_client is null then raise exception 'Client authorization required' using errcode='42501';end if;
 if p_content_id is null or p_content_id !~ '^[A-Za-z0-9_-]{1,80}$'
  or p_content_version is null or length(btrim(p_content_version)) not between 1 and 30
  or p_phase is null or p_phase not in ('idea','final') or p_decision is null or p_decision not in ('approved','changes_requested')
 then raise exception 'Invalid decision request' using errcode='22023';end if;
 v_comment := nullif(btrim(coalesce(p_adjustment_body,'')),'');
 if p_decision='changes_requested' and
   (v_comment is null or length(v_comment)<3 or length(v_comment)>3000)
 then raise exception 'Ajuste exige mensagem entre 3 e 3000 caracteres' using errcode='22023';end if;
 if p_decision='approved' and v_comment is not null then
  raise exception 'Approval cannot carry an adjustment message' using errcode='22023';
 end if;
 -- Reject stale and duplicate decisions before contending for project rows.
 -- Recheck the authorization and approval state after acquiring the row lock.
 for v_locked in select unnest(array[false,true])
 loop
  if v_locked then
   select * into v_project from public.planning_projects
   where id=p_project_id and client_id=v_client for update;
  else
   select * into v_project from public.planning_projects
   where id=p_project_id and client_id=v_client;
  end if;
  if not found then raise exception 'Project unavailable' using errcode='42501';end if;
  -- Only a currently linked client account may decide. A named project/phase
  -- approver supersedes sole-account fallback; multiple users without one fail closed.
  if not exists(select 1 from public.client_users cu join public.profiles p on p.id=cu.user_id
   where cu.user_id=v_actor and cu.client_id=v_client and p.client_id=v_client and p.role='client')
  then raise exception 'Client account link required' using errcode='42501';end if;
  if exists(select 1 from rotevo_workflow.editorial_designated_approvers d
   where d.project_id=p_project_id and d.phase=p_phase and d.revoked_at is null)
  then
   if not exists(select 1 from rotevo_workflow.editorial_designated_approvers d
    where d.project_id=p_project_id and d.phase=p_phase and d.revoked_at is null
     and d.approver_user_id=v_actor)
   then raise exception 'Decision reserved for designated approver' using errcode='42501';end if;
  else
   select count(*) into v_client_approver_count
   from public.client_users cu join public.profiles p on p.id=cu.user_id
   where cu.client_id=v_client and p.client_id=v_client and p.role='client';
   if v_client_approver_count<>1
   then raise exception 'Explicit approver designation required' using errcode='42501';end if;
  end if;
  if (jsonb_typeof(v_project.data->'portalModules')='array'
      and not (v_project.data->'portalModules' ? 'content'))
   or not exists (
     select 1 from public.client_workspaces w where w.client_id=v_client
       and jsonb_typeof(w.data->'modules')='array' and w.data->'modules' ? 'content'
   )
  then raise exception 'Content module unavailable' using errcode='42501';end if;

  select value,pos,count(*) over() into v_item,v_position,v_matches
  from jsonb_array_elements(
    case when jsonb_typeof(v_project.data->'editorialCalendar')='array'
      then v_project.data->'editorialCalendar' else '[]'::jsonb end
  ) with ordinality as e(value,pos)
  where value->>'id'=p_content_id limit 1;
  if v_matches is distinct from 1 or v_item->>'visibleToClient' is distinct from 'true'
   or coalesce(v_item->>'version','')<>p_content_version
   or v_item ? 'deletedAt' and coalesce(v_item->>'deletedAt','')<>''
   or v_item ? 'archivedAt' and coalesce(v_item->>'archivedAt','')<>''
  then v_conflict := 'Content unavailable';end if;
  if v_conflict is null and not coalesce(
    (p_phase='idea' and v_item->>'status' in ('idea','idea_pending'))
    or (p_phase='final' and v_item->>'status'='awaiting_client'), false) then
   v_conflict := 'Content state unavailable';end if;

  if v_conflict is null then
   -- The project lock already serializes all decision writes. Lock the
   -- pending request only in the authoritative pass before mutating it.
   if v_locked then
    select id into v_request_id from rotevo_workflow.approval_requests
    where project_id=p_project_id and resource_type='content' and resource_id=p_content_id
      and phase=p_phase and resource_version=p_content_version and status='pending'
    for update;
   elsif p_phase='idea' and v_item->>'status'='idea' then
    select id into v_request_id from rotevo_workflow.approval_requests
    where project_id=p_project_id and resource_type='content' and resource_id=p_content_id
      and phase=p_phase and resource_version=p_content_version and status='pending';
   end if;
   if v_request_id is null and p_phase='idea' and v_item->>'status'='idea' then
    v_conflict := 'No pending idea approval request';
   end if;
  end if;
  if v_conflict is not null then
   -- PostgREST returns a terminal HTTP conflict without an exception or
   -- transaction rollback for an expected result with no writes.
   perform pg_catalog.set_config('response.status','409',true);
   return jsonb_build_object('code','ROTEVO_EDITORIAL_CONFLICT','message',v_conflict);
  end if;
  if not v_locked and not pg_catalog.pg_try_advisory_xact_lock(
    pg_catalog.hashtextextended(jsonb_build_array(p_project_id,p_content_id,p_content_version,p_phase)::text, 8117)
  ) then
   perform pg_catalog.set_config('response.status','409',true);
   return jsonb_build_object('code','ROTEVO_EDITORIAL_CONFLICT','message','Editorial decision in progress');
  end if;
 end loop;
 v_new_status := case when p_phase='idea' and p_decision='changes_requested' then 'idea_changes'
                       when p_decision='changes_requested' then 'changes_requested'
                       when p_phase='idea' then 'idea_approved' else 'approved' end;
 v_kind := case when p_phase='idea' then 'editorial_idea_approvals' else 'editorial_approvals' end;
 v_key := 'editorial:' || p_project_id::text || ':' || p_phase || ':' ||
             p_content_id || ':' || p_content_version;
 if v_request_id is null then
  -- Bridge old `idea_pending` / `awaiting_client` entries without fabricating
  -- an earlier strategist request or creating a second source of approval.
  insert into rotevo_workflow.approval_requests(
   project_id,resource_type,resource_id,phase,resource_version,requested_by,request_key,context)
  values(p_project_id,'content',p_content_id,p_phase,p_content_version,
         null,v_key,jsonb_build_object('origin','legacy_status_bridge'))
  returning id into v_request_id;
 end if;

 -- The legacy decision is inserted in the same transaction so old client views
 -- continue to read approval history. A request for adjustments writes one
 -- conversation message first, with no second comment editor.
 if p_decision='changes_requested' then
  -- No duplicate message_sent; formal adjustment emits adjustments_requested below.
  perform set_config('rotevo_workflow.skip_message_event','on',true);
  insert into public.rotevo_collaboration_messages(
   project_id,resource_type,resource_id,content_version,author_user_id,author_role,body)
  values(p_project_id,'content',p_content_id,p_content_version,v_actor,'client',v_comment)
  returning id into v_message_id;
  perform set_config('rotevo_workflow.skip_message_event','off',true);
 end if;
 if p_phase='idea' then
  insert into public.editorial_idea_approvals(
   project_id,content_id,content_version,decision,comment,decided_by)
  values(p_project_id,p_content_id,p_content_version,p_decision,v_comment,v_actor)
  returning id into v_legacy_id;
 else
  insert into public.editorial_approvals(
   project_id,content_id,content_version,decision,comment,decided_by)
  values(p_project_id,p_content_id,p_content_version,p_decision,v_comment,v_actor)
  returning id into v_legacy_id;
 end if;
 insert into rotevo_workflow.approval_decisions(
  request_id,decided_by,decision,adjustment_message_id,legacy_source,legacy_decision_id)
 values(v_request_id,v_actor,p_decision,v_message_id,v_kind,v_legacy_id);
 update public.planning_projects
 set data=jsonb_set(v_project.data,array['editorialCalendar',(v_position-1)::text,'status'],
                    to_jsonb(v_new_status),false),
     updated_at=clock_timestamp()
 where id=p_project_id;

 update rotevo_workflow.approval_requests set status=p_decision,decided_at=clock_timestamp()
 where id=v_request_id;
 insert into rotevo_workflow.operational_events(
  project_id,resource_type,resource_id,resource_version,event_type,actor_user_id,
  request_id,source_message_id,idempotency_key,metadata)
 values(p_project_id,'content',p_content_id,p_content_version,
        case when p_decision='approved' then 'approval_approved' else 'adjustments_requested' end,
        v_actor,v_request_id,v_message_id,'editorial-decision:'||v_key,
        jsonb_build_object('phase',p_phase,'decision',p_decision))
 returning id into v_event_id;

 -- Recipient IDs are derived from active, currently authorized team members,
 -- NEVER from customer-supplied text. Exclude actor. Do not include message body.
 insert into rotevo_workflow.user_notifications(event_id,recipient_user_id)
 select v_event_id,m.user_id
 from public.team_members m
 join public.profiles u on u.id=m.user_id and u.role in ('staff','strategist')
 where m.active and m.user_id<>v_actor
  and (
    m.role='admin'
    or (
      exists(select 1 from public.team_project_assignments a
        where a.user_id=m.user_id and a.project_id=p_project_id)
      and exists(select 1 from public.team_member_permissions q
        where q.user_id=m.user_id and q.permission in ('editorial.read','projects.read'))
    )
  )
 on conflict(event_id,recipient_user_id) do nothing;
 v_result:=jsonb_build_object(
  'status',v_new_status,'decision',p_decision,'contentVersion',p_content_version,
  'requestId',v_request_id,'legacyDecisionId',v_legacy_id,'messageId',v_message_id,
  'eventId',v_event_id);
 return v_result;
end
$fn$;
revoke all on function public.rotevo_editorial_workflow_decide(uuid,text,text,text,text,text)
 from PUBLIC,anon;
grant execute on function public.rotevo_editorial_workflow_decide(uuid,text,text,text,text,text)
 to authenticated;

-- The portal consumes operational sections only. Keep ownership filtering
-- and the existing TypeScript sanitizer between these source rows and clients.
create function public.rotevo_client_operational_projects(p_client_id uuid)
returns table(id uuid,client_id uuid,title text,slug text,description text,status text,updated_at timestamptz,data jsonb)
language sql stable
set search_path = ''
as $fn$
 select p.id,p.client_id,p.title::text,p.slug::text,p.description::text,
        p.status::text,p.updated_at,
        jsonb_build_object(
          'portalModules',p.data->'portalModules',
          'coverImageUrl',p.data->'coverImageUrl',
          'deliverySchedule',p.data->'deliverySchedule',
          'planningStages',p.data->'planningStages',
          'executionTimeline',p.data->'executionTimeline',
          'editorialCalendar',p.data->'editorialCalendar',
          'operationalAgenda',p.data->'operationalAgenda',
          'marketingCampaigns',p.data->'marketingCampaigns',
          'onboardingChecklist',p.data->'onboardingChecklist',
          'planningStructureVersion',p.data->'planningStructureVersion',
          'ecosystem2027',coalesce(p.data->'ecosystem2027' not in
            ('null'::jsonb,'false'::jsonb,'0'::jsonb,'""'::jsonb),false)
        )
 from public.planning_projects p
 where p.client_id=p_client_id
 order by p.updated_at desc;
$fn$;
revoke all on function public.rotevo_client_operational_projects(uuid) from public,anon,authenticated;
grant execute on function public.rotevo_client_operational_projects(uuid) to service_role;

commit;
