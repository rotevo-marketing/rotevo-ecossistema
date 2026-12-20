import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const base=new URL("../../src/",import.meta.url);
const admin=readFileSync(new URL("app/admin/page.tsx",base),"utf8");
const menu=readFileSync(new URL("Components/admin/AdminUserMenu.tsx",base),"utf8");
const tasks=readFileSync(new URL("Components/admin/CentralTarefas.tsx",base),"utf8");
test("admin header uses account menu with profile display name",()=>{
 assert.match(admin,/AdminUserMenu email=\{userEmail\} name=\{userName\} avatarUrl=\{userAvatar\}/);
 assert.match(admin,/\.select\("role,full_name"\)/);
});
test("account menu offers password change and logout",()=>{
 assert.match(menu,/auth\.updateUser\(\{password\}\)/);
 assert.match(menu,/password\.length<12/);
 assert.match(menu,/password!==confirm/);
 assert.match(menu,/onLogout\(\)/);
});
test("task status chips are semantically distinct and keep AA text contrast",()=>{
 const rows=[...tasks.matchAll(/\{id:"(\w+)",name:"([^"]+)",chip:"bg-\[(#[0-9A-Fa-f]{6})\] text-\[(#[0-9A-Fa-f]{6})\]",bar:"bg-\[(#[0-9A-Fa-f]{6})\]"\}/g)].map(m=>({id:m[1],name:m[2],bg:m[3],fg:m[4],bar:m[5]}));
 assert.deepEqual(rows.map(r=>r.id),["planned","in_progress","blocked","completed","cancelled"]);
 const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4);return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]};
 const ratio=(x,y)=>{const [hi,lo]=[lum(x),lum(y)].sort((m,n)=>n-m);return (hi+0.05)/(lo+0.05)};
 for(const r of rows)assert.ok(ratio(r.bg,r.fg)>=4.5,r.name+" contraste "+ratio(r.bg,r.fg).toFixed(2));
 const by=Object.fromEntries(rows.map(r=>[r.id,r]));
 const distinct=["planned","in_progress","completed","cancelled"].map(id=>by[id].bg+by[id].bar);
 assert.equal(new Set(distinct).size,4);
 assert.equal(by.blocked.bg,by.in_progress.bg); // "Aguardando" compartilha o tom de atencao de "Em andamento" por decisao de design
});

test("password change recovers from network errors and re-enables controls",()=>{
 assert.match(menu,/catch\{/);
 assert.match(menu,/Falha de conexão ao alterar a senha/);
 assert.match(menu,/finally\{/);
 assert.match(menu,/setBusy\(false\)/);
});

// Menu da conta: contrato textual substituido por teste de comportamento em account-menu-behavior.test.cjs (Escape, clique fora, foco, aria-expanded).
test("in-progress projects are included in production counts and filters",()=>{
 // "Rascunho" inclui projetos em andamento: so some quando o projeto esta publicado; "Publicado" exige status publicado.
 assert.match(admin,/statusFilter==="draft"&&project\.status==="published"\)return false/);
 assert.match(admin,/statusFilter==="published"&&project\.status!=="published"\)return false/);
 assert.match(admin,/inProgressProjects=listedProjects\.filter\(project=>project\.status!=="published"\)\.length/); // em producao = tudo que ainda nao foi publicado (draft e in_progress)
});

