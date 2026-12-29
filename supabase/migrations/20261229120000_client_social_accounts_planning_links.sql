-- Rotevo: arquitetura relacional de clientes (aprovada em 2026-12-29).
-- Cria SOMENTE duas tabelas aditivas: client_social_accounts e client_planning_links.
-- Não altera nem remove clients, planning_projects, editorial_approvals ou qualquer dado existente.
-- Idempotente (create ... if not exists / drop policy if exists). Não executa backfill (script separado).
-- Fonte principal de escrita: estas tabelas. O JSON legado (planning_projects.data.socialProfiles e
-- .planningExternalLink) permanece intacto como origem de leitura/backfill e nunca é apagado.
-- Fallback legado (aplicado pelo servidor): só vale para cliente SEM nenhuma linha nestas tabelas;
-- registros removidos ficam como linha inativa/removida e, por isso, nunca reaparecem pelo legado.
-- Rollback seguro: implantar de novo a versão anterior da aplicação. As tabelas não precisam ser
-- apagadas (uma versão antiga simplesmente as ignora) e nenhum registro novo é perdido.
-- Uso restrito: laboratório até autorização expressa para produção.
begin;

create or replace function public.rotevo_client_registry_touch() returns trigger
language plpgsql set search_path='' as $$
begin new.updated_at:=clock_timestamp();return new;end $$;

create table if not exists public.client_social_accounts(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.clients(id) on delete restrict,
 channel text not null check(char_length(btrim(channel)) between 1 and 40),
 display_name text not null default '' check(char_length(display_name)<=120),
 handle text not null default '' check(char_length(handle)<=60 and handle !~ '[[:space:]@]'),
 url text check(url is null or (url ~ '^https://[^[:space:]]+$' and char_length(url)<=2048)),
 active boolean not null default true,
 legacy_ids text[] not null default '{}',
 source text not null default 'app' check(source in ('app','backfill')),
 created_by uuid,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 constraint client_social_accounts_identity check(handle<>'' or btrim(display_name)<>'')
);
-- Prevenção de duplicidade: mesma conta (canal + username, ou canal + nome quando não há username) por cliente.
create unique index if not exists client_social_accounts_unique_identity
 on public.client_social_accounts(client_id,lower(btrim(channel)),(case when handle<>'' then 'h:'||lower(handle) else 'n:'||lower(btrim(display_name)) end));
create index if not exists client_social_accounts_client_channel on public.client_social_accounts(client_id,channel);
create index if not exists client_social_accounts_legacy_ids on public.client_social_accounts using gin(legacy_ids);
drop trigger if exists client_social_accounts_touch on public.client_social_accounts;
create trigger client_social_accounts_touch before update on public.client_social_accounts for each row execute function public.rotevo_client_registry_touch();

create table if not exists public.client_planning_links(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.clients(id) on delete restrict,
 url text not null check(url ~ '^https://[^[:space:]]+$' and char_length(url)<=2048),
 title text check(title is null or char_length(title)<=120),
 shared_with_client boolean not null default false,
 status text not null default 'active' check(status in ('active','removed','conflict','discarded')),
 legacy_project_id uuid,
 source text not null default 'app' check(source in ('app','backfill')),
 created_by uuid,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
-- No máximo um link ativo por cliente. Conflitos (vários links legados) ficam como linhas 'conflict' até resolução.
create unique index if not exists client_planning_links_one_active on public.client_planning_links(client_id) where status='active';
create unique index if not exists client_planning_links_legacy_project on public.client_planning_links(client_id,legacy_project_id) where legacy_project_id is not null;
create index if not exists client_planning_links_client on public.client_planning_links(client_id,status);
drop trigger if exists client_planning_links_touch on public.client_planning_links;
create trigger client_planning_links_touch before update on public.client_planning_links for each row execute function public.rotevo_client_registry_touch();

alter table public.client_social_accounts enable row level security;
alter table public.client_planning_links enable row level security;
revoke all on public.client_social_accounts,public.client_planning_links from public,anon,authenticated;
grant all on public.client_social_accounts,public.client_planning_links to service_role;
-- Cliente enxerga apenas colunas públicas das próprias contas ativas e do próprio link ativo compartilhado.
grant select(id,client_id,channel,display_name,handle,url,active) on public.client_social_accounts to authenticated;
grant select(id,client_id,url,title) on public.client_planning_links to authenticated;
drop policy if exists "client reads own active social accounts" on public.client_social_accounts;
create policy "client reads own active social accounts" on public.client_social_accounts for select to authenticated
 using(active and exists(select 1 from public.client_users u where u.client_id=client_social_accounts.client_id and u.user_id=(select auth.uid())));
drop policy if exists "client reads own shared planning link" on public.client_planning_links;
create policy "client reads own shared planning link" on public.client_planning_links for select to authenticated
 using(status='active' and shared_with_client and exists(select 1 from public.client_users u where u.client_id=client_planning_links.client_id and u.user_id=(select auth.uid())));

commit;
