-- Solicitacao criada pelo cliente (decisao do proprietario, 19/12/2026).
-- Estado: IMPLEMENTADA EM BRANCH, HOMOLOGAR EM LABORATORIO. NAO aplicar em producao sem autorizacao expressa.
-- Reaproveita o modelo existente: a solicitacao vira uma tarefa em planning_projects.data->executionTimeline
-- com origin='client' e clientVisibility='project' (o cliente acompanha), sem tabela nova e sem tocar em dados existentes.
-- Seguranca no banco: security definer, search_path vazio, valida vinculo client_users -> projeto do proprio cliente,
-- cliente ativo, projeto ativo, tamanhos e link https; idempotente por p_request_key; linha do projeto travada (for update).
create or replace function public.rotevo_client_request_create(
 p_project_id uuid,p_title text,p_description text,p_reference_url text,p_due_date date,p_request_key text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $fn$
declare
 v_uid uuid:=auth.uid();
 v_project public.planning_projects%rowtype;
 v_id text;
 v_item jsonb;
 v_title text:=btrim(coalesce(p_title,''));
 v_desc text:=btrim(coalesce(p_description,''));
 v_url text:=nullif(btrim(coalesce(p_reference_url,'')),'');
 v_now timestamptz:=now();
 v_list jsonb;
 v_recipient uuid;
begin
 if v_uid is null then raise exception 'unauthorized' using errcode='28000'; end if;
 if coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')='true' then
  raise exception 'forbidden' using errcode='42501'; end if;
 if length(v_title) not between 3 and 160 or length(v_desc)>4000
    or p_request_key is null or length(p_request_key) not between 8 and 120
    or (v_url is not null and (length(v_url)>1000 or v_url !~* '^https://[^\s]+$'))
    or (p_due_date is not null and p_due_date<current_date-1) then
  raise exception 'invalid_request' using errcode='22023'; end if;
 select p.* into v_project from public.planning_projects p
  where p.id=p_project_id and p.trashed_at is null and p.status<>'archived'
    and exists(select 1 from public.profiles pr join public.client_users cu on cu.user_id=pr.id and cu.client_id=pr.client_id
               join public.clients c on c.id=pr.client_id
               where pr.id=v_uid and pr.role='client' and pr.client_id=p.client_id and c.status='active')
  for update of p;
 if not found then raise exception 'forbidden' using errcode='42501'; end if;
 v_id:='cr-'||substr(md5(v_uid::text||':'||p_request_key),1,20);
 v_list:=case when jsonb_typeof(v_project.data->'executionTimeline')='array' then v_project.data->'executionTimeline' else '[]'::jsonb end;
 if exists(select 1 from jsonb_array_elements(v_list) e(v) where e.v->>'id'=v_id) then
  return jsonb_build_object('id',v_id,'replayed',true); end if;
 if jsonb_array_length(v_list)>=500 then raise exception 'limit' using errcode='54000'; end if;
 v_item:=jsonb_strip_nulls(jsonb_build_object(
  'id',v_id,'kind','task','title',v_title,'description',v_desc,'status','planned','priority','normal',
  'owner','','ownerUserId','','dueDate',coalesce(p_due_date::text,''),'referenceUrl',coalesce(v_url,''),
  'driveUrl','','checklist','[]'::jsonb,'dependencies','[]'::jsonb,
  'origin','client','originUserId',v_uid::text,'requestedAt',v_now,
  'clientVisibility','project','visibleToClient',false,'clientProjectionVersion',1,
  'clientDescriptionApproved',true,'clientSummary','',
  'activityLog',jsonb_build_array(jsonb_build_object('at',v_now,'summary','Solicitação criada pelo cliente'))));
 update public.planning_projects set data=jsonb_set(coalesce(data,'{}'::jsonb),'{executionTimeline}',v_list||jsonb_build_array(v_item),true),
  updated_at=v_now where id=v_project.id;
 -- Aviso a equipe (mesma transacao): administradores ativos e membros atribuidos ao projeto com leitura de projetos.
 -- Reaproveita o evento 'item_ready'; a solicitacao do cliente se distingue pelo id "cr-" e abre como tarefa.
 for v_recipient in
  select m.user_id from public.team_members m where m.active and (m.role='admin' or (
   exists(select 1 from public.team_project_assignments a where a.user_id=m.user_id and a.project_id=v_project.id)
   and exists(select 1 from public.team_member_permissions g where g.user_id=m.user_id and g.permission in ('projects.read','editorial.read'))))
 loop
  perform rotevo_workflow.client_action_emit_event(v_project.id,'task',v_id,null,'item_ready',v_uid,v_recipient,
   'client-request:'||v_id||':'||v_recipient,pg_catalog.jsonb_build_object('phase','task','origin','client_request'));
 end loop;
 return jsonb_build_object('id',v_id,'replayed',false);
end $fn$;
revoke all on function public.rotevo_client_request_create(uuid,text,text,text,date,text) from public,anon;
grant execute on function public.rotevo_client_request_create(uuid,text,text,text,date,text) to authenticated;
