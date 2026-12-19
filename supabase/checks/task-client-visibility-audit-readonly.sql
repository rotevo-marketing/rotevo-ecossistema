-- Auditoria SOMENTE LEITURA da visibilidade de tarefas para clientes.
-- Classes: explicit_shared (clientVisibility=project), legacy_implicit_shared (campo ausente:
-- compartilhamento legado preservado), internal, confidential, invalid.
-- 'legacy_with_private_signal' = legado sem campo mas com sinais de que era privado
-- (visibleToClient=false ou clientProjectionVersion=1): candidatas a exposição indevida.
set transaction read only;
with t as (
  select p.id project_id, p.client_id, e.value task
  from public.planning_projects p
  cross join lateral jsonb_array_elements(case when jsonb_typeof(p.data->'executionTimeline')='array' then p.data->'executionTimeline' else '[]'::jsonb end) e
  where jsonb_typeof(e.value)='object' and e.value->>'kind'='task'
    and coalesce(e.value->>'deletedAt','')='' and coalesce(e.value->>'archivedAt','')=''
), c as (
  select project_id, client_id, task->>'id' task_id,
   case
    when task->>'clientVisibility'='project' then 'explicit_shared'
    when task->>'clientVisibility'='internal' then 'internal'
    when task->>'clientVisibility'='confidential' then 'confidential'
    when task ? 'clientVisibility' then 'invalid'
    when task->>'visibleToClient'='false' or task->>'clientProjectionVersion'='1' then 'legacy_with_private_signal'
    else 'legacy_implicit_shared' end klass
  from t)
select klass, count(*) tarefas, count(distinct project_id) projetos from c group by 1 order by 1;
-- Detalhe (somente identificadores, sem conteúdo) das que exigem revisão humana:
-- select project_id, client_id, task_id, klass from c where klass in ('legacy_with_private_signal','invalid');
