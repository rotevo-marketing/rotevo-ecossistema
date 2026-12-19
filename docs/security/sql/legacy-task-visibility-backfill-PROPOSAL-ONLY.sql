-- PROPOSTA, NÃO APLICADA. Exige backup, revisão humana do relatório de supabase/checks/task-client-visibility-audit-readonly.sql
-- e autorização expressa. Marca como 'internal' somente tarefas legadas SEM clientVisibility e COM sinal de privacidade
-- (visibleToClient=false). Tarefas legadas sem sinal (compartilhamento legítimo preservado) NÃO são tocadas.
-- Reversão: remover a chave clientVisibility dessas tarefas (listar ids antes em tabela de backup).
begin;
create table if not exists public.rotevo_task_visibility_backfill_backup as
 select p.id project_id, p.data->'executionTimeline' timeline, now() at from public.planning_projects p where false;
insert into public.rotevo_task_visibility_backfill_backup
 select id, data->'executionTimeline', now() from public.planning_projects where jsonb_typeof(data->'executionTimeline')='array';
update public.planning_projects p set data=jsonb_set(p.data,'{executionTimeline}',(
 select jsonb_agg(case when e.value->>'kind'='task' and not (e.value ? 'clientVisibility') and e.value->>'visibleToClient'='false'
   then e.value||jsonb_build_object('clientVisibility','internal') else e.value end order by o)
 from jsonb_array_elements(p.data->'executionTimeline') with ordinality as e(value,o)))
where jsonb_typeof(p.data->'executionTimeline')='array';
commit;
