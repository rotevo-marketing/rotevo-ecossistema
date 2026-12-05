-- PROPOSAL ONLY. Do not execute on production. Requires the existing responsibility journey RPCs.
begin;
alter table rotevo_workflow.client_action_assignments add column if not exists subtask_metadata jsonb;
create or replace function public.rotevo_client_subtask_create(
 p_project_id uuid,p_resource_type text,p_resource_id text,p_resource_version text,p_client_user_id uuid,
 p_action_type text,p_instructions text,p_due_date date,p_request_key text,p_priority text,p_subtask jsonb
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare result jsonb; stored jsonb; start_date date; step jsonb; ids text[]:='{}';
begin
 if jsonb_typeof(p_subtask) is distinct from 'object' or p_subtask - array['title','startDate','checklist'] <> '{}'::jsonb
 or jsonb_typeof(p_subtask->'title') is distinct from 'string' or length(btrim(p_subtask->>'title')) not between 3 and 140
 or p_subtask->>'title' <> btrim(p_subtask->>'title')
 or not (p_subtask ? 'startDate') or jsonb_typeof(p_subtask->'checklist') is distinct from 'array'
 then raise exception 'Invalid subtask metadata' using errcode='22023'; end if;
 if jsonb_array_length(p_subtask->'checklist')>50 then raise exception 'Invalid checklist' using errcode='22023';end if;
 if p_subtask->'startDate'<>'null'::jsonb then
  if jsonb_typeof(p_subtask->'startDate')<>'string' or p_subtask->>'startDate' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Invalid start date' using errcode='22023';end if;
  start_date:=(p_subtask->>'startDate')::date;
  if p_due_date is not null and start_date>p_due_date then raise exception 'Invalid date range' using errcode='22023';end if;
 end if;
 for step in select value from jsonb_array_elements(p_subtask->'checklist') loop
  if jsonb_typeof(step) is distinct from 'object' or step - array['id','text','done'] <> '{}'::jsonb
   or jsonb_typeof(step->'id') is distinct from 'string' or step->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or step->>'id'=any(ids) or jsonb_typeof(step->'text') is distinct from 'string'
   or length(btrim(step->>'text'))<1 or length(step->>'text')>240 or step->'done' is distinct from 'false'::jsonb
  then raise exception 'Invalid checklist step' using errcode='22023';end if;
  ids:=array_append(ids,step->>'id');
 end loop;
 -- Existing RPC enforces actor, tenant, resource, release and idempotency before any metadata write.
 result:=public.rotevo_client_action_create_with_priority(p_project_id,p_resource_type,p_resource_id,p_resource_version,p_client_user_id,p_action_type,p_instructions,p_due_date,p_request_key,p_priority);
 if (result->>'replayed')::boolean is false then
  update rotevo_workflow.client_action_assignments set subtask_metadata=p_subtask where id=(result->>'id')::uuid;
 else
  select subtask_metadata into stored from rotevo_workflow.client_action_assignments where id=(result->>'id')::uuid;
  -- Progress changes must not invalidate replay of an identical creation request.
  if stored is null or (stored-'checklist') is distinct from (p_subtask-'checklist')
   or (select coalesce(jsonb_agg(e.value-'done' order by e.ordinality),'[]'::jsonb) from jsonb_array_elements(stored->'checklist') with ordinality e(value,ordinality))
    is distinct from (select coalesce(jsonb_agg(e.value-'done' order by e.ordinality),'[]'::jsonb) from jsonb_array_elements(p_subtask->'checklist') with ordinality e(value,ordinality))
  then raise exception 'Idempotency mismatch' using errcode='23505';end if;
 end if;
 return result;
end;
$fn$;
revoke all on function public.rotevo_client_subtask_create(uuid,text,text,text,uuid,text,text,date,text,text,jsonb) from public,anon;
grant execute on function public.rotevo_client_subtask_create(uuid,text,text,text,uuid,text,text,date,text,text,jsonb) to authenticated;
-- Enrich only IDs returned by the original authorized list functions. No broader row projection.
create or replace function public.rotevo_project_client_subtasks(p_project_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare allowed jsonb;
begin
 allowed:=public.rotevo_project_client_assignments(p_project_id);
 return (select coalesce(jsonb_agg(e.value||jsonb_build_object('subtask',a.subtask_metadata) order by e.ordinality),'[]'::jsonb)
 from jsonb_array_elements(allowed) with ordinality e(value,ordinality)
 join rotevo_workflow.client_action_assignments a on a.id=(e.value->>'id')::uuid and a.project_id=p_project_id);
end;$fn$;
create or replace function public.rotevo_client_subtask_list(p_project_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare allowed jsonb;
begin
 allowed:=public.rotevo_client_action_list(p_project_id);
 return (select coalesce(jsonb_agg(e.value||jsonb_build_object('subtask',a.subtask_metadata) order by e.ordinality),'[]'::jsonb)
 from jsonb_array_elements(allowed) with ordinality e(value,ordinality)
 join rotevo_workflow.client_action_assignments a on a.id=(e.value->>'id')::uuid and a.project_id=p_project_id and a.client_user_id=auth.uid());
end;$fn$;
revoke all on function public.rotevo_project_client_subtasks(uuid) from public,anon;
revoke all on function public.rotevo_client_subtask_list(uuid) from public,anon;
grant execute on function public.rotevo_project_client_subtasks(uuid) to authenticated;
grant execute on function public.rotevo_client_subtask_list(uuid) to authenticated;
-- Private audit log; no direct access by API roles.
create table if not exists rotevo_workflow.client_subtask_checklist_events (
 id bigint generated always as identity primary key,
 assignment_id uuid not null references rotevo_workflow.client_action_assignments(id) on delete restrict,
 actor_user_id uuid not null, step_id uuid not null, step_text text not null,
 previous_done boolean not null, done boolean not null,
 created_at timestamptz not null default clock_timestamp(),
 check(previous_done <> done)
);
create index if not exists client_subtask_checklist_events_assignment on rotevo_workflow.client_subtask_checklist_events(assignment_id,created_at desc);
alter table rotevo_workflow.client_subtask_checklist_events enable row level security;
revoke all on rotevo_workflow.client_subtask_checklist_events from public,anon,authenticated;
-- Details inherit the existing authorization and history projection.
create or replace function public.rotevo_client_subtask_details(p_assignment_id uuid,p_project_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare result jsonb; metadata jsonb; merged_history jsonb;
begin
 result:=public.rotevo_client_action_details(p_assignment_id,p_project_id);
 select subtask_metadata into metadata from rotevo_workflow.client_action_assignments where id=p_assignment_id and project_id=p_project_id;
 select coalesce(jsonb_agg(event order by (event->>'at')::timestamptz desc),'[]'::jsonb) into merged_history
 from (
  select value as event from jsonb_array_elements(result->'history')
  union all
  select jsonb_build_object('kind','checklist_changed','at',e.created_at,'author',coalesce(nullif(btrim(p.full_name),''),'Cliente'),
   'stepId',e.step_id,'stepText',e.step_text,'previousDone',e.previous_done,'done',e.done)
  from rotevo_workflow.client_subtask_checklist_events e
  left join public.profiles p on p.id=e.actor_user_id where e.assignment_id=p_assignment_id
 ) events;
 return result||jsonb_build_object('subtask',metadata,'history',merged_history);
end;$fn$;
-- Only the actual assignee may toggle an existing step while execution is open.
-- Lock assignment first, compare expected state; never change delivery or approval status.
create or replace function public.rotevo_client_subtask_checklist(p_assignment_id uuid,p_project_id uuid,p_step_id uuid,p_expected_done boolean,p_done boolean)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a rotevo_workflow.client_action_assignments%rowtype; idx integer; old_done boolean; result jsonb;
begin
 a:=rotevo_workflow.client_action_journey_access(p_assignment_id,'client',true);
 if a.client_user_id is distinct from auth.uid() or a.project_id is distinct from p_project_id or a.status not in ('pending','in_progress','correction_requested')
 then raise exception 'Checklist unavailable' using errcode='42501';end if;
 if p_step_id is null or p_expected_done is null or p_done is null or a.subtask_metadata is null
 then raise exception 'Invalid checklist change' using errcode='22023';end if;
 select (e.ordinality-1)::integer,(e.value->>'done')::boolean into idx,old_done
 from jsonb_array_elements(a.subtask_metadata->'checklist') with ordinality e(value,ordinality) where e.value->>'id'=p_step_id::text;
 if idx is null then raise exception 'Invalid checklist step' using errcode='22023';end if;
 if old_done=p_done then return a.subtask_metadata;end if;
 if old_done is distinct from p_expected_done then raise exception 'Checklist changed' using errcode='40001';end if;
 result:=jsonb_set(a.subtask_metadata,array['checklist',idx::text,'done'],to_jsonb(p_done),false);
 update rotevo_workflow.client_action_assignments set subtask_metadata=result,updated_at=clock_timestamp() where id=a.id;
 insert into rotevo_workflow.client_subtask_checklist_events(assignment_id,actor_user_id,step_id,step_text,previous_done,done)
 values(a.id,auth.uid(),p_step_id,a.subtask_metadata->'checklist'->idx->>'text',old_done,p_done);
 return result;
end;$fn$;
revoke all on function public.rotevo_client_subtask_details(uuid,uuid) from public,anon;
revoke all on function public.rotevo_client_subtask_checklist(uuid,uuid,uuid,boolean,boolean) from public,anon;
grant execute on function public.rotevo_client_subtask_details(uuid,uuid) to authenticated;
grant execute on function public.rotevo_client_subtask_checklist(uuid,uuid,uuid,boolean,boolean) to authenticated;
commit;
