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
const strategist = await identity("strategy");
await must(service.from("profiles").insert({id:strategist.id,email:strategist.email,full_name:"Estrategista sintético",role:"strategist"}),"team profile");
await must(service.from("team_members").insert({user_id:strategist.id,display_name:"Estrategista sintético",role:"admin",active:true}),"team member");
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
const legacyPayload={...first.draft,resourceType:"content",resourceId:"legacy",resourceVersion:"V01",expectedAuthorUserId:strategist.id,requestKey:"legacy:"+randomUUID()};
const legacy=(await http(route,strategist,"POST",legacyPayload)).assignment;
const legacyRetry=(await http(route,strategist,"POST",{...legacyPayload,requestKey:"client-action:legacy-"+randomUUID()})).assignment;
assert.equal(legacyRetry.id,legacy.id);
assert.equal(legacyRetry.replayed,true);
await http(route,strategist,"POST",{projectId,resourceType:"task",resourceId:"task-1",resourceVersion:null,clientUserId:recipient.id,actionType:"record_video",instructions:"Grave no formato combinado.",dueDate:date,priority:"normal",requestKey:"client-action:task-"+randomUUID(),expectedAuthorUserId:strategist.id});
await http(route+"?"+query(other),other,"GET",undefined,403);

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
 for(const width of [1920,1440,1280,1024,768,390]){
  await page.setViewportSize({width,height:900});
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" "+width);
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

async function verifyMenuWidths(page,trigger,name,colored){
 const original=page.viewportSize();
 await page.keyboard.press("Escape");
 for(const width of [1920,1440,1280,1024,768,390]){
  await page.setViewportSize({width,height:900});
  await trigger.scrollIntoViewIfNeeded();
  if(width===390)await trigger.tap();else await trigger.click();
  const popup=page.getByRole("menu").filter({has:page.getByRole("menuitem")}).last();
  await popup.waitFor();
  const box=await popup.boundingBox();
  assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=901,name+" "+width);
  if(colored){
   const metrics=await trigger.evaluate(node=>{
    const tile=node.getBoundingClientRect(),cell=node.closest("td").getBoundingClientRect();
    return {radius:parseFloat(getComputedStyle(node).borderTopLeftRadius),fill:tile.width/cell.width};
   });
   assert.equal(metrics.radius,0,name+" rectangular");
   assert.ok(metrics.fill>.98,name+" fills width");
   for(const option of await popup.getByRole("menuitem").all()){
    const contrast=await option.evaluate(node=>{
     const style=getComputedStyle(node);
     const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255)
       .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
     const a=luminance(style.color),b=luminance(style.backgroundColor);
     return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    });
    assert.ok(contrast>=4.5,name+" option contrast "+contrast);
   }
  }
  await snap(page,name+"-"+width,false);
  await page.keyboard.press("Escape");
  assert.ok(await trigger.evaluate(node=>node===document.activeElement),name+" focus restored");
 }
 await page.setViewportSize(original);
 await trigger.click();
}

async function preservePreview(){
 const preview=await browser.newPage({viewport:{width:1080,height:650}});
 try{
  const names=["cliente-kanban","estrategista-kanban","cliente-aprovacoes","cliente-central-1440","estrategista-central-1440","cliente-visao-geral-com-atraso","estrategista-visao-geral","cliente-menu-situacao","estrategista-menu-situacao","estrategista-menu-prioridade","cliente-central-390","estrategista-central-390","cliente-materiais-mobile"];
  for(const name of names){
   const bytes=await readFile(join(evidence,name+".png")).catch(()=>null);
   if(!bytes)continue;
   await preview.setContent('<main style="padding:0;margin:0"><img style="display:block;width:auto;max-width:1020px;max-height:1050px" src="data:image/png;base64,'+bytes.toString("base64")+'"></main>');
   const jpg=await preview.locator("img").screenshot({type:"jpeg",quality:52,path:join(evidence,name+"-revisao.jpg")});
   const parts=jpg.toString("base64").match(/.{1,6000}/g)??[];
   parts.forEach((part,index)=>console.log("EVIDENCIA41 "+name+" "+index+" "+parts.length+" "+part));
  }
 }finally{await preview.close();}
}

