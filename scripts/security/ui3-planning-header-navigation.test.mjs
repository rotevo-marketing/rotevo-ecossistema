import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");

test("the planning page shares the strategist navigation style and active indicator",()=>{
 const shell=read("src/Components/admin/PlanningAdminShell.tsx");
 const css=read("src/Components/admin/planning-shell-refinement.css");
 assert.match(shell,/className="rv-ui2-nav-item"/);
 assert.match(shell,/item\.id==="projects"\?"page":undefined/);
 assert.match(css,/\.pw-global-nav nav a\[aria-current="page"\]::before/);
 assert.match(css,/width:var\(--rv-nav-rail-width\);/);
 assert.match(css,/width:232px/);
 assert.match(css,/width:68px/);
});
test("breadcrumbs navigate to Projects and a client-scoped project search",()=>{
 const page=read("src/app/admin/planejamentos/[clientSlug]/page.tsx");
 const admin=read("src/app/admin/page.tsx");
 assert.match(page,/aria-label="Caminho do planejamento"/);
 assert.match(page,/href="\/admin\?section=projects"/);
 assert.match(page,/section=projects&client=/);
 assert.match(page,/encodeURIComponent\(client\?\.name\?\?""\)/);
 assert.match(admin,/params\.get\("section"\)==="projects"&&params\.has\("client"\)/);
 assert.match(admin,/setSearchTerm/);
});
test("single contextual header preserves distinct publish and access semantics",()=>{
 const page=read("src/app/admin/planejamentos/[clientSlug]/page.tsx");
 const planning=read("src/Components/strategic-editor/PlanningV5.tsx");
 assert.match(page,/className="planning-header-actions"/);
 assert.match(page,/DirectoryMenu label="Mais opções do planejamento"/);
 assert.match(page,/Configurar acesso/);
 assert.match(page,/onClick=\{\(\)=>setPresenting\(true\)\}/);
 assert.match(page,/preview=\{presenting \|\| planningTab === "preview"\}/);
 assert.match(page,/Abrir apresentação/);
 assert.match(page,/Leitura progressiva habilitada/);
 assert.match(page,/saveAuthorizedProjectData/);
 assert.match(page,/handlePublish\(project\.status==="published"\?"draft":"published"\)/);
 assert.match(page,/showModeSwitcher=\{false\}/);
 assert.match(planning,/showModeSwitcher = true/);
 assert.match(page,/aria-pressed=\{planningTab==="preview"\}/);
 assert.match(page,/aria-pressed=\{planningTab==="editor"\}/);
});
