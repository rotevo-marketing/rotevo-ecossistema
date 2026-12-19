-- Homologação em laboratório (dados sintéticos; tudo em transação com rollback).
-- Uso: psql -v ON_ERROR_STOP=1 -f provision_client_profile_test.sql
begin;
create temp table _r(t text, ok boolean);
do $t$
declare u uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); c1 uuid; c2 uuid; r jsonb; ok boolean;
begin
 select id into c1 from public.clients where status='active' order by id limit 1;
 select id into c2 from public.clients where status='active' and id<>c1 order by id limit 1;
 insert into auth.users(id,email,instance_id,aud,role) values
  (u,'sint-'||u||'@rotevo-teste.invalid','00000000-0000-0000-0000-000000000000','authenticated','authenticated'),
  (u2,'sint-'||u2||'@rotevo-teste.invalid','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
 -- 1) chamador sem service_role é negado
 perform set_config('request.jwt.claims','{"role":"authenticated"}',true);
 begin perform public.rotevo_provision_client_profile(u,c1,'Sintético','sint-'||u||'@rotevo-teste.invalid',true); ok:=false;
 exception when sqlstate '42501' then ok:=true; end; insert into _r values('nega nao-service',ok);
 perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 -- 2) e-mail divergente
 begin perform public.rotevo_provision_client_profile(u,c1,'S','outro@rotevo-teste.invalid',false); ok:=false;
 exception when sqlstate '22023' then ok:=true; end; insert into _r values('email divergente rejeitado',ok);
 -- 3) provisiona e reexecuta (idempotente)
 r:=public.rotevo_provision_client_profile(u,c1,'Sintético','sint-'||u||'@rotevo-teste.invalid',true);
 r:=public.rotevo_provision_client_profile(u,c1,'Sintético','sint-'||u||'@rotevo-teste.invalid',true);
 insert into _r values('reexecucao idempotente',(select count(*) from public.profiles where id=u)=1 and (select count(*) from public.client_users where user_id=u)=1);
 -- 4) revogação de notificação não é revertida por replay
 update rotevo_workflow.notification_pilot_users set enabled=false where user_id=u;
 perform public.rotevo_provision_client_profile(u,c1,'Sintético','sint-'||u||'@rotevo-teste.invalid',true);
 insert into _r values('replay nao reativa notificacao',(select enabled from rotevo_workflow.notification_pilot_users where user_id=u)=false);
 -- 5) outro cliente para mesma identidade é negado
 if c2 is not null then
  begin perform public.rotevo_provision_client_profile(u,c2,'Sintético','sint-'||u||'@rotevo-teste.invalid',false); ok:=false;
  exception when sqlstate '42501' then ok:=true; end; insert into _r values('troca de escopo negada',ok);
 end if;
 -- 6) perfil existente não-cliente é negado
 insert into public.profiles(id,full_name,email,role) values(u2,'Equipe','sint-'||u2||'@rotevo-teste.invalid','staff');
 begin perform public.rotevo_provision_client_profile(u2,c1,'X','sint-'||u2||'@rotevo-teste.invalid',false); ok:=false;
 exception when sqlstate '42501' then ok:=true; end; insert into _r values('perfil staff nao vira cliente',ok);
 -- 7) privilégios: anon/authenticated/public sem execute
 insert into _r values('sem execute para anon/authenticated',
  not has_function_privilege('anon','public.rotevo_provision_client_profile(uuid,uuid,text,text,boolean)','execute')
  and not has_function_privilege('authenticated','public.rotevo_provision_client_profile(uuid,uuid,text,text,boolean)','execute')
  and has_function_privilege('service_role','public.rotevo_provision_client_profile(uuid,uuid,text,text,boolean)','execute'));
end $t$;
select t, case when ok then 'PASS' else 'FAIL' end as resultado from _r;
do $c$ begin if exists(select 1 from _r where not ok) then raise exception 'FALHAS na homologacao'; end if; end $c$;
rollback;
