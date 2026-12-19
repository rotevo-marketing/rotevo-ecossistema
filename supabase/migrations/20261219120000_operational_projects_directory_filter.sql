-- Integracao AJ3 + correcao editorial: a projecao operacional do portal nao pode listar
-- planejamentos em lixeira/arquivados (AJ3). Aplicar SOMENTE apos 20261208203000 e 20261205213000,
-- em homologacao e com autorizacao expressa. Reversao: recriar a funcao sem os dois filtros.
begin;
create or replace function public.rotevo_client_operational_projects(p_client_id uuid)
returns table(id uuid,client_id uuid,title text,slug text,description text,status text,updated_at timestamptz,data jsonb)
language sql stable
set search_path = ''
as $fn$
 select p.id,p.client_id,p.title::text,p.slug::text,p.description::text,
        p.status::text,p.updated_at,
        jsonb_build_object(
          'portalModules',p.data->'portalModules',
          'coverImageUrl',p.data->'coverImageUrl',
          'deliverySchedule',p.data->'deliverySchedule',
          'planningStages',p.data->'planningStages',
          'executionTimeline',p.data->'executionTimeline',
          'editorialCalendar',p.data->'editorialCalendar',
          'operationalAgenda',p.data->'operationalAgenda',
          'marketingCampaigns',p.data->'marketingCampaigns',
          'onboardingChecklist',p.data->'onboardingChecklist',
          'planningStructureVersion',p.data->'planningStructureVersion',
          'ecosystem2027',coalesce(p.data->'ecosystem2027' not in
            ('null'::jsonb,'false'::jsonb,'0'::jsonb,'""'::jsonb),false)
        )
 from public.planning_projects p
 where p.client_id=p_client_id and p.trashed_at is null and p.status is distinct from 'archived'
 order by p.updated_at desc;
$fn$;
revoke all on function public.rotevo_client_operational_projects(uuid) from public,anon,authenticated;
grant execute on function public.rotevo_client_operational_projects(uuid) to service_role;
commit;
