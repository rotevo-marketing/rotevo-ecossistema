import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
test("navigation uses shared neutral tokens and straight rail across scopes",()=>{
 const css=read("src/app/rotevo-ui3.css");
 for(const token of ["--rv-nav-selected:#F1F2F5","--rv-nav-rail-width:2px","--rv-nav-radius:0px","border-radius:0!important","background-image:none!important"]) assert.ok(css.includes(token),token);
 for(const selector of [".rv-ui2-sidebar .rv-ui2-nav-item",".pw-global-nav .rv-ui2-nav-item",".rv-ui3-mobile-nav button",'nav[aria-label="Navegação do portal"]','nav[aria-label="Etapas do planejamento"]',".planning-view-switch button"]) assert.ok(css.includes(selector),selector);
 const module=read("src/Components/strategic-editor/PlanningV5.module.css");
 assert.ok(module.includes("var(--rv-nav-selected, #F1F2F5)"));
 const shell=read("src/Components/admin/planning-shell-refinement.css");
 assert.ok(shell.includes("width:var(--rv-nav-rail-width); border-radius:0"));
});
test("client identity is primary, photo sizes responsive, navigation and publishing retained",()=>{
 const page=read("src/app/admin/planejamentos/[clientSlug]/page.tsx");
 assert.ok(page.includes("<h1>{client?.name || project.title}</h1>"));
 assert.ok(page.includes('className="pw-project-client">{project.title}'));
 assert.ok(page.includes("section=projects&client="));
 assert.ok(page.includes("handlePublish"));
 const css=read("src/Components/admin/planning-shell-refinement.css");
 for(const value of ["width:76px;height:76px","width:64px;height:64px","font-size:clamp(20px,2vw,24px)","font-size:16px"]) assert.ok(css.includes(value),value);
});
test("deployment automation remains disabled",()=>assert.equal(JSON.parse(read("vercel.json")).git.deploymentEnabled,false));
