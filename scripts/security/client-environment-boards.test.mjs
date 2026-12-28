import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const rd=p=>readFileSync(p,"utf8");

test("Ambiente do Cliente: abas por URL reaproveitam os hubs existentes, sem dados nem fluxos novos",()=>{
 const shell=rd("src/Components/admin/ClientEnvironmentShell.tsx"),page=rd("src/app/admin/page.tsx"),dir=rd("src/Components/admin/ClientsDirectory.tsx");
 for(const id of ["summary","onboarding","planning","content","tasks","meetings","portal"])assert.match(shell,new RegExp('id:"'+id+'"'));
 assert.match(shell,/\/admin\?section=clients&client=.*&tab=/);
 assert.match(shell,/role="tablist"/);assert.match(shell,/ArrowRight/);assert.match(shell,/aria-selected/);
 assert.match(page,/\/\^\[a-z0-9-\]\{1,120\}\$\/i\.test\(slug\)/,"slug validado antes de usar");
 for(const hub of ["AdminOnboardingHub projects={mine","EditorialManager projects={mine","CentralTarefas projects={mine","AdminMeetingsHub","ClientPortalPreview clientId"])assert.ok(page.includes(hub),hub);
 assert.match(dir,/Abrir ambiente do cliente/);
});
test("Ver como cliente: somente leitura, usa a projecao do Portal e checa permissao por projeto",()=>{
 const r=rd("src/app/api/admin/client-preview/route.ts"),c=rd("src/Components/admin/ClientPortalPreview.tsx");
 assert.match(r,/projectForClient\(p, modules\)/);assert.match(r,/authorizeProject\(me, row\.id\)/);
 assert.match(r,/me\.profile\.role !== "strategist" \|\| !me\.member\?\.active\) return failure\(403\)/);
 assert.doesNotMatch(r,/export async function (POST|PUT|PATCH|DELETE)/);
 assert.doesNotMatch(c,/request\([^)]*"(POST|PUT|PATCH|DELETE)"/);
 assert.match(c,/somente leitura/i);
});
test("Kanban reorganiza os mesmos itens e abre o mesmo detalhe de aprovacao; Feed global removido",()=>{
 const cal=rd("src/Components/cliente/EditorialCalendar.tsx"),b=rd("src/Components/cliente/EditorialBoards.tsx");
 assert.match(cal,/<EditorialBoards [\s\S]*rows=\{filteredItems\} mode="kanban"/);
 assert.match(cal,/value:"kanban",label:"Kanban"/);assert.doesNotMatch(cal,/value:"feed"/);
 assert.match(cal,/value:"month",label:"Mês"/);assert.match(cal,/value:"list",label:"Lista"/);
 assert.match(b,/onSelect\(keyOf\(r\)\)/);
 assert.doesNotMatch(b,/(onStatusChange|"PATCH"|"DELETE"|decision)/,"as visoes nao alteram estado nem decidem");
 assert.doesNotMatch(b,/Feed simulado/);
});
test("atividade mostra cartao compacto e a janela dedicada reutiliza a aprovacao existente",()=>{
 const cal=rd("src/Components/cliente/EditorialCalendar.tsx"),p=rd("src/Components/cliente/PublicationExperience.tsx");
 assert.match(cal,/<PublicationSimulation /);assert.match(cal,/<PublicationViewer /);assert.doesNotMatch(cal,/<EditorialPreview /);
 assert.match(p,/Visualizar publicação/);assert.match(p,/Anexar mídia/);assert.match(p,/EditorialDecision/);
 assert.match(p,/não são resultados reais/);assert.doesNotMatch(p,/\b\d+\s*(curtidas|likes)/i);
});
test("solicitacao do cliente avisa a equipe no mesmo commit da criacao, sem novo tipo de evento",()=>{
 const m=rd("supabase/migrations/20261219140000_client_initiated_requests.sql"),bell=rd("src/Components/shared/WorkflowNotificationBell.tsx");
 assert.ok(m.indexOf("client_action_emit_event")>m.indexOf("updated_at=v_now where id=v_project.id"));
 assert.match(m,/team_members m where m\.active and \(m\.role='admin'/);assert.match(m,/'item_ready',v_uid,v_recipient/);
 assert.match(bell,/startsWith\("cr-"\)\)return "Nova solicitação do cliente"/);
});
test("favicon usa o azul da marca e mantem o simbolo",()=>{
 const s=rd("src/app/icon.svg");assert.match(s,/fill="#0073EA"/);assert.doesNotMatch(s,/#6D35F5/i);assert.match(s,/<path fill="#FFFFFF"/);
});
