
create extension if not exists pg_cron with schema pg_catalog;
create schema if not exists rotevo_maintenance;
revoke all on schema rotevo_maintenance from public, anon, authenticated;
create or replace function rotevo_maintenance.purge_expired_project_trash()
returns table(projects_updated integer,tasks_removed integer,contents_removed integer,protected_by_messages integer)
language plpgsql
security invoker
set search_path = pg_catalog, public, rotevo_maintenance
as $body$
declare
  r record;
  original jsonb;
  next_data jsonb;
  original_items jsonb;
  remaining_items jsonb;
  item_key text;
  kind text;
  before_count integer;
  after_count integer;
  blocked integer;
  updated_count integer := 0;
  deleted_tasks integer := 0;
  deleted_contents integer := 0;
  protected_count integer := 0;
begin
  for r in
    select id,data from public.planning_projects
    where data ? 'executionTimeline' or data ? 'editorialCalendar'
    for update
  loop
    original := r.data;
    next_data := original;
    foreach item_key in array array['executionTimeline','editorialCalendar'] loop
      if jsonb_typeof(next_data->item_key) <> 'array' then continue; end if;
      kind := case item_key when 'executionTimeline' then 'task' else 'content' end;
      original_items := next_data->item_key;
      before_count := jsonb_array_length(original_items);

      select count(*) into blocked
      from jsonb_array_elements(original_items) as e(item)
      where coalesce(e.item->>'deletedAt','') <> ''
        and pg_catalog.pg_input_is_valid(e.item->>'deletedAt','timestamp with time zone')
        and (e.item->>'deletedAt')::timestamptz <= now() - interval '7 days'
        and exists (
          select 1 from public.rotevo_collaboration_messages msg
          where msg.project_id = r.id
            and msg.resource_type = kind
            and msg.resource_id = e.item->>'id'
        );
      protected_count := protected_count + blocked;

      select coalesce(jsonb_agg(e.item order by e.pos),'[]'::jsonb)
      into remaining_items
      from jsonb_array_elements(original_items) with ordinality as e(item,pos)
      where not (
         coalesce(e.item->>'deletedAt','') <> ''
         and pg_catalog.pg_input_is_valid(e.item->>'deletedAt','timestamp with time zone')
         and (e.item->>'deletedAt')::timestamptz <= now() - interval '7 days'
         and not exists (
           select 1 from public.rotevo_collaboration_messages msg
           where msg.project_id = r.id
             and msg.resource_type = kind
             and msg.resource_id = e.item->>'id'
         )
      );
      after_count := jsonb_array_length(remaining_items);
      if after_count <> before_count then
        next_data := jsonb_set(next_data,array[item_key],remaining_items,false);
        if kind='task' then
          deleted_tasks := deleted_tasks + (before_count-after_count);
        else
          deleted_contents := deleted_contents + (before_count-after_count);
        end if;
      end if;
    end loop;
    if next_data is distinct from original then
      update public.planning_projects set data=next_data where id=r.id;
      updated_count := updated_count + 1;
    end if;
  end loop;
  projects_updated := updated_count;
  tasks_removed := deleted_tasks;
  contents_removed := deleted_contents;
  protected_by_messages := protected_count;
  return next;
end
$body$;
revoke all on function rotevo_maintenance.purge_expired_project_trash() from public, anon, authenticated;
comment on function rotevo_maintenance.purge_expired_project_trash()
is 'Permanently deletes only trash items past 7 full days; preserves archived items and items with collaboration messages. Not exposed to browser roles.';
select cron.schedule(
  'rotevo-expired-trash-7d',
  '15 3 * * *',
  'select * from rotevo_maintenance.purge_expired_project_trash();'
);

