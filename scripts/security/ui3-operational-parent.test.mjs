import assert from "node:assert/strict";
import test from "node:test";
import {validOperationalParentChanges} from "../../src/lib/security/operationalParent.ts";
import {projectForClient} from "../../src/lib/security/projectForClient.ts";

const parent={id:"parent",kind:"task",title:"Tarefa principal",visibleToClient:true};
const content={id:"content",title:"Conteúdo compartilhado",visibleToClient:true,status:"awaiting_client"};
const base={executionTimeline:[parent],editorialCalendar:[content],portalModules:["execution","content"]};
const child={id:"child",title:"Atividade interna",kind:"task",status:"planned",visibleToClient:false,clientVisibility:"confidential",operationalParent:{type:"task",id:"parent"}};
const withChild=(task=child)=>({...base,executionTimeline:[parent,task]});
test("linked internal task and editorial activity use exactly one canonical task",()=>{
 assert.equal(validOperationalParentChanges(base,withChild()),true);
 assert.equal(validOperationalParentChanges(base,withChild({...child,operationalParent:{type:"content",id:"content"}})),true);
});
test("new relations require a pre-existing active parent of the same project and explicit confidentiality",()=>{
 for(const row of [
  {...child,operationalParent:{type:"task",id:"other-tenant"}},
  {...child,operationalParent:{type:"task",id:"child"}},
  {...child,operationalParent:{type:"content",id:"parent"}},
  {...child,visibleToClient:true},
  {...child,preparedClientAction:{}}
 ])assert.equal(validOperationalParentChanges(base,withChild(row)),false);
 assert.equal(validOperationalParentChanges({executionTimeline:[]},withChild()),false);
 assert.equal(validOperationalParentChanges(base,{...withChild(),executionTimeline:[{...parent,archivedAt:"2026-12-04"},child]}),false);
});
test("record edits and archival preserve origin; reparenting and erasing a link are rejected",()=>{
 assert.equal(validOperationalParentChanges(withChild(),withChild({...child,status:"completed"})),true);
 assert.equal(validOperationalParentChanges(withChild(),{...withChild(),executionTimeline:[{...parent,archivedAt:"2026-12-04"},child]}),true);
 assert.equal(validOperationalParentChanges(withChild(),withChild({...child,operationalParent:{type:"content",id:"content"}})),false);
 assert.equal(validOperationalParentChanges(withChild(),withChild({...child,operationalParent:undefined})),false);
});
test("the client projection excludes internal subtasks and their relationship",()=>{
 const projected=projectForClient({id:"project",client_id:"client",title:"Projeto",slug:"projeto",description:null,status:"draft",updated_at:"2026-12-04",data:withChild()});
 const json=JSON.stringify(projected);
 assert.ok(json.includes(content.title));
 assert.ok(!json.includes(child.title));
 assert.ok(!json.includes("operationalParent"));
});
