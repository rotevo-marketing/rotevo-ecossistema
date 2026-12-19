begin;

alter table public.clients
  add column trashed_at timestamptz,
  add column lifecycle_previous_status text;
alter table public.planning_projects
  add column trashed_at timestamptz,
  add column lifecycle_previous_status text;

create table public.directory_lifecycle_events (
  id bigint generated always as identity primary key,
  record_kind text not null check (record_kind in ('client', 'project')),
  record_id uuid not null,
  actor_id uuid not null,
  action text not null check (action in ('pause','activate','archive','trash','restore','purge')),
  previous_status text not null,
  next_status text,
  occurred_at timestamptz not null default clock_timestamp()
);
alter table public.directory_lifecycle_events enable row level security;
revoke all on public.directory_lifecycle_events from public, anon, authenticated;
create index directory_lifecycle_events_record on public.directory_lifecycle_events (record_kind, record_id, occurred_at desc);

-- Prevent legacy service-backed handlers, direct PostgREST requests and cascades
-- from deleting a root record outside the lifecycle transaction.
create function public.rotevo_directory_delete_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_setting('rotevo.directory_purge', true) is distinct from tg_relid::text or old.trashed_at is null then
    raise exception using errcode = '42501', message = 'Only the directory lifecycle may purge this record';
  end if;
  return old;
end;
$$;
create trigger directory_delete_guard before delete on public.clients for each row execute function public.rotevo_directory_delete_guard();
create trigger directory_delete_guard before delete on public.planning_projects for each row execute function public.rotevo_directory_delete_guard();

-- Browser users cannot query trashed projects or update trashed root records.
-- Client reads still support independently managed projects and existing client_id links.
-- The service-backed directory uses the administrative authorization and RPC.
create policy directory_clients_no_trash_updates on public.clients as restrictive for update to anon, authenticated
  using (trashed_at is null) with check (trashed_at is null);
create policy directory_projects_not_trashed on public.planning_projects as restrictive for all to anon, authenticated
  using (trashed_at is null) with check (trashed_at is null);
revoke delete on public.clients, public.planning_projects from anon, authenticated;

