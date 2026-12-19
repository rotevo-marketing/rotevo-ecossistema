-- Tarefa legada (sem clientVisibility) marcada visibleToClient=false permanece privada, alinhando o banco à aplicação.
-- Legado sem a marca continua compartilhado. Apenas restringe; idempotente; não altera dados.
create or replace function rotevo_workflow.client_resource_visible(p_type text,p_resource jsonb)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(p_resource)='object'
 and coalesce(p_resource->>'deletedAt','')='' and coalesce(p_resource->>'archivedAt','')=''
 and case when p_type='task' and p_resource->>'kind'='task'
  then case when p_resource ? 'clientVisibility' then p_resource->>'clientVisibility'='project'
   else coalesce(p_resource->>'visibleToClient','')<>'false' end
  else p_resource->>'visibleToClient'='true' end,false)
$$;
revoke all on function rotevo_workflow.client_resource_visible(text,jsonb) from public,anon;
grant execute on function rotevo_workflow.client_resource_visible(text,jsonb) to authenticated,service_role;
