-- Alinha a regra de banco à política da aplicação (clientTaskPolicy.ts, decisão de 19/12/2026):
-- tarefa só chega ao cliente com clientVisibility='project' ou, no legado, campo ausente.
-- 'internal' e 'confidential' nunca saem. Antes, 'internal' passava (apenas 'confidential' era barrada).
-- Idempotente; apenas restringe. Não altera dados.
create or replace function rotevo_workflow.client_resource_visible(p_type text,p_resource jsonb)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(p_resource)='object'
 and coalesce(p_resource->>'deletedAt','')='' and coalesce(p_resource->>'archivedAt','')=''
 and case when p_type='task' and p_resource->>'kind'='task'
  then coalesce(p_resource->>'clientVisibility','project')='project'
  else p_resource->>'visibleToClient'='true' end,false)
$$;
revoke all on function rotevo_workflow.client_resource_visible(text,jsonb) from public,anon;
grant execute on function rotevo_workflow.client_resource_visible(text,jsonb) to authenticated,service_role;
