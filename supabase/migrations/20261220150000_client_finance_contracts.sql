-- Portal do Cliente: expõe ao cliente SOMENTE os próprios contratos (título, vigência, valor mensal, dia de vencimento, situação).
-- Altera SOMENTE rotevo_finance.client_snapshot_before_directory(); o wrapper client_snapshot() (verificação de cliente ativo no diretório) permanece intacto.
-- Reversível: reaplicar a definição anterior de client_snapshot_before_directory() (sem a chave 'contracts').
-- Uso restrito: laboratório local até autorização expressa de publicação.
begin;
CREATE OR REPLACE FUNCTION rotevo_finance.client_snapshot_before_directory()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 select client_id into cid from public.profiles where id=auth.uid() and role='client';
 if cid is null then raise insufficient_privilege; end if;
 if exists(select 1 from public.client_workspaces w where w.client_id=cid and not (w.data->'modules' ? 'finance')) then raise insufficient_privilege;end if;
 return jsonb_build_object(
 'invoices',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'title',i.title,'category',i.category,'competence',i.competence,'due_date',i.due_date,'amount_cents',i.amount_cents,'cancelled',i.cancelled,'paid_cents',(select coalesce(sum(amount_cents),0) from rotevo_finance.settlements where invoice_id=i.id and not reversed)) order by i.due_date),'[]') from rotevo_finance.invoices i where i.client_id=cid and i.direction='in'),
 'settlements',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'invoice_id',s.invoice_id,'amount_cents',s.amount_cents,'paid_on',s.paid_on) order by s.paid_on desc),'[]') from rotevo_finance.settlements s join rotevo_finance.invoices i on i.id=s.invoice_id where i.client_id=cid and i.direction='in' and not s.reversed),
 'contracts',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'start_date',c.start_date,'end_date',c.end_date,'monthly_cents',c.monthly_cents,'due_day',c.due_day,'status',c.status) order by c.start_date desc),'[]') from rotevo_finance.contracts c where c.client_id=cid),
 'campaigns',rotevo_finance.campaigns(cid));
end $function$;
commit;
