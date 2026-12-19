import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {clientTaskVisible,projectClientTask,recordTaskPrivacy} from "../../src/lib/security/clientTaskPolicy.ts";
const base={id:"t1",title:"Tarefa",kind:"task"};
test("tarefa legada sem clientVisibility continua visivel (compartilhamento existente preservado)",()=>{
 assert.equal(clientTaskVisible(base),true);
});
test("tarefa interna e confidencial nunca saem para o cliente",()=>{
 assert.equal(clientTaskVisible({...base,clientVisibility:"internal"}),false);
 assert.equal(clientTaskVisible({...base,clientVisibility:"confidential"}),false);
 assert.equal(clientTaskVisible({...base,clientVisibility:"project"}),true);
 assert.equal(projectClientTask({...base,clientVisibility:"internal"}),null);
});
test("tarefa nova criada pelo servidor nasce interna mesmo sem campo enviado",()=>{
 const next={executionTimeline:[{...base}]};
 assert.equal(recordTaskPrivacy({executionTimeline:[]},next,"u1"),true);
 assert.equal(next.executionTimeline[0].clientVisibility,"internal");
 assert.equal(clientTaskVisible(next.executionTimeline[0]),false);
});
test("progresso do cliente conta apenas etapas compartilhadas",()=>{
 const p=projectClientTask({...base,clientVisibility:"project",checklist:[
  {id:"a",text:"Interna",done:true},{id:"b",text:"Interna 2",done:false},
  {id:"c",text:"Compartilhada",done:true,visibleToClient:true},{id:"d",text:"Compartilhada 2",done:false,visibleToClient:true}]});
 assert.deepEqual(p.progress,{completed:1,total:2});
 assert.equal(p.checklist.length,2);
 assert.equal(JSON.stringify(p).includes("Interna"),false);
});
test("sem etapas compartilhadas nao ha contagem de etapas internas",()=>{
 const p=projectClientTask({...base,clientVisibility:"project",checklist:[{id:"a",text:"Interna",done:true}]});
 assert.equal(p.progress,undefined);
});
test("migrations novas sao aditivas (sem drop, delete ou truncate)",()=>{
 for(const f of ["20261219130000_notification_audience_team.sql","20261219140000_client_initiated_requests.sql"]){
  const sql=readFileSync(new URL("../../supabase/migrations/"+f,import.meta.url),"utf8").toLowerCase();
  assert.doesNotMatch(sql,/\bdrop\s+(table|column|schema)|\btruncate\b|\bdelete\s+from\b/);
 }
});
test("RPC de solicitacao do cliente valida vinculo, search_path vazio e nao e executavel por anon",()=>{
 const sql=readFileSync(new URL("../../supabase/migrations/20261219140000_client_initiated_requests.sql",import.meta.url),"utf8");
 assert.match(sql,/security definer/);assert.match(sql,/set search_path=''/);
 assert.match(sql,/client_users/);assert.match(sql,/revoke all on function public\.rotevo_client_request_create\(uuid,text,text,text,date,text\) from public,anon/);
});
