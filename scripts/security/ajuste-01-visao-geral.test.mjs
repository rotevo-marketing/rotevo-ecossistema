import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const rd=(p)=>fs.readFileSync(new URL("../../"+p,import.meta.url),"utf8");

test("avatares de notificacoes e conversas sao assinados pelo backend de cada arquivo (Supabase ou R2)",()=>{
 for(const file of ["src/app/api/workflow/notifications/route.ts","src/app/api/collaboration/messages/route.ts"]){
  const s=rd(file);
  assert.match(s,/storage_backend/,file);
  assert.match(s,/signedUrl\(/,file);
  assert.doesNotMatch(s,/storage\.from\("rotevo-private"\)\.createSignedUrls/,file+" nao pode assinar somente no Supabase");
 }
});
test("busca global consulta o servidor com o mesmo escopo de acesso dos projetos",()=>{
 const r=rd("src/app/api/admin/search/route.ts"),p=rd("src/app/api/admin/projects/route.ts");
 for(const rule of [/profile\?\.role!=="strategist"/,/rotevo_password_reset_required/,/team_project_assignments/,/projects\.read/,/trashed_at/])assert.match(r,rule);
 assert.match(r,/executionTimeline/);assert.match(r,/editorialCalendar/);assert.match(r,/marketingCampaigns/);
 assert.match(r,/archivedAt/);assert.match(r,/deletedAt/);
 assert.match(p,/team_project_assignments/);
});
test("busca global: estados de carregamento, vazio e falha, com debounce e minimo de 2 caracteres",()=>{
 const s=rd("src/Components/admin/GlobalSearchCreate.tsx");
 assert.match(s,/term\.length<2/);assert.match(s,/setTimeout\([^]*300\)/);
 assert.match(s,/Buscando…/);assert.match(s,/Nenhum resultado para/);assert.match(s,/Tentar novamente/);
});
test("menu Criar tem somente as 4 opcoes e nao oferece Novo planejamento",()=>{
 const s=rd("src/Components/admin/GlobalSearchCreate.tsx");
 const labels=[...s.matchAll(/label:"([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(labels,["Nova tarefa","Novo conteúdo","Nova campanha","Nova reunião"]);
 assert.doesNotMatch(s,/Novo planejamento/);
 const page=rd("src/app/admin/page.tsx");
 for(const prop of ['createRequest={requestFor("task")}','createRequest={requestFor("content")}','createRequest={requestFor("campaign")}','createRequest={requestFor("meeting")}'])assert.ok(page.includes(prop),prop);
});
test("tabelas: coluna Cliente some quando agrupado por cliente e mostra foto, nome e acesso ao ambiente quando nao agrupado",()=>{
 const s=rd("src/Components/admin/CentralTarefas.tsx");
 assert.match(s,/showClientColumn&&<col/);
 assert.match(s,/key==="project"\?showClientColumn/);
 assert.match(s,/showClientColumn&&<td data-task-column="project"/);
 assert.match(s,/clientEnvironmentHref\(client\.slug,"summary"\)/);
});
