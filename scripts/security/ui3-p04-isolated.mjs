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
 await must(admin.rpc("rotevo_provision_client_profile",{p_user_id:a.id,p_client_id:id,p_full_name:"Cliente sintético",p_email:a.email,p_enroll_notifications:true}),"client profile");
 await must(admin.from("client_workspaces").insert({client_id:id,data:{modules:["execution","content"],contracts:[],folders:[]}}),"workspace");
 return id;
}
const tenantId=await tenant(client);await tenant(other);
const project=randomUUID();
await must(admin.from("planning_projects").insert({id:project,client_id:tenantId,title:"Projeto sintético",slug:"lab-"+project,status:"draft",data:{portalModules:["execution","content"],executionTimeline:[{id:"task-1",title:"Origem sintética",kind:"task",status:"planned",visibleToClient:true}],editorialCalendar:[{id:"content-1",title:"Conteúdo sintético",version:"01",visibleToClient:true,status:"idea"}]}}),"project");
const args={p_project_id:project,p_resource_type:"task",p_resource_id:"task-1"};
const rpc=(a,name,params={})=>a.db.rpc(name,params);
const candidates=await must(rpc(team,"rotevo_workflow_mention_candidates",args),"first-message team candidates");
assert.ok(candidates.some(x=>x.user_id===client.id));assert.ok(!candidates.some(x=>x.user_id===other.id));
const own=await must(rpc(client,"rotevo_workflow_mention_candidates",args),"first-message client candidates");assert.ok(own.some(x=>x.user_id===team.id));
assert.deepEqual(await must(rpc(other,"rotevo_workflow_mention_candidates",args),"foreign candidates"),[]);
const message=await must(admin.from("rotevo_collaboration_messages").insert({project_id:project,resource_type:"task",resource_id:"task-1",author_user_id:team.id,author_role:"strategist",body:"P04 synthetic @{"+client.id+"}"}).select("id").single(),"synthetic message");
console.log("PASS: first-message candidates and cross-tenant denial");
const counts=await must(rpc(client,"rotevo_workflow_unread_conversations"),"counts");assert.equal(Number(counts.find(x=>x.project_id===project&&x.resource_id==="task-1")?.unread_count),1);
const page=await must(rpc(client,"rotevo_workflow_list_notifications_p04",{p_filter:"mentions",p_search:"P04 synthetic"}),"mentions");assert.equal(page.length,1);assert.equal(page[0].is_mention,true);
assert.deepEqual(await must(rpc(other,"rotevo_workflow_list_notifications_p04",{p_filter:"mentions"}),"foreign list"),[]);
const read={...args,p_message_ids:[message.id]};
assert.equal(Number(await must(rpc(other,"rotevo_workflow_read_conversation",read),"foreign read")),0);
assert.equal(Number(await must(rpc(client,"rotevo_workflow_read_conversation",read),"own read")),1);
assert.equal(Number(await must(rpc(client,"rotevo_workflow_read_conversation",read),"repeat read")),0);
assert.ok(!(await must(rpc(client,"rotevo_workflow_unread_conversations"),"after read")).some(x=>x.project_id===project&&x.resource_id==="task-1"));
console.log("PASS P04: first-message candidates, mention classification, unread, recipient isolation, idempotent read.");
