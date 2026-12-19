-- HOMOLOGADO SOMENTE EM LABORATÓRIO (sintético). NÃO aplicado em produção: exige backup, autorização expressa e janela.
-- Marca como internal apenas tarefas legadas SEM clientVisibility e COM visibleToClient=false. Legado compartilhado não é tocado.
-- Idempotente (segunda execução não altera nada). Reversão: restaurar timeline de public.rotevo_task_visibility_backfill_backup.
begin;
create table if not exists public.rotevo_task_visibility_backfill_backup as
 select p.id project_id, p.data->'executionTimeline' timeline, now() at from public.planning_projects p where false;
insert into public.rotevo_task_visibility_backfill_backup
 select id, data->'executionTimeline', now() from public.planning_projects where jsonb_typeof(data->'executionTimeline')='array';
update public.planning_projects p set data=jsonb_set(p.data,'{executionTimeline}',(
 select coalesce(jsonb_agg(case when e.value->>'kind'='task' and not (e.value ? 'clientVisibility') and e.value->>'visibleToClient'='false'
   then e.value||jsonb_build_object('clientVisibility','internal') else e.value end order by o),'[]'::jsonb)
 from jsonb_array_elements(p.data->'executionTimeline') with ordinality as e(value,o)))
where jsonb_typeof(p.data->'executionTimeline')='array' and exists(select 1 from jsonb_array_elements(p.data->'executionTimeline') t where t->>'kind'='task' and not (t ? 'clientVisibility') and t->>'visibleToClient'='false');
commit;
