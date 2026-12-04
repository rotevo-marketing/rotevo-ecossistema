import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
const url="http://127.0.0.1:54321";
assert.equal(process.env.API_URL,url);
const auth={persistSession:false,autoRefreshToken:false};
const admin=createClient(url,process.env.SERVICE_ROLE_KEY,{auth});
async function must(p,label){const {data,error}=await p;assert.equal(error,null,label+": "+(error?.message??""));return data;}
async function actor(label){
 const email=label+"-"+randomUUID()+"@synthetic.invalid",password="Local-only-"+randomUUID();
 const {user}=await must(admin.auth.admin.createUser({email,password,email_confirm:true}),"synthetic account");
 const db=createClient(url,process.env.ANON_KEY,{auth});
 await must(db.auth.signInWithPassword({email,password}),"local session");
 return {id:user.id,email,db};
}
const team=await actor("team"),client=await actor("client"),other=await actor("other");
await must(admin.from("profiles").insert({id:team.id,email:team.email,full_name:"Equipe sintética",role:"strategist"}),"team profile");
await must(admin.from("team_members").insert({user_id:team.id,display_name:"Equipe sintética",role:"admin",active:true}),"team membership");
async function tenant(a){
 const id=randomUUID();
 await must(admin.from("clients").insert({id,name:"Cliente sintético",slug:"lab-"+id}),"tenant");
 await must(admin.rpc("rotevo_provision_client_profile",{p_user_id:a.id,p_client_id:id,p_full_name:"Cliente sintético",p_email:a.email,p_enroll_notifications:false}),"client profile");
 await must(admin.from("client_workspaces").insert({client_id:id,data:{modules:["execution","content"],contracts:[],folders:[]}}),"workspace");
 return id;
}
const tenantId=await tenant(client);await tenant(other);
const project=randomUUID();
await must(admin.from("planning_projects").insert({id:project,client_id:tenantId,title:"Projeto sintético",slug:"lab-"+project,status:"draft",data:{portalModules:["execution","content"],executionTimeline:[{id:"task-1",title:"Origem sintética",kind:"task",status:"planned",visibleToClient:true}],editorialCalendar:[{id:"content-1",title:"Conteúdo sintético",version:"01",visibleToClient:true,status:"idea"}]}}),"project");
const step=randomUUID();
const args={p_project_id:project,p_resource_type:"task",p_resource_id:"task-1",p_resource_version:null,p_client_user_id:client.id,p_action_type:"custom",p_instructions:"Executar atividade sintética",p_due_date:"2027-01-05",p_request_key:"lab-"+randomUUID(),p_priority:"normal",p_subtask:{title:"Subtarefa sintética",startDate:"2027-01-04",checklist:[{id:step,text:"Preparar material",done:false}]}};
const rpc=(actor,name,params)=>actor.db.rpc(name,params);
const assignment=await must(rpc(team,"rotevo_client_subtask_create",args),"create");
assert.ok(assignment.id);
const details={p_assignment_id:assignment.id,p_project_id:project};
const change={...details,p_step_id:step,p_expected_done:false,p_done:true};
async function denied(actor,name,params,code){const {error}=await rpc(actor,name,params);assert.equal(error?.code,code,name+" denied");}
await denied(other,"rotevo_client_subtask_details",details,"42501");
await denied(other,"rotevo_client_subtask_checklist",change,"42501");
await denied(team,"rotevo_client_subtask_checklist",change,"42501");
const updated=await must(rpc(client,"rotevo_client_subtask_checklist",change),"toggle");
assert.equal(updated.checklist[0].done,true);
await must(rpc(client,"rotevo_client_subtask_checklist",change),"replay toggle");
const replay=await must(rpc(team,"rotevo_client_subtask_create",args),"replay create after progress");
assert.equal(replay.id,assignment.id);
for(const a of [team,client]){
 const result=await must(rpc(a,"rotevo_client_subtask_details",details),"details");
 assert.equal(result.subtask.checklist[0].done,true);
 assert.equal(result.status,"pending");
 const events=result.history.filter(e=>e.kind==="checklist_changed");
 assert.equal(events.length,1);
 assert.equal(events[0].stepId,step);
 assert.equal(events[0].previousDone,false);
 assert.equal(events[0].done,true);
}
const legacyArgs={...args,p_request_key:"legacy-"+randomUUID()};delete legacyArgs.p_subtask;
const legacy=await must(rpc(team,"rotevo_client_action_create_with_priority",legacyArgs),"legacy create");
const rows=await must(rpc(client,"rotevo_client_subtask_list",{p_project_id:project}),"client projection");
assert.equal(rows.find(r=>r.id===legacy.id).subtask,null);
assert.equal(rows.find(r=>r.id===assignment.id).subtask.title,args.p_subtask.title);
const teamRows=await must(rpc(team,"rotevo_project_client_subtasks",{p_project_id:project}),"team projection");
assert.equal(teamRows.find(r=>r.id===assignment.id).subtask.checklist[0].done,true);
await denied(other,"rotevo_client_subtask_list",{p_project_id:project},"42501");
const editorial=await must(rpc(team,"rotevo_client_subtask_create",{...args,p_resource_type:"content",p_resource_id:"content-1",p_resource_version:"01",p_request_key:"editorial-"+randomUUID()}),"editorial subtask");
assert.ok(editorial.id);
console.log("PASS: local persistence, legacy, both origins, tenant isolation, checklist audit and replay.");
