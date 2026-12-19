-- Proposal only: do not apply remotely without explicit authorization.
begin;
create or replace function public.rotevo_workflow_notification_authors(p_notification_ids uuid[])
returns table(notification_id uuid,author_name text,avatar_asset_id uuid)
language sql stable security definer set search_path='' as $fn$
 select n.id,coalesce(nullif(btrim(pref.display_name),''),nullif(btrim(p.full_name),'')),pref.avatar_asset_id
 from rotevo_workflow.user_notifications n
 join rotevo_workflow.operational_events e on e.id=n.event_id
 join public.profiles p on p.id=e.actor_user_id
 left join public.user_preferences pref on pref.user_id=p.id
 where auth.uid() is not null
 and coalesce(auth.jwt()->'app_metadata'->>'rotevo_password_reset_required','false')<>'true'
 and cardinality(p_notification_ids) between 1 and 50
 and n.id=any(p_notification_ids) and n.recipient_user_id=auth.uid()
 and rotevo_workflow.can_view_event_v2(auth.uid(),e.id);
$fn$;
revoke all on function public.rotevo_workflow_notification_authors(uuid[]) from public,anon,authenticated;
grant execute on function public.rotevo_workflow_notification_authors(uuid[]) to authenticated;
commit;

