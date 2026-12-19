-- Armazenamento hibrido de midia: registra em qual destino cada arquivo LEVE esta guardado.
-- Aditiva e reversivel; todos os registros existentes permanecem em 'supabase'. Nenhum dado e movido.
-- Material pesado (video longo, gravacao bruta) nao e armazenado: e referenciado por link externo no item editorial.
alter table public.project_assets add column if not exists storage_backend text not null default 'supabase';
alter table public.project_assets drop constraint if exists project_assets_storage_backend_check;
alter table public.project_assets add constraint project_assets_storage_backend_check check(storage_backend in ('supabase','r2'));

-- Controle de consumo: totais de armazenamento por escopo, somente leitura e somente para o servidor.
create or replace function public.rotevo_media_usage(p_client_id uuid default null,p_project_id uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'global_bytes',coalesce(sum(size_bytes),0),
  'global_count',count(*),
  'r2_bytes',coalesce(sum(size_bytes) filter(where storage_backend='r2'),0),
  'client_bytes',coalesce(sum(size_bytes) filter(where p_client_id is not null and client_id=p_client_id),0),
  'project_bytes',coalesce(sum(size_bytes) filter(where p_project_id is not null and project_id=p_project_id),0))
 from public.project_assets;
$$;
revoke all on function public.rotevo_media_usage(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rotevo_media_usage(uuid,uuid) to service_role;
