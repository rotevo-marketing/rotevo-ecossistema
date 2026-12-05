import assert from "node:assert/strict";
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
 await must(service.from("planning_projects").insert({id:project,client_id:id,title:"Projeto sintético "+index,slug:"project-"+index+"-"+seed,status:"draft",data:{portalModules:["execution","content","meetings"],editorialCalendar:index===1?[{id:"legacy",title:legacyTopic,version:"V01",channel:"Instagram",format:"Reels",status:"idea",publishDate:date,visibleToClient:true,preparedClientAction:draft},{id:"approval-fixture",title:"Material sintético para aprovar",version:"V01",channel:"Instagram",format:"Reels",status:"awaiting_client",publishDate:past,visibleToClient:true}]:[],executionTimeline:[{id:"task-1",kind:"task",title:"TÍTULO INTERNO DA TAREFA",status:"planned",visibleToClient:false,ownerUserId:strategist.id,owner:"Estrategista sintético",dueDate:index===1?date:past}]}}),"project");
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

// Send a real synthetic reply so the strategist has a mention in the inbox.
await http("/api/collaboration/messages",recipient,"POST",{projectId,resourceType:"content",resourceId:"legacy",body:"Revisão sintética @{"+strategist.id+"}",expectedAuthorUserId:recipient.id},201);
try{
 for(const [actor,path,navName] of [[strategist,"admin","Menu do estrategista"],[recipient,"cliente","Navegação do portal"]]){
  const {page,context}=await login(actor,path);
  try{
   await page.locator(".rv-aj-metrics").first().waitFor();
   await captureResponsiveView(page,path+"-aj-overview");
   if(path==="admin"){
    await page.locator(".rv-aj-week").waitFor();
    await page.locator(".rv-aj-week").scrollIntoViewIfNeeded();
    await snap(page,"admin-aj-agenda",false);
    await page.getByRole("region",{name:"Agenda financeira"}).scrollIntoViewIfNeeded();
    await snap(page,"admin-aj-financeiro",false);
    for(const label of ["Esta semana","Vencidos","Hoje"]){await page.getByRole("region",{name:"Agenda financeira"}).getByRole("button",{name:label,exact:true}).click();await snap(page,"admin-aj-financeiro-"+label.replaceAll(" ","-"),false);}

    await page.getByRole("button",{name:"Novo planejamento",exact:true}).first().click();
    await page.getByRole("dialog",{name:"Novo planejamento",exact:true}).waitFor();
    await captureResponsiveView(page,"admin-aj-planejamento");
    await page.keyboard.press("Escape");
   }
   {
    const notice=await http("/api/workflow/notifications?classification=p04&filter=mentions",actor);
    assert.ok(notice.notifications.some(n=>n.is_mention),"strategist synthetic mention must be returned");
    await page.getByRole("button",{name:/^Notificações/}).first().click();
    const inbox=page.getByRole("dialog",{name:"Central de notificações"});
    await inbox.getByRole("button",{name:"Com menção",exact:true}).click();
    await inbox.getByText("Você foi mencionado",{exact:true}).first().waitFor();
    await captureResponsiveView(page,path+"-aj-notificacoes");
    await page.keyboard.press("Escape");
   }
   await page.getByRole("navigation",{name:navName}).getByRole("button",{name:"Conteúdo",exact:true}).click();
   const calendar=page.locator(".rv-ui3-editorial-calendar").first();
   await calendar.waitFor();
   await captureResponsiveView(page,path+"-editorial-mes");
   await calendar.getByRole("button",{name:"Lista",exact:true}).click();
   const title=calendar.getByRole("button",{name:/Conteúdo sintético legado/}).first();
   await title.waitFor();
   await captureResponsiveView(page,path+"-editorial-lista");
   await page.setViewportSize({width:390,height:900});
   const grid=calendar.locator(".rv-ui3-editorial-task-list");
   const metrics=await grid.evaluate(el=>{const table=el.querySelector("table");return {container:el.clientWidth,table:table.getBoundingClientRect().width,scroll:el.scrollWidth,viewport:innerWidth,document:document.documentElement.scrollWidth};});
   assert.ok(metrics.table>=1120&&metrics.scroll>metrics.container&&metrics.document<=metrics.viewport,"readable scrollable editorial table "+JSON.stringify(metrics));
   await grid.evaluate(el=>{el.scrollLeft=0;});
   await snap(page,path+"-editorial-mobile-titulo",false);
   await grid.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
   await snap(page,path+"-editorial-mobile-colunas",false);
   await page.setViewportSize({width:1440,height:960});
   await title.click();
   await captureResponsiveView(page,path+"-editorial-detalhe");
  }finally{await context.close();}
 }
 console.log("PASS: focused strategist notifications and editorial desktop/mobile in both portals");
}catch(error){if(lastPage)await snap(lastPage,"falha-visual",false).catch(()=>{});throw error;}finally{await browser.close();}
