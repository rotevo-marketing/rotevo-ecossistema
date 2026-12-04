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
  if stored is distinct from p_subtask then raise exception 'Idempotency mismatch' using errcode='23505';end if;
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
commit;
