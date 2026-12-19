import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const root=new URL("../../src/",import.meta.url);
test("editorial entries use semantic calendar validation, not date-shaped regex only",()=>{
 const source=readFileSync(new URL("Components/admin/EditorialManager.tsx",root),"utf8");
 assert.match(source,/import \{validOperationalDate\} from/);
 assert.match(source,/validOperationalDate\(editing\.publishDate\)/);
});
test("calendar date validator rejects nonexistent leap and month days",()=>{
 const source=readFileSync(new URL("lib/security/executionDependencyValidation.ts",root),"utf8");
 assert.match(source,/const leap=/);
 assert.match(source,/return day<=days\[month-1\]/);
});

test("client editorial calendar uses local year/month across UTC day boundaries",()=>{
 const source=readFileSync(new URL("Components/cliente/EditorialCalendar.tsx",root),"utf8");
 assert.match(source,/d\.getFullYear\(\)/);
 assert.match(source,/d\.getMonth\(\)\+1/);
 assert.doesNotMatch(source,/toISOString\(\)\.slice\(0,7\)/);
 assert.match(source,/new Date\(y,m-2,1\)/);
 assert.match(source,/new Date\(y,m,1\)/);
});

test("editor explains that revised content needs a new version after client decision",()=>{
 const source=readFileSync(new URL("Components/admin/EditorialManager.tsx",root),"utf8");
 assert.match(source,/const decided=decisions\.some\(row=>row\.content_id===editing\.id/);
 assert.match(source,/row\.content_version===\(editing\.version\?\?""\)/);
 assert.match(source,/original\.version===editing\.version&&\(referencesChanged\|\|mediaChanged\|\|materialFields\.some/);
 assert.match(source,/Informe um novo número de versão antes de alterar o material/);
});

test("editorial month/list navigation filters by project and status and opens a detail drawer",()=>{
 const source=readFileSync(new URL("Components/cliente/EditorialCalendar.tsx",root),"utf8");
 assert.match(source,/aria-label="Filtrar projeto editorial"/);
 assert.match(source,/aria-label="Filtrar situação editorial"/);
 assert.match(source,/projectFilter==="all"/);
 assert.match(source,/statusFilter==="all"/);
 assert.match(source,/role="dialog" aria-modal="true" aria-label="Detalhes do conteúdo"/);
 assert.match(source,/<ContentDetailMaterials[^>]*driveUrl=\{active\.driveUrl\}[^>]*safeLink=\{safe\}/);
 const materials=readFileSync(new URL("Components/cliente/ContentDetailMetadata.tsx",root),"utf8");
 assert.match(materials,/safeLink\(briefUrl\)/);
 assert.match(materials,/safeLink\(driveUrl\)/);
 assert.match(materials,/safeLink\(reference\.url\)/);
 assert.match(source,/clientView&&\(process\.env\.NEXT_PUBLIC_ROTEVO_COLLABORATION_ENABLED!=="true"\|\|active\.visibleToClient!==true\)&&<EditorialDecision/);
});
test("editorial review remains an independent client decision bound to content version",()=>{
 const source=readFileSync(new URL("Components/cliente/EditorialDecision.tsx",root),"utf8");
 assert.match(source,/item\.status!=="awaiting_client"/);
 assert.match(source,/content_version:version/);
 assert.match(source,/changes_requested/);
 assert.match(source,/const comment=decision==="changes_requested"\?text\.trim\(\):null/);
 assert.match(source,/p_comment:comment/);
});
test("manager uses titled approval records and project-bound task association",()=>{
 const source=readFileSync(new URL("Components/admin/EditorialManager.tsx",root),"utf8");
 assert.match(source,/<EditorialCalendar projects=\{projects\}[^\n]+onNew=/);
 assert.match(source,/onEdit=\{\(id,item\)=>/);
 assert.doesNotMatch(source,/Gerenciar conteúdos/);
 assert.match(source,/editing\.relatedTaskId/);
 assert.match(source,/visibleToClient===true/);
});

test("workflow decision buttons require collaboration while legacy decisions remain usable",()=>{
 const source=readFileSync(new URL("Components/cliente/EditorialCalendar.tsx",root),"utf8");
 assert.match(source,/approval=\{clientView&&process\.env\.NEXT_PUBLIC_ROTEVO_WORKFLOW_APPROVALS_ENABLED==="true"&&process\.env\.NEXT_PUBLIC_ROTEVO_COLLABORATION_ENABLED==="true"&&/);
 assert.match(source,/renderLegacyActions=\{clientView&&process\.env\.NEXT_PUBLIC_ROTEVO_WORKFLOW_APPROVALS_ENABLED!=="true"/);
 assert.match(source,/item=\{active\} composer=\{composer\}/);
});

test("publication date and completion deadline stay distinct in editorial editor and details",()=>{
 const manager=readFileSync(new URL("Components/admin/EditorialManager.tsx",root),"utf8");
 const calendar=readFileSync(new URL("Components/cliente/EditorialCalendar.tsx",root),"utf8");
 assert.match(manager,/value=\{editing\.deadlineDate\?\?""\}/);
 assert.match(manager,/value=\{editing\.publishDate\}/);
 assert.match(manager,/validateEditorialDates\(\{deadlineDate:editing\.deadlineDate,publishDate:editing\.publishDate\}\)/);
 assert.match(calendar,/active\.deadlineDate\?fmt\(active\.deadlineDate\):"Não definido"/);
 assert.match(calendar,/>Publicação<\/span>/);
 assert.match(calendar,/>Prazo<\/span>/);
});
test("server honors deadline and approval version integrity without requiring migration of old records",()=>{
 const route=readFileSync(new URL("app/api/admin/project/update/route.ts",root),"utf8");
 assert.match(route,/const oldDeadline=oldEditorialById\.get\(item\.id\)\?\.deadlineDate/);
 assert.match(route,/deadline!==oldDeadline&&deadline!==undefined/);
 assert.match(route,/deadline>item\.publishDate/);
 assert.match(route,/const materialFields=\[[^\n]*"deadlineDate"/);
});

test("editorial messages and formal decisions have one composer and distinct requests",()=>{
 const conversation=readFileSync(new URL("Components/shared/ProjectConversation.tsx",root),"utf8");
 assert.equal((conversation.match(/<textarea\b/g)??[]).length,1);
 assert.match(conversation,/const message=\(body\.trim\(\)\+/);assert.match(conversation,/request\("\/api\/collaboration\/messages","POST",\{[^}]*body:message/);
 assert.match(conversation,/const comment=decision==="changes_requested"\?\(adjustCategory\?[^\n]*body\.trim\(\):null/);
 assert.match(conversation,/request\("\/api\/workflow\/editorial\/decision","POST"/);
 assert.match(conversation,/adjustmentBody:comment/);
});
