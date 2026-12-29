import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
const sql=read("supabase/migrations/20261229120000_client_social_accounts_planning_links.sql");
test("migration cria somente as duas tabelas aprovadas, com RLS e sem apagar dados",()=>{
 assert.match(sql,/create table if not exists public\.client_social_accounts/);
 assert.match(sql,/create table if not exists public\.client_planning_links/);
 assert.doesNotMatch(sql,/client_profiles_legal/);
 assert.doesNotMatch(sql,/drop table|delete from|truncate|alter table public\.(clients|planning_projects|editorial_approvals)/i);
 assert.match(sql,/alter table public\.client_social_accounts enable row level security/);
 assert.match(sql,/alter table public\.client_planning_links enable row level security/);
 assert.match(sql,/revoke all on public\.client_social_accounts,public\.client_planning_links from public,anon,authenticated/);
 assert.match(sql,/client_social_accounts_unique_identity/);
 assert.match(sql,/client_planning_links_one_active/);
 assert.match(sql,/on delete restrict/);
});
test("cliente so le colunas publicas das proprias linhas (sem legacy_ids, status ou projeto de origem)",()=>{
 assert.match(sql,/grant select\(id,client_id,channel,display_name,handle,url,active\) on public\.client_social_accounts to authenticated/);
 assert.match(sql,/grant select\(id,client_id,url,title\) on public\.client_planning_links to authenticated/);
 assert.match(sql,/status='active' and shared_with_client/);
});
test("rota do cadastro: leitura pela equipe, escrita so por administrador, cliente nao acessa",()=>{
 const r=read("src/app/api/admin/client-registry/route.ts");
 assert.match(r,/export async function GET[\s\S]*teamReader/);
 assert.match(r,/export async function POST[\s\S]*administrator\(a\.identity\)/);
 assert.doesNotMatch(r,/backfill/);
});
test("conteudo: servidor valida conta x cliente x canal x ativa; Portal le o cadastro novo; sem projeto artificial",()=>{
 assert.match(read("src/app/api/admin/project/update/route.ts"),/validatePublicationProfile\(admin,/);
 const s=read("src/lib/clientRegistry/server.ts");
 assert.match(s,/não pertence a este cliente/);assert.match(s,/não pertence a este canal/);assert.match(s,/Perfil inativo/);
 assert.doesNotMatch(s,/from\("planning_projects"\)\.(insert|upsert)/);
 assert.match(read("src/app/api/presentation/project/route.ts"),/from\("client_planning_links"\)/);
});
test("fallback legado so para cliente sem nenhuma linha; backfill nunca grava no JSON de origem",()=>{
 const s=read("src/lib/clientRegistry/server.ts");
 assert.match(s,/if\(rows\.accounts\.length\|\|rows\.links\.length\)return/);
 assert.doesNotMatch(s,/from\("planning_projects"\)\.update/);
 const script=read("scripts/lab/client-registry-backfill.mjs");
 assert.match(script,/Banco não local/);assert.match(script,/ROTEVO_BACKFILL_CONFIRM_REMOTE/);
});
