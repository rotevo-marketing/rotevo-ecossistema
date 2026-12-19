-- Apply transactionally before enabling the new client overview. No data changes.
begin;
create function public.rotevo_editorial_pending_for_self(p_project_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
 with authorized as (
  select p.id,p.client_id,p.data
  from public.planning_projects p
  join public.profiles u on u.id=auth.uid() and u.role='client' and u.client_id=p.client_id
  join auth.users a on a.id=u.id and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())
  where p.id=p_project_id and p.status not in ('closed','cancelled','archived')
    and coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')<>'true'
    and coalesce(a.raw_app_meta_data->>'rotevo_password_reset_required','false')<>'true'
    and exists (select 1 from public.client_users cu where cu.client_id=p.client_id and cu.user_id=u.id)
    and (jsonb_typeof(p.data->'portalModules') is distinct from 'array' or p.data->'portalModules' ? 'content')
    and exists (select 1 from public.client_workspaces w where w.client_id=p.client_id
      and jsonb_typeof(w.data->'modules')='array' and w.data->'modules' ? 'content')
 ), items as (
  select p.id,p.client_id,j.item,count(*) over(partition by p.id,j.item->>'id') as matches,
   case when j.item->>'status'='awaiting_client' then 'final' else 'idea' end as phase
  from authorized p cross join lateral jsonb_array_elements(case when jsonb_typeof(p.data->'editorialCalendar')='array'
    then p.data->'editorialCalendar' else '[]'::jsonb end) j(item)
 ), eligible as (
  select i.* from items i
  left join rotevo_workflow.editorial_designated_approvers d on d.project_id=i.id and d.phase=i.phase and d.revoked_at is null
  where i.matches=1 and i.item->>'visibleToClient'='true' and coalesce(i.item->>'archivedAt','')=''
   and coalesce(i.item->>'deletedAt','')='' and i.item->>'id' ~ '^[A-Za-z0-9_-]{1,80}$'
   and length(btrim(i.item->>'version')) between 1 and 30
   and i.item->>'status' in ('idea','idea_pending','awaiting_client')
   and (d.approver_user_id=auth.uid() or (d.approver_user_id is null and 1=(select count(*)
     from public.client_users cu join public.profiles u on u.id=cu.user_id and u.client_id=cu.client_id and u.role='client'
     where cu.client_id=i.client_id)))
   and (i.item->>'status'<>'idea' or exists(select 1 from rotevo_workflow.approval_requests r
     where r.project_id=i.id and r.resource_type='content' and r.resource_id=i.item->>'id'
      and r.resource_version=i.item->>'version' and r.phase=i.phase and r.status='pending'))
   and not exists(select 1 from rotevo_workflow.approval_requests r where r.project_id=i.id and r.resource_type='content'
     and r.resource_id=i.item->>'id' and r.resource_version=i.item->>'version' and r.phase=i.phase and r.status<>'pending')
   and not exists(select 1 from public.editorial_idea_approvals e where i.phase='idea' and e.project_id=i.id
     and e.content_id=i.item->>'id' and e.content_version=i.item->>'version')
   and not exists(select 1 from public.editorial_approvals e where i.phase='final' and e.project_id=i.id
     and e.content_id=i.item->>'id' and e.content_version=i.item->>'version')
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',item->>'id','version',item->>'version','phase',phase,
   'title',coalesce(nullif(item->>'title',''),'Conteúdo'),'dueDate',item->>'publishDate','priority',item->>'priority')
   order by item->>'id'),'[]'::jsonb) from eligible
$$;
revoke all on function public.rotevo_editorial_pending_for_self(uuid) from public, anon;
grant execute on function public.rotevo_editorial_pending_for_self(uuid) to authenticated;
commit;

