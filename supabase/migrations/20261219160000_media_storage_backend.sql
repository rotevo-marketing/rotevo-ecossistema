-- Armazenamento hibrido de midia: registra em qual destino cada arquivo LEVE esta guardado.
-- Aditiva e reversivel; todos os registros existentes permanecem em 'supabase'. Nenhum dado e movido.
-- Material pesado (video longo, gravacao bruta) nao e armazenado: e referenciado por link externo no item editorial.
alter table public.project_assets add column if not exists storage_backend text not null default 'supabase';
alter table public.project_assets drop constraint if exists project_assets_storage_backend_check;
alter table public.project_assets add constraint project_assets_storage_backend_check check(storage_backend in ('supabase','r2'));