create function public.rotevo_directory_lifecycle(
  p_actor uuid, p_kind text, p_id uuid, p_action text, p_expected timestamptz, p_confirm_purge boolean default false
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  root regclass;
  record_before jsonb;
  was text;
  remembered text;
  next_status text;
  removed_at timestamptz;
  changed_at timestamptz;
  fk record;
  linked boolean;
  result jsonb;
begin
  if not exists (
    select 1 from public.profiles p join public.team_members m on m.user_id = p.id
    where p.id = p_actor and p.role = 'strategist' and m.role = 'admin' and m.active
  ) then raise insufficient_privilege; end if;

  root := case p_kind when 'client' then 'public.clients'::regclass
                     when 'project' then 'public.planning_projects'::regclass end;
  if root is null or p_action is null or p_id is null or p_expected is null then raise invalid_parameter_value; end if;

  execute format('select to_jsonb(t) from %s t where id = $1 for update', root) into record_before using p_id;
  if record_before is null then raise no_data_found; end if;
  if (record_before->>'updated_at')::timestamptz is distinct from p_expected then
    raise exception 'Stale directory record';
  end if;
  if record_before->>'slug' = 'demo' or (p_kind = 'project' and exists (
    select 1 from public.clients c where c.id = (record_before->>'client_id')::uuid and c.slug = 'demo'
  )) then raise insufficient_privilege; end if;

  was := record_before->>'status';
  remembered := record_before->>'lifecycle_previous_status';
  removed_at := (record_before->>'trashed_at')::timestamptz;
  changed_at := clock_timestamp();

  if p_action = 'purge' then
    if removed_at is null or p_confirm_purge is distinct from true then raise exception 'Purge requires trash and explicit confirmation'; end if;

    -- Check all inbound constraints, including CASCADE and NO ACTION, in every schema.
    -- A root row lock blocks concurrent FK inserts until this transaction finishes.
    for fk in
      select c.conrelid::regclass as relation,
        string_agg(format('d.%I = t.%I', a.attname, b.attname), ' and ' order by k.ord) as predicate
      from pg_constraint c
      cross join lateral unnest(c.conkey, c.confkey) with ordinality k(child_col, parent_col, ord)
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.child_col
      join pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.parent_col
      where c.contype = 'f' and c.confrelid = root
      group by c.oid, c.conrelid
    loop
      execute format('select exists (select 1 from %s d join %s t on %s where t.id = $1)', fk.relation, root, fk.predicate)
        into linked using p_id;
      if linked then raise foreign_key_violation; end if;
    end loop;

    -- Preserve references stored outside foreign keys. Only empty project shells
    -- and clients without an avatar can be physically purged.
    if (p_kind = 'client' and (
          nullif(record_before->>'cover_image_url', '') is not null
          or exists (select 1 from storage.objects o where o.bucket_id = 'planning-covers'
            and split_part(o.name, '/', 1) = record_before->>'slug')
        ))
       or (p_kind = 'project' and coalesce(record_before->'data', '{}'::jsonb) - 'planningStructureVersion' - 'coverImageUrl' not in ('{}'::jsonb, 'null'::jsonb))
       or (p_kind = 'project' and (nullif(record_before->'data'->>'coverImageUrl', '') is not null
          or record_before->>'published_at' is not null or remembered in ('published', 'archived:published'))) then
      raise foreign_key_violation;
    end if;
    perform set_config('rotevo.directory_purge', root::oid::text, true);
    execute format('delete from %s where id = $1', root) using p_id;
    perform set_config('rotevo.directory_purge', '', true);
    result := jsonb_build_object('id', p_id);
  else
    next_status := case
      when p_action = 'pause' and p_kind = 'client' and was = 'active' and removed_at is null then 'paused'
      when p_action = 'activate' and p_kind = 'client' and was = 'paused' and removed_at is null then 'active'
      when p_action = 'archive' and was <> 'archived' and removed_at is null then 'archived'
      when p_action = 'trash' and removed_at is null then 'archived'
      when p_action = 'restore' and was = 'archived' and (removed_at is null or changed_at < removed_at + interval '720 hours')
        then coalesce(remembered, case p_kind when 'client' then 'active' else 'draft' end)
    end;
    if next_status is null then raise exception 'Invalid transition'; end if;
    -- Restoring from trash returns to the archive if the record was archived on entry.
    if p_action = 'restore' and removed_at is not null and remembered like 'archived:%' then
      next_status := 'archived';
      remembered := nullif(substr(remembered, 10), '');
    elsif p_action = 'trash' and was = 'archived' then
      remembered := 'archived:' || coalesce(remembered, '');
    elsif p_action in ('archive', 'trash') then
      remembered := was;
    else
      remembered := null;
    end if;
    execute format('update %s set status = $1, updated_at = $2, trashed_at = $3, lifecycle_previous_status = $4 where id = $5 returning jsonb_build_object(''id'',id,''status'',status,''updated_at'',updated_at,''trashed_at'',trashed_at)', root)
      into result using next_status, changed_at, case when p_action = 'trash' then changed_at end, remembered, p_id;
  end if;

  insert into public.directory_lifecycle_events(record_kind, record_id, actor_id, action, previous_status, next_status)
    values (p_kind, p_id, p_actor, p_action, was, next_status);
  return result;
end;
$$;

revoke all on function public.rotevo_directory_lifecycle(uuid,text,uuid,text,timestamptz,boolean) from public, anon, authenticated;
grant execute on function public.rotevo_directory_lifecycle(uuid,text,uuid,text,timestamptz,boolean) to service_role;

-- A new company and its draft commit together. Existing company selection takes
-- the same row lock as lifecycle transitions before the planning is inserted.
create function public.rotevo_create_v5_draft(
  p_client_id uuid, p_client_name text, p_client_slug text, p_title text,
  p_slug text, p_description text, p_data jsonb
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  company public.clients%rowtype;
  project_id uuid;
begin
  if p_client_id is null then
    perform pg_advisory_xact_lock(hashtextextended('rotevo-directory-client:' || lower(p_client_name), 0));
    if exists (select 1 from public.clients where lower(trim(name)) = lower(p_client_name) or slug = p_client_slug) then
      raise unique_violation;
    end if;
    insert into public.clients (name, slug) values (p_client_name, p_client_slug) returning * into company;
  else
    select * into company from public.clients where id = p_client_id for update;
    if not found or company.status = 'archived' or company.trashed_at is not null then raise no_data_found; end if;
  end if;

  insert into public.planning_projects (client_id, title, slug, description, status, data)
    values (company.id, p_title, p_slug, p_description, 'draft', p_data)
    returning id into project_id;
  return jsonb_build_object('id', project_id, 'clientSlug', company.slug);
end;
$$;

revoke all on function public.rotevo_create_v5_draft(uuid,text,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.rotevo_create_v5_draft(uuid,text,text,text,text,text,jsonb) to service_role;


-- Availability gates reuse the operational permission functions already called
-- by direct PostgREST readers, preserving their existing tenant/assignment rules.
create function rotevo_operations.directory_client_open(p_client uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.clients c where c.id=p_client and c.status<>'archived' and c.trashed_at is null);
$$;
revoke all on function rotevo_operations.directory_client_open(uuid) from public,anon,authenticated;
grant execute on function rotevo_operations.directory_client_open(uuid) to authenticated;

create policy directory_active_client_read on public.clients as restrictive for select to authenticated
 using ((status<>'archived' and trashed_at is null) or
  not exists(select 1 from public.profiles u where u.id=(select auth.uid()) and u.role='client'));
create policy directory_active_project_read on public.planning_projects as restrictive for select to authenticated
 using (status<>'archived' and (
  not exists(select 1 from public.profiles u where u.id=(select auth.uid()) and u.role='client')
  or rotevo_operations.directory_client_open(client_id)
 ));
create policy directory_open_client_workspace on public.client_workspaces as restrictive for select to authenticated
 using (rotevo_operations.directory_client_open(client_id));

alter function rotevo_operations.can_read_project(uuid) rename to can_read_project_before_directory;
revoke all on function rotevo_operations.can_read_project_before_directory(uuid) from public,anon,authenticated,service_role;
grant execute on function rotevo_operations.can_read_project_before_directory(uuid) to authenticated,service_role;
create function rotevo_operations.can_read_project(p_project uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.planning_projects p join public.profiles u on u.id=auth.uid()
 where p.id=p_project and p.trashed_at is null and p.status<>'archived'
   and (u.role<>'client' or rotevo_operations.directory_client_open(p.client_id)))
 and rotevo_operations.can_read_project_before_directory(p_project);
$$;
revoke all on function rotevo_operations.can_read_project(uuid) from public,anon;
grant execute on function rotevo_operations.can_read_project(uuid) to authenticated,service_role;

create policy directory_open_editorial_project on public.editorial_approvals as restrictive for select to authenticated
 using (rotevo_operations.can_read_project(project_id));
create policy directory_open_editorial_idea_project on public.editorial_idea_approvals as restrictive for select to authenticated
 using (rotevo_operations.can_read_project(project_id));

alter function rotevo_workflow.client_action_journey_access(uuid,text,boolean) rename to client_action_journey_access_before_directory;
create function rotevo_workflow.client_action_journey_access(p_id uuid,p_role text,p_write boolean)
returns rotevo_workflow.client_action_assignments language plpgsql set search_path='' as $$
declare a rotevo_workflow.client_action_assignments;
begin
 a := rotevo_workflow.client_action_journey_access_before_directory(p_id,p_role,p_write);
 if not exists(select 1 from public.planning_projects p where p.id=a.project_id and p.status<>'archived'
   and p.trashed_at is null and rotevo_operations.directory_client_open(p.client_id))
 then raise insufficient_privilege; end if;
 return a;
end;
$$;
revoke all on function rotevo_workflow.client_action_journey_access(uuid,text,boolean) from public,anon,authenticated;

alter function rotevo_workflow.can_view_event_v2(uuid,uuid) rename to can_view_event_before_directory;
create function rotevo_workflow.can_view_event_v2(p_user uuid,p_event uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from rotevo_workflow.operational_events e
   join public.planning_projects p on p.id=e.project_id join public.profiles u on u.id=p_user
   where e.id=p_event and p.status<>'archived' and p.trashed_at is null
   and (u.role<>'client' or rotevo_operations.directory_client_open(p.client_id)))
 and rotevo_workflow.can_view_event_before_directory(p_user,p_event);
$$;
revoke all on function rotevo_workflow.can_view_event_v2(uuid,uuid) from public,anon,authenticated;

alter function rotevo_finance.client_snapshot() rename to client_snapshot_before_directory;
revoke all on function rotevo_finance.client_snapshot_before_directory() from public,anon,authenticated;
create function rotevo_finance.client_snapshot()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='client'
   and rotevo_operations.directory_client_open(p.client_id)) then raise insufficient_privilege; end if;
 return rotevo_finance.client_snapshot_before_directory();
end;
$$;
revoke all on function rotevo_finance.client_snapshot() from public,anon;
grant execute on function rotevo_finance.client_snapshot() to authenticated;


alter function public.rotevo_client_action_list(uuid) set schema rotevo_workflow;
alter function rotevo_workflow.rotevo_client_action_list(uuid) rename to client_action_list_before_directory;
revoke all on function rotevo_workflow.client_action_list_before_directory(uuid) from public,anon,authenticated;
create function public.rotevo_client_action_list(p_project_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.planning_projects p where p.id=p_project_id
   and p.status<>'archived' and p.trashed_at is null
   and rotevo_operations.directory_client_open(p.client_id))
 then raise insufficient_privilege; end if;
 return rotevo_workflow.client_action_list_before_directory(p_project_id);
end;
$$;
revoke all on function public.rotevo_client_action_list(uuid) from public,anon;
grant execute on function public.rotevo_client_action_list(uuid) to authenticated;

commit;
