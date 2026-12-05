import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.API_URL, app = process.env.ROTEVO_LOCAL_APP_URL;
assert.equal(process.env.ROTEVO_LOCAL_API_TESTS, "YES_LOCAL_ONLY");
assert.equal(url, "http://127.0.0.1:54321");
assert.equal(app, "http://127.0.0.1:3000/");
const { chromium } = createRequire(join(process.env.ROTEVO_BROWSER_TOOLS, "package.json"))("playwright");
const evidence = join(process.env.RUNNER_TEMP, "responsibility-evidence");
await mkdir(evidence, {recursive:true});
const service = createClient(url, process.env.SERVICE_ROLE_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
const seed = randomUUID();
const must = async (promise, label) => {
 const r = await promise;
 assert.equal(r.error, null, label + ": " + (r.error?.message ?? ""));
 return r.data;
};
async function identity(label) {
 const email = label + "-" + seed + "@synthetic.invalid", password = "Local-Responsibility-" + seed + "!";
 const {user} = await must(service.auth.admin.createUser({email,password,email_confirm:true}), "synthetic user");
 const anon = createClient(url, process.env.ANON_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
 const {session} = await must(anon.auth.signInWithPassword({email,password}), "synthetic login");
 return {id:user.id,email,password,token:session.access_token};
}
const teamFile=join(process.env.RUNNER_TEMP,"p04-visual-team.json");
if(process.argv.includes("--seed-team")){
const strategist = await identity("strategy");
await must(service.from("profiles").insert({id:strategist.id,email:strategist.email,full_name:"Estrategista sintético",role:"strategist"}),"team profile");
await must(service.from("team_members").insert({user_id:strategist.id,display_name:"Estrategista sintético",role:"admin",active:true}),"team member");

 await writeFile(teamFile,JSON.stringify(strategist),{mode:0o600});
 console.log("Synthetic strategist prepared.");
 process.exit(0);
}
const strategist=JSON.parse(await readFile(teamFile,"utf8"));
assert.match(strategist.id,/^[0-9a-f-]{36}$/);
const recipient = await identity("recipient"), other = await identity("another");
const date = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const past=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()-86400000));
const reference = "https://example.test/referencia", script = "https://example.test/roteiro";
const deliveryUrl = "https://drive.google.com/file/d/entrega-sintetica/view";
const topic = "Conteúdo sintético com materiais";
const otherTopic = "Conteúdo sintético atribuído ao criar";
const legacyTopic = "Conteúdo sintético legado";
async function tenant(account,index){
 const id=randomUUID(),project=randomUUID();
 await must(service.from("clients").insert({id,name:"Conta sintética "+index,slug:"client-actions-"+index+"-"+seed}),"client");
 await must(service.rpc("rotevo_provision_client_profile",{p_user_id:account.id,p_client_id:id,p_full_name:"Cliente sintético "+index,p_email:account.email,p_enroll_notifications:true}),"linked client profile");
 await must(service.from("client_workspaces").insert({client_id:id,data:{modules:["execution","content","meetings"],contracts:[],folders:[]}}),"client workspace");
 const draft = {projectId:project,clientUserId:account.id,actionType:"custom",instructions:"Instrua a equipe.\nReferência: "+reference+"\nRoteiro: "+script,dueDate:past,requestKey:randomUUID()};
 await must(service.from("planning_projects").insert({id:project,client_id:id,title:"Projeto sintético "+index,slug:"project-"+index+"-"+seed,status:"draft",data:{operationalAgenda:index===1?[{id:"aj-meeting",title:"Reunião sintética AJ",kind:"meeting",date,time:"09:00",status:"planned",visibleToClient:true,timing:{endDate:date,endTime:"10:30",timeZone:"America/Sao_Paulo",allDay:false}},{id:"aj-followup",title:"Acompanhamento sintético AJ",kind:"followup",date,time:"14:00",status:"planned",visibleToClient:true,timing:{endDate:date,endTime:"15:00",timeZone:"America/Sao_Paulo",allDay:false}}]:[],portalModules:["execution","content","meetings"],editorialCalendar:index===1?[{id:"legacy",title:legacyTopic,version:"V01",channel:"Instagram",format:"Reels",status:"idea",publishDate:date,visibleToClient:true,preparedClientAction:draft},{id:"approval-fixture",title:"Material sintético para aprovar",version:"V01",channel:"Instagram",format:"Reels",status:"awaiting_client",publishDate:past,visibleToClient:true}]:[],executionTimeline:[{id:"task-1",kind:"task",title:"TÍTULO INTERNO DA TAREFA",status:"planned",visibleToClient:false,ownerUserId:strategist.id,owner:"Estrategista sintético",dueDate:index===1?date:past}]}}),"project");
 return {project,draft,clientId:id};
}
const first=await tenant(recipient,1);
await tenant(other,2);
const projectId=first.project;
const route="/api/workflow/client-actions";
async function http(path,actor,method="GET",body,status=200){
 const response=await fetch(new URL(path,app),{method,headers:{Authorization:"Bearer "+actor.token,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
 const result=await response.json();
 assert.equal(response.status,status,method+" "+path.split("?")[0]+" "+JSON.stringify(result));
 return result;
}
const query=actor=>new URLSearchParams({projectId,expectedAuthorUserId:actor.id});
const list=actor=>http(route+"?"+query(actor),actor);
const teamList=()=>http(route+"/project?"+query(strategist),strategist);
const payload={...first.draft,resourceType:"content",resourceId:"legacy",resourceVersion:"V01",expectedAuthorUserId:strategist.id,requestKey:"visual:"+randomUUID()};
await http(route,strategist,"POST",payload);
await http(route,strategist,"POST",{projectId,resourceType:"task",resourceId:"task-1",resourceVersion:null,clientUserId:recipient.id,actionType:"record_video",instructions:"Material sintético",dueDate:date,priority:"normal",requestKey:"visual:"+randomUUID(),expectedAuthorUserId:strategist.id});
await http("/api/collaboration/messages",strategist,"POST",{projectId,resourceType:"content",resourceId:"legacy",body:"Revisão visual @Cliente@{"+recipient.id+"}",expectedAuthorUserId:strategist.id},201);
const browser=await chromium.launch();
let lastPage;
const report=[];
async function login(actor,path){
 const context=await browser.newContext({hasTouch:true,viewport:{width:1440,height:960},timezoneId:"America/Sao_Paulo",reducedMotion:"reduce"});
 await context.route("**/*",r=>{
  const target=new URL(r.request().url());
  if([reference,script].includes(target.href))return r.fulfill({status:200,body:"Material sintético"});
  return target.hostname==="127.0.0.1"||target.hostname==="localhost"?r.continue():r.abort();
 });
 const page=await context.newPage();
 lastPage=page;
 await page.goto(app);
 await page.getByLabel("E-mail",{exact:true}).fill(actor.email);
 await page.getByLabel("Senha",{exact:true}).fill(actor.password);
 await page.getByRole("button",{name:"Acessar Ecossistema",exact:true}).click();
 await page.waitForURL("**/"+path,{timeout:60000});
 return {page,context};
}
const choose=async(page,trigger,option)=>{await trigger.click();await page.getByRole("menuitem",{name:option,exact:true}).click();};
const snap=(page,name,fullPage=true)=>page.screenshot({path:join(evidence,name+".png"),fullPage});

async function captureResponsiveView(page,name){
 const original=page.viewportSize();
 const scroll=await page.evaluate(()=>window.scrollY);
 for(const width of name==="admin-aj-overview"?[390,1440]:[1920,1440,1280,1024,768,390]){
  await page.setViewportSize({width,height:900});
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await snap(page,name+"-tela-"+width,false);
  const overflow=await page.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getBoundingClientRect().width>0).slice(0,30).map(e=>({tag:e.tagName,cls:String(e.className).slice(0,180),right:Math.round(e.getBoundingClientRect().right)}))}));
  assert.ok(overflow.document<=overflow.width,name+" "+width+" "+JSON.stringify(overflow));
  const dialog=page.getByRole("dialog").last();
  if(await dialog.isVisible()){
   const box=await dialog.boundingBox();
   assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1&&box.height<=901,name+" modal "+width);
  }
  await snap(page,name+"-tela-"+width,false);
 }
 await page.setViewportSize(original);
 await page.evaluate(y=>window.scrollTo({top:y,behavior:"instant"}),scroll);
}