test("admin profile photo is optional and uses the existing account menu",()=>{
 assert.match(admin,/\.select\("avatar_url"\)/);
 assert.match(admin,/setUserAvatar\(/);
 assert.match(menu,/profileAvatar/);
 assert.match(readFileSync(new URL("Components/operations/AccountMenuFrame.tsx",base),"utf8"),/avatarUrl&&failedAvatar!==avatarUrl\?<img/);
 assert.match(menu,/useAccountProfile/);
 assert.match(menu,/<AccountProfileButton\/>/);
 assert.match(readFileSync(new URL("Components/operations/AccountMenuFrame.tsx",base),"utf8"),/initials/);
});
test("tasks dashboard includes today's deadlines and meeting agenda",()=>{
 assert.match(tasks,/Minha visão do dia/);
 assert.match(tasks,/Reuniões hoje/);
 assert.match(tasks,/todayAppointments/);
 assert.match(tasks,/setDeadline\("today"\)/);
 assert.match(tasks,/setDeadline\("overdue"\)/);
 assert.match(tasks,/clientVisibility:"internal"/); // tarefas novas nascem internas (chave explicita; legado visibleToClient=false tambem e privado)
});

test("daily tasks layout does not render escaped newline artifacts",()=>{
 assert.doesNotMatch(tasks,/\\\\n\s*<div/);
 assert.doesNotMatch(tasks,/\\\\n\s*<\/section>/);
});
test("failed admin API loads show a retry rather than false zero project totals",()=>{
 assert.match(admin,/errorMessage && !isLoading && <div role="alert"/);
 assert.match(admin,/onClick=\{\(\)=>void loadAdminData\(\)\}/);
 assert.match(admin,/workspaceTab==="projects" && !errorMessage &&/);
});

test("central task table preserves six meaningful columns and Monday-like working controls",()=>{
 for(const col of ["Tarefa","Cliente","Responsável","Situação","Prioridade","Prazo"])assert.ok(tasks.includes('"'+col+'"'),col);
 for(const term of ["Criar tarefa","Filtrar projeto","Filtrar responsável","Filtrar prioridade","Pesquisar tarefas","Ordenar tarefas","Kanban","Ocultar colunas","Filtrar por pessoa","Agrupar tarefas por"])assert.ok(tasks.includes(term),term);
 assert.match(tasks,/role="option" aria-selected=\{value==="all"\}/);
 assert.match(tasks,/href=\{projectLink\(project\)\}/);
 assert.match(tasks,/clientVisibility:"internal"/); // tarefas novas nascem internas (chave explicita; legado visibleToClient=false tambem e privado)
 assert.match(tasks,/expectedUpdatedAt:project.updated_at/);
 assert.match(tasks,/\/api\/admin\/project\/update/);
});

test("task details open from list and kanban and save through protected project API",()=>{
 assert.match(tasks,/openDetails\(\{task,project,client\}\)\}/);
 assert.match(tasks,/x\.assignments\?setAssignmentKey\(keyOf\(x\)\):openDetails\(x\)\}/);
 assert.match(tasks,/aria-label="Detalhes da tarefa"/);
 assert.match(tasks,/onClick=\{\(\)=>void saveDetails\(\)\}/);
 assert.match(tasks,/visibleToClient:detailDraft\.clientVisibility==="project"/);
 assert.match(tasks,/clientVisibility:detailDraft\.clientVisibility/);
 assert.match(tasks,/expectedUpdatedAt:project.updated_at/);
 assert.match(tasks,/validHttps\(driveUrl\)/);
 assert.match(tasks,/u.protocol==="https:"&&!u.username&&!u.password/);
 assert.match(tasks,/Material no Google Drive/);
});
test("task operations use the selected official Tabler icons",()=>{
 const icons=readFileSync(new URL("Components/RotevoTablerIcon.tsx",base),"utf8");
 for(const icon of ["square-rounded-plus","search","filter","user-check","folder","arrows-sort","list","layout-kanban","calendar-week","flag","link","message-circle","circle-check","view-360-arrow","history","x"])assert.ok(icons.includes('"'+icon+'"'),icon);
 for(const icon of ["square-rounded-plus","search","filter","arrows-sort","calendar-week","flag","folder","user-check","link","message-circle","x"])assert.ok(tasks.includes('name="'+icon+'"'),icon);
 assert.match(tasks,/\{value:"list",label:"Lista",icon:"list"\},\{value:"board",label:"Kanban",icon:"layout-kanban"\}/); // alternancia de visao via OperationalViewSwitcher
});

test("task title visibly behaves as a clickable detail opener",()=>{
 assert.match(tasks,/openDetails\(\{task,project,client\}\)\} className="group inline-flex max-w-full cursor-pointer/);
 assert.match(tasks,/focus-visible:outline-2/);
 assert.match(tasks,/openDetails\(\{task,project,client\}\)/);
 assert.match(tasks,/openDetails\(x\)/);
});
test("shared tasks remain opt-in and editorial decisions do not auto-complete execution",()=>{
 assert.match(tasks,/visibleToClient:detailDraft\.clientVisibility==="project"/);
 assert.match(tasks,/clientVisibility:detailDraft\.clientVisibility/);
 assert.match(tasks,/clientVisibility:"internal"/); // tarefas novas nascem internas (chave explicita; legado visibleToClient=false tambem e privado)
 assert.match(tasks,/linkedContent=selected/);
 assert.match(tasks,/item\.relatedTaskId===selected\.task\.id/);
 assert.match(tasks,/approvalRows\.find/);
 assert.match(tasks,/decision\.comment/);
 assert.match(tasks,/Compartilhar a tarefa com o cliente não cria uma publicação automaticamente/);
});

test("admin navigation keeps consistent project lifecycle order on desktop and mobile",()=>{
 const ids=["overview","clients","projects","onboarding","tasks","meetings","content","campaigns","team","finance"];
 const positions=ids.map(id=>admin.indexOf('{id:"'+id+'",label:'));
 assert.ok(positions.every(n=>n>=0),"all tabs are present");
 assert.ok(positions.every((n,i)=>i===0||n>positions[i-1]),"tabs follow approved sequence");
 assert.match(admin,/group\.items\.map\(item=><button/);assert.match(admin,/GROUPED_NAV\.flatMap\(g=>g\.items\)\.map\(item=><button/);
 assert.match(admin,/workspaceTab==="campaigns"/);
 assert.match(admin,/<CampaignsHub projects=/);
 assert.doesNotMatch(admin,/Área reservada para acompanhar campanhas/);
});
test("nav icons use official consistent Tabler selections",()=>{
 const icons=readFileSync(new URL("Components/RotevoTablerIcon.tsx",base),"utf8");
 for(const icon of ["users","users-group","list-check","calendar","currency-dollar","rocket","lifebuoy"]){
   assert.ok(icons.includes('"'+icon+'"'),icon);
   assert.ok(admin.includes('icon:"'+icon+'"'),icon);
 }
});
