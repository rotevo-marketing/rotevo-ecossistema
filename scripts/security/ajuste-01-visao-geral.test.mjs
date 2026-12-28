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

// Ajuste 02 — Central de Tarefas
import {readFileSync as _read} from "node:fs";
const _central=_read(new URL("../../src/Components/admin/CentralTarefas.tsx",import.meta.url),"utf8");
const _create=_read(new URL("../../src/Components/admin/ClientActionCreate.tsx",import.meta.url),"utf8");
test("ajuste 02: Kanban com colunas unicas e menus da barra fecham fora/Esc",()=>{
 assert.match(_central,/boardStageMap/);
 for(const name of ["Pendente","Em andamento","Aguardando","Em revisão","Em ajustes","Concluída"])assert.ok(_central.includes('name:"'+name+'"'),name);
 assert.doesNotMatch(_central,/"internal-"\+/);
 assert.match(_central,/data-toolbar-root/);
 assert.match(_central,/event\.key==="Escape"\)closeAll/);
 assert.match(_central,/view==="board"\?filtered/);
});
test("ajuste 02: subtarefa do cliente seleciona conta unica, esconde tipo de entrega e padroniza materiais",()=>{
 assert.match(_create,/users\.length===1\)setRecipient/);
 assert.match(_create,/Opções avançadas · forma de entrega/);
 assert.doesNotMatch(_create,/<label className="block text-xs font-medium">Tipo de entrega/);
 assert.match(_create,/Link de referência adicional/);
});

test("ajuste 02: arrastar e soltar reutilizavel respeita transicoes e nao contorna validacao",()=>{
 const ws=_read(new URL("../../src/Components/shared/OperationalWorkspace.tsx",import.meta.url),"utf8");
 assert.match(ws,/export function useBoardDrag/);
 assert.match(ws,/Ele voltou para a coluna anterior/);
 assert.match(_central,/useBoardDrag\(\{canMove:dragRefusal,onMove:dragMove/);
 assert.match(_central,/updateTask\(item\.project,item\.task,\{status:internalColumnStatus\[column\]\}\)/); // dependencias e conclusao preservadas
 assert.match(_central,/moveClientAction\(assigned,column,currentUserId!\)/);
 assert.match(_central,/intent:column==="adjust"\?"adjust":"validate"/); // ajustes/validacao exigem o dialogo existente
 assert.match(_central,/Aprovações são tratadas pelo fluxo de validação/);
 assert.doesNotMatch(_central,/column==="cancelled"[^;]*moveClientAction/);
});

test("Ajuste 03: Kanban de Conteudo move so entre etapas manuais, sem aprovar nem publicar", async()=>{
 const {readFile}=await import("node:fs/promises");
 const boards=await readFile(new URL("../../src/Components/cliente/EditorialBoards.tsx",import.meta.url),"utf8");
 assert.match(boards,/useBoardDrag/);
 assert.match(boards,/dropStatus:Record<string,string>=\{ideas:"idea",production:"production",review:"review"\}/);
 assert.doesNotMatch(boards,/dropStatus[^\n]*(approved|scheduled|published|awaiting_client)/);
});

test("Ajuste 03B: capa de video so em formatos de video, com validacao de proporcao e mesma versao", ()=>{
 const m=rd("src/Components/admin/EditorialMediaEditor.tsx");
 assert.match(m,/videoFormat&&s\.kind==="video"&&s\.asset&&<VideoCover/);
 assert.match(m,/Usar um quadro do vídeo/);assert.match(m,/Enviar capa personalizada do vídeo/);
 assert.match(m,/Math\.abs\(w\/h-rw\/rh\)/);
 const mgr=rd("src/Components/admin/EditorialManager.tsx");
 assert.match(mgr,/mediaChanged/);
});