const notices=await http("/api/workflow/notifications?classification=p04",recipient);
const authored=notices.notifications.filter(n=>n.author_name==="Estrategista sintético");
assert.ok(authored.length>0,"recipient must see actual strategist author");
const anonFor=actor=>createClient(url,process.env.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+actor.token}}});
const ids=authored.map(n=>n.notification_id);
const foreign=await must(anonFor(other).rpc("rotevo_workflow_notification_authors",{p_notification_ids:ids}),"foreign recipient");
assert.deepEqual(foreign,[]);
const anonymous=createClient(url,process.env.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
assert.ok((await anonymous.rpc("rotevo_workflow_notification_authors",{p_notification_ids:ids})).error,"anonymous RPC must fail");
assert.ok(authored.every(n=>n.author_avatar_url===null),"no avatar fixture must use initials");
await http("/api/collaboration/messages",recipient,"POST",{projectId,resourceType:"content",resourceId:"legacy",body:"Resposta sintética AJ2",expectedAuthorUserId:recipient.id},201);
try{
 for(const [actor,path] of [[strategist,"admin"],[recipient,"cliente"]]){
  const {page,context}=await login(actor,path);
  try{
   await page.locator(".rv-aj-metrics").first().waitFor();
   for(const [area,metric,color] of [["today","today","rgb(0, 115, 234)"],["late","overdue","rgb(253, 171, 61)"],["approval","approvals","rgb(255, 203, 0)"]]){
    const section=page.locator('section[data-overview-panel][data-aj-heading="'+area+'"]').first();
    await section.waitFor();
    assert.equal(await section.locator("h2").first().evaluate(e=>getComputedStyle(e).color),color,path+" heading "+area);
    const indicator=page.locator('[data-aj-metric="'+metric+'"]').first();
    for(const selector of [".rv-overview-metric-icon",".rv-overview-metric-label","strong"])assert.equal(await indicator.locator(selector).evaluate(e=>getComputedStyle(e).color),color,path+" metric "+area);
    const grid=section.locator('[data-aj-area]').first();
    await grid.locator('th[aria-label="Comentários"] svg').waitFor({state:"attached"});
    const group=grid.locator(".rv41-group button").first();
    if(await group.count()){
     const cell=group.locator("xpath=..");
     assert.equal(await cell.evaluate(e=>getComputedStyle(e).borderLeftColor),color);
     await group.click();assert.equal(await group.getAttribute("aria-expanded"),"false");
     assert.equal(await cell.evaluate(e=>getComputedStyle(e).borderLeftColor),color);
     await snap(page,path+"-"+area+"-recolhido",false);
     await group.click();
    }
   }
   await captureResponsiveView(page,path+"-aj2-overview");
   await page.getByRole("button",{name:/^Notificações/}).first().click();
   const inbox=page.getByRole("dialog",{name:"Central de notificações"});
   await inbox.waitFor();
   const author=path==="admin"?"Cliente sintético 1":"Estrategista sintético";
   await inbox.getByText(author,{exact:false}).first().waitFor();
   assert.equal(await inbox.getByText("Ver atribuição",{exact:true}).count(),0);
   assert.equal(await inbox.getByText("Marcar como lida",{exact:true}).count(),0);
   await snap(page,path+"-aj2-notificacoes",false);
   await inbox.getByRole("button",{name:"Marcar como lida"}).first().click();
   await page.waitForTimeout(500);
   await snap(page,path+"-aj2-leitura",false);
  }catch(error){await snap(page,path+"-aj2-falha",false).catch(()=>{});throw error;}finally{await context.close();}
 }
 console.log("PASS AJ2: recipient isolation, anonymous denial, author fallback, headings, metrics, rails and notification controls.");
}finally{await browser.close();}
