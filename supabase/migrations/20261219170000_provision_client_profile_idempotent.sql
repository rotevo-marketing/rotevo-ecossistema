-- Rotevo: formaliza no repositório a função de provisionamento de perfil de cliente
-- (já aplicada no remoto pela migration reconciliada 20261119165924). Idempotente:
-- create or replace + revoke/grant reaplicáveis. Não altera dados nem políticas.
-- Regras preservadas: somente service_role, search_path vazio, lock por usuário,
-- cliente ativo obrigatório, e-mail conferido em auth.users, sem troca de escopo
-- e sem reativar notificações revogadas em reexecuções.
create or replace function public.rotevo_provision_client_profile(
 p_user_id uuid,p_client_id uuid,p_full_name text,p_email text,p_enroll_notifications boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing public.profiles%rowtype;
begin
 if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'Service only' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 if p_user_id is null or p_client_id is null or p_full_name is null or p_email is null
 or length(btrim(p_email)) not between 3 and 320
 or not exists(select 1 from public.clients where id=p_client_id and status='active')
 or not exists(select 1 from auth.users where id=p_user_id and lower(email)=lower(p_email))
 or length(btrim(p_full_name)) not between 1 and 200 then
 raise exception 'Invalid client identity' using errcode='22023';end if;
 select * into existing from public.profiles where id=p_user_id for update;
 if found and (existing.role is distinct from 'client' or existing.client_id is distinct from p_client_id)
 then raise exception 'Identity already belongs to another scope' using errcode='42501';end if;
 if exists(select 1 from public.client_users where user_id=p_user_id and client_id<>p_client_id)
 then raise exception 'Conflicting client association' using errcode='42501';end if;
 insert into public.profiles(id,full_name,email,role,client_id,updated_at)
 values(p_user_id,p_full_name,p_email,'client',p_client_id,clock_timestamp()) on conflict(id) do nothing;
 insert into public.client_users(client_id,user_id) values(p_client_id,p_user_id) on conflict(client_id,user_id) do nothing;
 -- Replayed provisioning must never override an intentional notification revocation.
 if p_enroll_notifications then
  insert into rotevo_workflow.notification_pilot_users(user_id,enabled) values(p_user_id,true)
  on conflict(user_id) do nothing;
 end if;
 return jsonb_build_object('userId',p_user_id,'clientId',p_client_id);
end $$;
revoke all on function public.rotevo_provision_client_profile(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.rotevo_provision_client_profile(uuid,uuid,text,text,boolean) to service_role;