try{
 const {page:admin}=await login(strategist,"admin");
 const menu=admin.getByRole("navigation",{name:"Menu do estrategista"});
 await menu.getByRole("button",{name:"Conteúdo",exact:true}).click();
 const editor=admin.getByRole("dialog",{name:"Editor de conteúdo",exact:true});
 const form=editor.getByRole("region",{name:"Responsabilidade do cliente"});
 const saveDraft=form.getByRole("button",{name:"Salvar rascunho",exact:true});
 const assign=form.getByRole("button",{name:"Atribuir ao cliente",exact:true});
 const openNew=async (title,actionType)=>{
  await admin.getByRole("button",{name:"Novo conteúdo",exact:true}).click();
  await editor.locator("select").first().selectOption(projectId);
  await editor.getByLabel("Título *",{exact:true}).fill(title);
  await editor.getByLabel("Data de publicação *",{exact:true}).fill(date);
  await editor.getByLabel("Resumo da ideia *",{exact:true}).fill("Ideia de homologação da responsabilidade.");
  await editor.getByLabel("Objetivo do conteúdo *",{exact:true}).fill("Validar o fluxo editorial sintético.");
  if(!actionType)return;
  await editor.getByLabel("Compartilhar conteúdo no Portal do Cliente").check();
  await form.getByRole("button",{name:"Preparar responsabilidade do cliente",exact:true}).click();
  await form.getByLabel("Conta do cliente").selectOption(recipient.id);
  await form.getByRole("combobox",{name:"Tipo de responsabilidade",exact:true}).selectOption(actionType);
  await form.getByLabel("Instruções",{exact:true}).fill("Grave em ambiente iluminado.");
  await form.getByLabel("Prazo",{exact:true}).fill(date);
 };
 const closeEditor=async()=>{await editor.getByRole("button",{name:"Cancelar",exact:true}).click();await editor.waitFor({state:"hidden"});};
 const openExisting=async title=>{
  await admin.getByRole("button",{name:new RegExp("^"+title)}).first().click();
  await admin.getByRole("button",{name:"Participação do cliente",exact:true}).click();
  await editor.waitFor();
  await form.getByRole("button",{name:"Abrir responsabilidade do cliente",exact:true}).click();
  await form.getByLabel("Instruções",{exact:true}).waitFor();
 };
 let injected=false;
 await admin.route("**/api/admin/project/update",async request=>{
  if(!injected&&request.request().method()==="PATCH"){injected=true;return request.fulfill({status:503,json:{error:"Falha sintética"}});}
  return request.continue();
 });
 await openNew(topic,"send_material");
 const priority=form.getByLabel("Prioridade da responsabilidade");
 assert.equal(await priority.inputValue(),"normal");
 for(const value of ["low","urgent","normal","high"]){
  await priority.selectOption(value);
  assert.equal(await priority.inputValue(),value);
 }
 await editor.getByLabel("Versão",{exact:true}).fill("");
 assert.equal(await assign.isDisabled(),true);
 await form.getByText("Informe uma versão válida.",{exact:true}).waitFor();
 await editor.getByLabel("Versão",{exact:true}).fill("01");
 await editor.getByLabel("Data de publicação *",{exact:true}).fill("");
 assert.equal(await assign.isDisabled(),true);
 await form.getByText("Informe a data de publicação.",{exact:true}).waitFor();
 await editor.getByLabel("Data de publicação *",{exact:true}).fill(date);
 await editor.getByLabel("Compartilhar conteúdo no Portal do Cliente").uncheck();
 assert.equal(await assign.isDisabled(),true);
 await saveDraft.click();
 await editor.getByRole("alert").filter({hasText:"Não foi possível salvar o conteúdo"}).waitFor();
 assert.equal(await form.getByLabel("Instruções",{exact:true}).inputValue(),"Grave em ambiente iluminado.");
 assert.equal((await list(recipient)).assignments.length,2);
 await saveDraft.click();
 await form.getByRole("status").filter({hasText:"Rascunho salvo."}).waitFor();
 await closeEditor();
 await openExisting(topic);
 assert.equal(await priority.inputValue(),"high");
 assert.equal(await editor.getByLabel("Compartilhar conteúdo no Portal do Cliente").isChecked(),false);
 assert.equal(await form.getByLabel("Referência",{exact:true}).inputValue(),"");
 assert.equal(await form.getByLabel("Roteiro",{exact:true}).inputValue(),"");
 await form.getByLabel("Referência",{exact:true}).fill(reference);
 await form.getByLabel("Roteiro",{exact:true}).fill(script);
 await saveDraft.click();
 await form.getByRole("status").filter({hasText:"Rascunho salvo."}).waitFor();
 await closeEditor();
 await openExisting(topic);
 assert.equal(await form.getByLabel("Referência",{exact:true}).inputValue(),reference);
 assert.equal(await form.getByLabel("Roteiro",{exact:true}).inputValue(),script);
 assert.equal(await form.getByLabel("Instruções",{exact:true}).inputValue(),"Grave em ambiente iluminado.");
 assert.equal((await list(recipient)).assignments.length,2);
 await snap(admin,"estrategista-rascunho");
 await editor.getByLabel("Compartilhar conteúdo no Portal do Cliente").check();
 await editor.getByRole("button",{name:"Salvar conteúdo",exact:true}).click();
 await editor.waitFor({state:"hidden"});
 await openExisting(topic);
 let redundantPatch=0;
 await admin.route("**/api/admin/project/update",async req=>{
  if(req.request().method()==="PATCH")redundantPatch++;
  return req.fallback();
 });
 report.push("Rascunhos sem links e com links persistidos. Falha de PATCH preserva os campos. Lista autenticada segue sem liberação.");
 let lostResponse=false, firstAssignmentId, firstPayload;
 await admin.route("**/api/workflow/client-actions",async request=>{
  if(!lostResponse&&request.request().method()==="POST"){
   lostResponse=true;
   firstPayload=request.request().postDataJSON();
   const saved=await request.fetch();
   assert.equal(saved.status(),200);
   firstAssignmentId=(await saved.json()).assignment.id;
   return request.fulfill({status:503,json:{error:"Resposta sintética indisponível"}});
  }
  return request.continue();
 });
 await assign.click();
 await form.getByText("Resposta sintética indisponível",{exact:true}).waitFor();
 const reconciled=form.getByText(/^Responsabilidade atribuída ·/);
 if(!(await reconciled.isVisible())){
  try{await assign.click({timeout:2000});}catch(error){if(!(await reconciled.isVisible()))throw error;}
 }
 await reconciled.waitFor();
 const matching=(await http(route,strategist,"POST",firstPayload)).assignment;
 assert.equal(matching.id,firstAssignmentId);
 assert.equal(matching.replayed,true);
 assert.equal(redundantPatch,0);
 await admin.unroute("**/api/admin/project/update");
 assert.equal(await assign.isDisabled(),true);
 assert.equal((await list(recipient)).assignments.filter(item=>item.actionType==="send_material").length,1);
 await snap(admin,"estrategista-atribuicao");
 await closeEditor();
 await openExisting(legacyTopic);
 await form.getByText(/Responsabilidade atribuída/).waitFor();
 assert.equal(await form.getByLabel("Roteiro",{exact:true}).inputValue(),script);
 assert.equal(await assign.isDisabled(),true);
 await closeEditor();
 await openNew(otherTopic,"provide_information");
 await assign.click();
 await form.getByRole("status").filter({hasText:"Responsabilidade atribuída à conta"}).waitFor();
 await closeEditor();
 const assigned=(await list(recipient)).assignments.find(item=>item.id===firstAssignmentId);
 assert.equal(assigned.resourceVersion,"01");
 assert.equal(assigned.status,"pending");
 assert.equal(assigned.priority,"high");
 assert.equal((await list(recipient)).assignments.find(item=>item.resourceType==="task").priority,"normal");
 assert.equal((await list(recipient)).assignments.find(item=>item.id===legacy.id).priority,null);
 await http(route,recipient,"PATCH",{assignmentId:assigned.id,priority:"urgent",expectedPriority:"high",expectedAuthorUserId:recipient.id},403);
 assert.equal((await teamList()).assignments.length,4);
 report.push("Atribuição em conteúdo novo ocorre depois de PATCH confirmado. Reenvio após perda de resposta e registro legado retornam a mesma atribuição.");
 const {page:client,context}=await login(recipient,"cliente");
 await client.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Tarefas",exact:true}).click();
 await client.getByRole("button",{name:"Gravar vídeo",exact:true}).waitFor();
 const pendingStatus=client.getByRole("button",{name:/^Situação: Enviar material · Pendente$/});
 assert.equal(await pendingStatus.evaluate(control=>getComputedStyle(control).backgroundColor),"rgb(196, 196, 196)");
 assert.equal(await client.getByText("TÍTULO INTERNO DA TAREFA",{exact:true}).count(),0);
 await client.getByRole("button",{name:"Enviar material",exact:true}).click();
 const panel=client.getByRole("dialog",{name:"Detalhes da tarefa Enviar material"});
 await panel.getByText(topic,{exact:true}).waitFor();
 assert.equal(await panel.getByText(/Referência:|Roteiro:/).count(),0);
 for(const [label,address] of [["Acessar referência",reference],["Acessar roteiro",script]]){
  const link=panel.getByRole("link",{name:label,exact:true});
  assert.equal(await link.getAttribute("href"),address);
  assert.equal(await link.getAttribute("rel"),"noopener noreferrer");
  const [opened]=await Promise.all([context.waitForEvent("page"),link.click()]);
  await opened.waitForURL(address);
  await opened.close();
 }
 await snap(client,"cliente-materiais");
 await captureResponsiveView(client,"cliente-materiais");
 await client.setViewportSize({width:390,height:844});
 await snap(client,"cliente-materiais-mobile",false);
 await client.setViewportSize({width:1440,height:960});
 const actionId=firstAssignmentId;
 const details=actor=>http(route+"?"+query(actor)+"&assignmentId="+actionId,actor);
 const move=(actor,status,expectedStatus,expected=200)=>http(route,actor,"PATCH",{assignmentId:actionId,status,expectedStatus,expectedAuthorUserId:actor.id},expected);
 const taskStatus=async()=> (await list(recipient)).assignments.find(row=>row.id===actionId).status;
 const waitStatus=async expected=>{
  let observed;
  for(let attempt=0;attempt<30;attempt++){
   observed=await taskStatus();
   if(observed===expected)return;
   await wait(300);
  }
  assert.equal(observed,expected);
 };
 const messages="/api/collaboration/messages";
 const conversation={projectId,resourceType:"assignment",resourceId:actionId};
 const messagesPath=messages+"?"+new URLSearchParams(conversation);
 const send=(actor,body,requestKey=randomUUID(),expected=201)=>http(messages,actor,"POST",{...conversation,requestKey,body,expectedAuthorUserId:actor.id},expected);
 await client.route("**/api/workflow/client-actions",async routed=>{
  if(routed.request().method()==="PATCH")return routed.fulfill({status:503,json:{error:"Falha sintética de gravação"}});
  return routed.continue();
 });
 const statusControl=panel.getByRole("button",{name:/^Situação: Enviar material/});
 await choose(client,statusControl,"Em andamento");
 await panel.getByRole("alert").filter({hasText:"Falha sintética de gravação"}).waitFor();
 assert.match(await statusControl.getAttribute("aria-label"),/Pendente/);
 assert.equal(await taskStatus(),"pending");
 await client.unroute("**/api/workflow/client-actions");
 await panel.getByRole("button",{name:"Fechar",exact:true}).click();
 const initialTable=client.getByRole("region",{name:"Central de tarefas",exact:true});
 await initialTable.getByText("Sem prioridade",{exact:true}).first().waitFor();
 assert.equal(await initialTable.getByRole("columnheader",{name:"Projeto",exact:true}).count(),0);
 assert.equal(await initialTable.getByRole("button",{name:/^Prioridade/}).count(),0);

 await snap(client,"cliente-central-inicial",false);
 const startNav=client.getByRole("navigation",{name:"Navegação do portal"});
 await startNav.getByRole("button",{name:"Visão geral",exact:true}).click();
 const earlyOverview=client.getByRole("main",{name:"Visão geral do cliente"});
 await earlyOverview.getByRole("link",{name:/^Atrasadas\s+1$/}).waitFor();
 await earlyOverview.getByRole("region",{name:"Atrasadas",exact:true}).getByText(legacyTopic,{exact:true}).waitFor();
 await earlyOverview.getByRole("link",{name:/^Aprovações\s+1$/}).waitFor();
 await earlyOverview.getByRole("region",{name:"Aprovações",exact:true}).getByText("Material sintético para aprovar",{exact:true}).waitFor();
 await earlyOverview.getByRole("region",{name:"Aprovações",exact:true}).screenshot({path:join(evidence,"cliente-aprovacoes.png")});
 await client.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
 await snap(client,"cliente-visao-geral-com-atraso");
 await captureResponsiveView(client,"cliente-visao-geral-com-atraso");
 await startNav.getByRole("button",{name:"Tarefas",exact:true}).click();
 const listStatus=initialTable.getByRole("button",{name:/^Situação: Enviar material/});
 await listStatus.focus();
 await listStatus.press("ArrowDown");
 await client.getByRole("menuitem",{name:"Em andamento",exact:true}).waitFor();
 await verifyMenuWidths(client,listStatus,"cliente-menu-situacao",true);
 await snap(client,"cliente-menu-situacao",false);
 await client.keyboard.press("Escape");
 assert.equal(await listStatus.getAttribute("aria-expanded"),"false");
 assert.ok(await listStatus.evaluate(node=>document.activeElement===node));
 await listStatus.click();
 await initialTable.getByRole("heading",{name:"Central de tarefas",exact:true}).click();
 assert.equal(await listStatus.getAttribute("aria-expanded"),"false");
 await choose(client,listStatus,"Em andamento");
 await waitStatus("in_progress");
 await move(other,"in_progress","pending",403);
 await move(recipient,"in_review","in_progress",403);
 assert.equal((await move(recipient,"in_progress","pending")).assignment.replayed,true);
 assert.equal((await details(recipient)).details.history.filter(event=>event.kind==="started").length,1);
 await client.reload();
 await client.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Tarefas",exact:true}).click();
 await choose(client,client.getByRole("button",{name:/^Situação: Enviar material/}),"Feito");
 await panel.getByLabel("Link do material",{exact:true}).waitFor();
 await panel.getByRole("button",{name:"Marcar como feito",exact:true}).click();
 assert.equal(await taskStatus(),"in_progress");
 await http(route+"/submit",recipient,"POST",{assignmentId:actionId,driveUrl:null,note:"",requestKey:"bad:"+randomUUID(),expectedAuthorUserId:recipient.id},400);
 await panel.getByLabel("Nova mensagem").fill("Mensagem inicial do cliente");
 await panel.getByRole("button",{name:"Enviar mensagem",exact:true}).click();
 await panel.getByText("Mensagem inicial do cliente",{exact:true}).waitFor();
 const messageKey=randomUUID();
 const firstMessage=await send(strategist,"Mensagem da equipe",messageKey);
 assert.equal((await send(strategist,"Mensagem da equipe",messageKey)).message.id,firstMessage.message.id);
 await send(other,"Mensagem de outra conta",randomUUID(),403);
 await http(messagesPath,other,"GET",undefined,403);
 await http(route+"?"+query(other)+"&assignmentId="+actionId,other,"GET",undefined,403);
 assert.equal((await http(messagesPath,recipient)).messages.length,2);
 const originPath=messages+"?"+new URLSearchParams({...conversation,resourceType:"content",resourceId:assigned.resourceId});
 assert.equal((await http(originPath,recipient)).messages.length,0);
 const notices=await http("/api/workflow/notifications?limit=30",recipient);
 assert.equal(notices.notifications.filter(n=>n.action_id===actionId&&n.event_type==="message_sent").length,1);
 await panel.getByLabel("Link do material",{exact:true}).fill(deliveryUrl);
 await panel.getByRole("button",{name:"Marcar como feito",exact:true}).click();
 await panel.getByRole("status").filter({hasText:"Sua parte foi registrada"}).waitFor();
 const teamItem=(await teamList()).assignments.find(item=>item.id===actionId);
 assert.equal(teamItem.deliveries.length,1);
 assert.equal(teamItem.deliveries[0].driveUrl,deliveryUrl);
 const decision=(actor,submissionId,decision,feedback="",expected=200)=>http(route+"/review",actor,"POST",{
  assignmentId:actionId,submissionId,decision,feedback,expectedAuthorUserId:actor.id
 },expected);
 await decision(recipient,teamItem.deliveries[0].id,"validated","",403);
 await menu.getByRole("button",{name:"Tarefas",exact:true}).click();
 const review=admin.locator("[data-ui3-client-review]").first();
 await review.getByRole("link",{name:"Abrir material enviado",exact:true}).waitFor();
 const teamTasks=admin.getByRole("region",{name:"Central de tarefas",exact:true});
 await teamTasks.getByRole("columnheader",{name:"Projeto",exact:true}).waitFor();
 const teamStatus=teamTasks.getByRole("button",{name:/^Situação de Enviar material.+Aguardando validação/});
 await teamStatus.click();
 await admin.getByRole("menuitem",{name:"Em revisão",exact:true}).waitFor();
 await verifyMenuWidths(admin,teamStatus,"estrategista-menu-situacao",true);
 await snap(admin,"estrategista-menu-situacao",false);
 await admin.getByRole("menuitem",{name:"Em revisão",exact:true}).click();
 await waitStatus("in_review");
 await review.getByText("Em revisão",{exact:true}).waitFor();
 await snap(admin,"estrategista-em-revisao");
 assert.equal(await taskStatus(),"in_review");
 const phaseControl=teamTasks.getByRole("button",{name:/^Situação de Enviar material.+Em revisão/});
 await choose(admin,phaseControl,"Solicitar ajustes…");
 const adjustment=admin.getByRole("dialog",{name:"Detalhes da atribuição"});
 const adjustmentPanel=adjustment.locator("[data-ui3-client-review]");
 await adjustmentPanel.getByLabel("Justificativa para solicitar ajustes").fill("Envie a nova edição com a abertura completa.");
 await adjustmentPanel.getByRole("button",{name:"Solicitar ajustes",exact:true}).click();
 await adjustment.getByRole("button",{name:"Fechar",exact:true}).click();
 await review.getByText(/Nenhuma entrega aguardando revisão/).waitFor();
 assert.equal(await taskStatus(),"correction_requested");
 assert.equal((await details(recipient)).details.deliveries[0].feedback,"Envie a nova edição com a abertura completa.");
 await client.bringToFront();
 await client.evaluate(()=>window.dispatchEvent(new Event("rotevo:operational-change")));
 await panel.getByText("Envie a nova edição com a abertura completa.",{exact:true}).waitFor();
 await snap(client,"cliente-ajustes-solicitados");
 const secondUrl="https://drive.google.com/file/d/entrega-revisada/view";
 await panel.getByLabel("Link do material",{exact:true}).fill(secondUrl);
 await panel.getByRole("button",{name:"Enviar nova entrega",exact:true}).click();
 await panel.getByRole("status").filter({hasText:"Sua parte foi registrada"}).waitFor();
 await decision(strategist,teamItem.deliveries[0].id,"validated","",409);
 await admin.bringToFront();
 await admin.evaluate(()=>window.dispatchEvent(new Event("rotevo:operational-change")));
 await choose(admin,teamTasks.getByRole("button",{name:/^Situação de Enviar material.+Aguardando validação/}),"Validar entrega…");
 const validation=admin.getByRole("dialog",{name:"Detalhes da atribuição"});
 await validation.locator("[data-ui3-client-review]").getByRole("button",{name:"Validar entrega",exact:true}).click();
 await validation.getByRole("button",{name:"Fechar",exact:true}).click();
 await waitStatus("validated");
 const after=await send(strategist,"Conversa após validação");
 assert.ok(after.message.id);
 const history=(await details(recipient)).details;
 assert.equal(history.deliveries.length,2);
 assert.equal(history.deliveries[0].url,secondUrl);
 assert.equal(history.history.filter(e=>e.kind==="in_review").length,1);
 for(const kind of ["created","assigned","started","submitted","correction_requested","resubmitted","validated"]){
  assert.ok(history.history.some(e=>e.kind===kind&&e.author&&e.at));
 }
 await client.bringToFront();
 await client.evaluate(()=>window.dispatchEvent(new Event("rotevo:operational-change")));
 await panel.getByRole("status").filter({hasText:"validou sua entrega"}).waitFor();
 await panel.getByText("Conversa após validação",{exact:true}).waitFor();
 await snap(client,"cliente-conversa-validada");
 await panel.getByRole("button",{name:"Atividade",exact:true}).click();
 await panel.getByText("Entrega validada",{exact:true}).waitFor();
 await snap(client,"cliente-atividade");
 await client.setViewportSize({width:390,height:844});
 await panel.getByRole("button",{name:"Atividade",exact:true}).click();
 await panel.getByText("Entrega validada",{exact:true}).waitFor();
 assert.ok(await client.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await snap(client,"cliente-atividade-mobile",false);
 await client.setViewportSize({width:1440,height:960});
 await panel.getByRole("button",{name:"Fechar",exact:true}).click();
 const info=(await list(recipient)).assignments.find(item=>item.actionType==="provide_information");
 await client.getByRole("button",{name:"Fornecer informações",exact:true}).click();
 const infoDialog=client.getByRole("dialog",{name:"Detalhes da tarefa Fornecer informações"});
 await infoDialog.getByLabel("Resposta",{exact:true}).fill("Resposta escrita, sem arquivo.");
 await infoDialog.getByRole("button",{name:"Marcar como feito",exact:true}).click();
 await infoDialog.getByText("Resposta escrita, sem arquivo.",{exact:true}).waitFor();
 await infoDialog.getByRole("button",{name:"Fechar",exact:true}).click();
 await client.getByRole("button",{name:"Atribuição",exact:true}).click();
 const simple=client.getByRole("dialog",{name:"Detalhes da tarefa Atribuição"});
 await simple.getByLabel("Confirmo que concluí esta responsabilidade.").check();
 await simple.getByRole("button",{name:"Marcar como feito",exact:true}).click();
 await simple.getByRole("status").filter({hasText:"Sua parte foi registrada"}).waitFor();
 await simple.getByRole("button",{name:"Fechar",exact:true}).click();
 assert.equal((await teamList()).assignments.find(x=>x.id===info.id).deliveries[0].note,"Resposta escrita, sem arquivo.");
 assert.equal((await teamList()).assignments.find(x=>x.id===legacy.id).deliveries[0].driveUrl,null);
 await client.getByRole("button",{name:"Kanban",exact:true}).click();
 await client.getByRole("heading",{name:/Feito/}).waitFor();
 const video=(await list(recipient)).assignments.find(item=>item.actionType==="record_video");
 await choose(client,client.getByRole("button",{name:/^Situação: Gravar vídeo/}),"Em andamento");
 for(let i=0;i<20;i++){
  if((await list(recipient)).assignments.find(item=>item.id===video.id).status==="in_progress")break;
  await wait(300);
 }
 assert.equal((await list(recipient)).assignments.find(item=>item.id===video.id).status,"in_progress");
 await snap(client,"cliente-kanban");
 await captureResponsiveView(client,"cliente-kanban");
 const overviewNav=client.getByRole("navigation",{name:"Navegação do portal"});
 await overviewNav.getByRole("button",{name:"Visão geral",exact:true}).click();
 const indicators=client.getByRole("region",{name:"Situação das responsabilidades"});
 await indicators.getByRole("button",{name:/^Feitas\s+2$/}).waitFor();
 const validatedIndicator=indicators.getByRole("button",{name:/^Validadas\s+1$/});
 await validatedIndicator.waitFor();
 const clientOverview=client.getByRole("main",{name:"Visão geral do cliente"});
 assert.equal(await clientOverview.getByRole("region",{name:"Atribuídos a mim"}).count(),0);
 assert.equal(await clientOverview.getByRole("region",{name:"Agenda"}).count(),0);
 await overviewNav.getByRole("button",{name:"Reuniões",exact:true}).waitFor();
 await clientOverview.getByRole("link",{name:/^Para hoje\s+1$/}).waitFor();
 await clientOverview.getByRole("link",{name:/^Atrasadas\s+0$/}).waitFor();
 await snap(client,"cliente-visao-geral");
 await validatedIndicator.click();
 assert.equal(await client.getByRole("button",{name:"Concluídas",exact:true}).getAttribute("aria-pressed"),"true");
 await client.getByRole("button",{name:"Enviar material",exact:true}).waitFor();
 const completedAt=(await list(recipient)).assignments.find(row=>row.id===actionId).completedAt;
 assert.ok(completedAt);
 await admin.getByRole("button",{name:"Concluídas",exact:true}).click();
 const priorityButton=teamTasks.getByRole("button",{name:/^Prioridade de Enviar material.+Alta/});
 await priorityButton.click();
 await admin.getByRole("menuitem",{name:"Urgente",exact:true}).waitFor();
 await verifyMenuWidths(admin,priorityButton,"estrategista-menu-prioridade",false);
 await snap(admin,"estrategista-menu-prioridade",false);
 await admin.getByRole("menuitem",{name:"Urgente",exact:true}).click();
 for(let attempt=0;attempt<15;attempt++){
  if((await teamList()).assignments.find(row=>row.id===actionId).priority==="urgent")break;
  await wait(250);
 }
 assert.equal((await teamList()).assignments.find(row=>row.id===actionId).priority,"urgent");
 assert.equal((await list(recipient)).assignments.find(row=>row.id===actionId).completedAt,completedAt);
 assert.equal((await details(recipient)).details.history.find(event=>event.kind==="priority_changed")?.previousPriority,"high");
 await client.bringToFront();
 await client.reload();
 await client.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Tarefas",exact:true}).click();
 await client.getByRole("button",{name:"Concluídas",exact:true}).click();
 await client.getByRole("button",{name:"Enviar material",exact:true}).click();
 await panel.getByText("Urgente",{exact:true}).waitFor();
 await snap(client,"cliente-prioridade-atualizada");
 await panel.getByRole("button",{name:"Fechar",exact:true}).click();
 await admin.bringToFront();
 await admin.getByRole("button",{name:/^Enviar material.+Conteúdo sintético com materiais/}).first().click();
 const teamDialog=admin.getByRole("dialog",{name:"Detalhes da atribuição"});
 await teamDialog.getByText("Conversa após validação",{exact:true}).waitFor();
 await snap(admin,"estrategista-conversa");
 await captureResponsiveView(admin,"estrategista-conversa");
 await admin.setViewportSize({width:390,height:844});
 await teamDialog.getByRole("button",{name:"Atividade",exact:true}).click();
 await teamDialog.getByText("Entrega validada",{exact:true}).waitFor();
 assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await snap(admin,"estrategista-atividade-mobile",false);
 await admin.setViewportSize({width:1440,height:960});
 await teamDialog.getByRole("button",{name:"Fechar",exact:true}).click();
 await menu.getByRole("button",{name:"Conteúdo",exact:true}).click();
 const countBeforePlainContent=(await list(recipient)).assignments.length;
 await openNew("Conteúdo sintético sem responsabilidade");
 await editor.getByRole("button",{name:"Salvar conteúdo",exact:true}).click();
 await editor.waitFor({state:"hidden"});
 assert.equal((await list(recipient)).assignments.length,countBeforePlainContent);
 await menu.getByRole("button",{name:"Tarefas",exact:true}).click();
 await client.getByRole("region",{name:"Central de tarefas",exact:true}).getByRole("button",{name:"Ativas",exact:true}).click();
 const clientTasks=client.getByRole("region",{name:"Central de tarefas",exact:true});
 await clientTasks.getByRole("combobox",{name:"Ordenar tarefas"}).selectOption("title");
 await clientTasks.getByRole("button",{name:"Filtros avançados"}).click();
 const filters=clientTasks.getByRole("group",{name:"Filtros avançados das tarefas"});
 await filters.getByRole("combobox",{name:"Prioridade",exact:true}).selectOption("none");
 await clientTasks.getByText(legacyTopic,{exact:true}).waitFor();
 assert.equal(await clientTasks.getByRole("button",{name:"Gravar vídeo",exact:true}).count(),0);
 await filters.getByRole("button",{name:"Limpar filtros",exact:true}).click();
 await clientTasks.getByRole("button",{name:"Filtros avançados"}).click();
 const legacyPriority=teamTasks.getByRole("button",{name:/^Prioridade de Atribuição.+Definir prioridade/});
 await choose(admin,legacyPriority,"Baixa");
 await teamTasks.getByRole("button",{name:/^Prioridade de Atribuição.+Baixa/}).waitFor();
 const legacySaved=(await teamList()).assignments.find(row=>row.id===legacy.id);
 assert.equal(legacySaved.priority,"low");
 await teamTasks.getByRole("button",{name:"Kanban",exact:true}).click();
 await teamTasks.getByRole("heading",{name:/Aguardando validação/}).waitFor();
 await snap(admin,"estrategista-kanban");
 await captureResponsiveView(admin,"estrategista-kanban");
 await teamTasks.getByRole("button",{name:"Lista",exact:true}).click();
 for(const width of [1920,1440,1280,1024,768,390]){
  for(const [page,role] of [[client,"cliente"],[admin,"estrategista"]]){
   await page.setViewportSize({width,height:900});
   const center=page.getByRole("region",{name:"Central de tarefas",exact:true});
   await center.waitFor();
   await center.evaluate(node=>node.scrollIntoView({block:"start"}));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),role+" "+width);
   await snap(page,role+"-central-"+width,false);
  }
 }
 await admin.setViewportSize({width:1440,height:960});
 await menu.getByRole("button",{name:/Visão geral/i}).click();
 const strategistMetrics=admin.getByRole("region",{name:"Indicadores operacionais"});
 await strategistMetrics.getByRole("link",{name:/^Para hoje\s+1$/}).waitFor();
 await strategistMetrics.getByRole("link",{name:/^Atrasadas\s+1$/}).waitFor();
 await strategistMetrics.getByRole("link",{name:/^Aprovações\s+2$/}).waitFor();
 await admin.getByRole("region",{name:"Responsabilidades dos clientes"}).getByText("Aguardando validação",{exact:true}).waitFor();
 await admin.evaluate(()=>window.scrollTo(0,0));
 await snap(admin,"estrategista-visao-geral");
 await captureResponsiveView(admin,"estrategista-visao-geral");
 await admin.setViewportSize({width:390,height:900});
 await snap(admin,"estrategista-visao-geral-mobile",false);
 report.push("Progresso persistente, falha recuperável, revisões, correções, reenvio e validação. Formatos de entrega e registros legados verificados.");
 report.push("Prioridade da atribuição persistida no rascunho, em tarefa e em conteúdo. Edição pela equipe preserva a data original de conclusão e produz evento visível ao cliente.");
 report.push("Conversa antes e depois da validação com histórico, deduplicação, aviso e isolamento. Lista, Kanban e modais a 390 px.");
 // Check the same read used by the overview with independent authenticated subjects.
 const actorDb=actor=>createClient(url,process.env.ANON_KEY,{global:{headers:{Authorization:"Bearer "+actor.token}},auth:{persistSession:false}});
 const readEligible=actor=>must(actorDb(actor).rpc("rotevo_editorial_pending_for_self",{p_project_id:projectId}),"read own eligibility");
 const containsFinal=rows=>rows.some(row=>row.id==="approval-fixture"&&row.version==="V01"&&row.phase==="final");
 assert.ok(containsFinal(await readEligible(recipient)),"single linked account / legacy pending");
 assert.deepEqual(await readEligible(other),[],"other client");
 const peer=await identity("peer");
 await must(service.rpc("rotevo_provision_client_profile",{p_user_id:peer.id,p_client_id:first.clientId,p_full_name:"Outro aprovador",p_email:peer.email,p_enroll_notifications:true}),"additional linked user");
 assert.deepEqual(await readEligible(recipient),[],"multiple accounts without designation");
 await must(actorDb(strategist).rpc("rotevo_editorial_designate_approver",{p_project_id:projectId,p_phase:"final",p_approver_user_id:recipient.id,p_reason:"Teste de leitura isolada"}),"designate final");
 assert.ok(containsFinal(await readEligible(recipient)),"designated approval");
 assert.deepEqual(await readEligible(peer),[],"same client without designation");
 const anonymous=createClient(url,process.env.ANON_KEY,{auth:{persistSession:false}});
 assert.ok((await anonymous.rpc("rotevo_editorial_pending_for_self",{p_project_id:projectId})).error,"anonymous denied");
 const workspace=await must(service.from("client_workspaces").select("data").eq("client_id",first.clientId).single(),"module fixture");
 await must(service.from("client_workspaces").update({data:{...workspace.data,modules:["execution"]}}).eq("client_id",first.clientId),"disable content");
 assert.deepEqual(await readEligible(recipient),[],"workspace content revoked");
 await must(service.from("client_workspaces").update({data:workspace.data}).eq("client_id",first.clientId),"restore fixture module");
 await must(actorDb(recipient).rpc("rotevo_editorial_workflow_decide",{p_project_id:projectId,p_content_id:"approval-fixture",p_content_version:"V01",p_phase:"final",p_decision:"approved",p_adjustment_body:null}),"complete eligible approval");
 assert.equal(containsFinal(await readEligible(recipient)),false,"completed decision");
 await must(actorDb(strategist).rpc("rotevo_editorial_designate_approver",{p_project_id:projectId,p_phase:"idea",p_approver_user_id:recipient.id,p_reason:"Teste de versão editorial"}),"designate idea");
 await must(actorDb(strategist).rpc("rotevo_editorial_workflow_request",{p_project_id:projectId,p_content_id:"legacy",p_content_version:"V01",p_phase:"idea"}),"request current idea");
 assert.ok((await readEligible(recipient)).some(row=>row.id==="legacy"&&row.version==="V01"),"current version");
 const current=await must(service.from("planning_projects").select("data").eq("id",projectId).single(),"isolated project");
 const saveCalendar=async calendar=>must(service.from("planning_projects").update({data:{...current.data,editorialCalendar:calendar}}).eq("id",projectId),"isolated fixture update");
 await saveCalendar(current.data.editorialCalendar.map(item=>item.id==="legacy"?{...item,status:"idea",version:"V02"}:item));
 assert.ok(!(await readEligible(recipient)).some(row=>row.id==="legacy"),"old request cannot authorize a new idea");
 await saveCalendar(current.data.editorialCalendar);
 await must(service.from("client_users").delete().eq("client_id",first.clientId).eq("user_id",recipient.id),"revoke linked account");
 assert.deepEqual(await readEligible(recipient),[],"revoked authenticated session");
 report.push("AJ-07: conta única, legado, designação, mesmo cliente, outro cliente, revogação, versão e decisão concluída. Indicador/lista e fila da equipe conferidos no navegador.");
 console.log(report.join("\n"));
}catch(error){
 if(lastPage)await snap(lastPage,"falha-sintetica",false).catch(()=>{});
 throw error;
}finally{
 await writeFile(join(evidence,"resultado.json"),JSON.stringify(report,null,2));
 await preservePreview().catch(error=>console.warn("Miniaturas indisponíveis:",error.message));
 await browser.close();
}
