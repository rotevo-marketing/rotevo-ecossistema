import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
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
const reference = "https://example.test/referencia", script = "https://example.test/roteiro";
const deliveryUrl = "https://drive.google.com/file/d/entrega-sintetica/view";
const topic = "Conteúdo sintético com materiais";
const otherTopic = "Conteúdo sintético atribuído ao criar";
const legacyTopic = "Conteúdo sintético legado";
async function tenant(account,index){
 const id=randomUUID(),project=randomUUID();
 await must(service.from("clients").insert({id,name:"Conta sintética "+index,slug:"client-actions-"+index+"-"+seed}),"client");
 await must(service.rpc("rotevo_provision_client_profile",{p_user_id:account.id,p_client_id:id,p_full_name:"Cliente sintético "+index,p_email:account.email,p_enroll_notifications:false}),"linked client profile");
 await must(service.from("client_workspaces").insert({client_id:id,data:{modules:["execution","content"],contracts:[],folders:[]}}),"client workspace");
 const draft = {projectId:project,clientUserId:account.id,actionType:"custom",instructions:"Instrua a equipe.\nReferência: "+reference+"\nRoteiro: "+script,dueDate:date,requestKey:randomUUID()};
 await must(service.from("planning_projects").insert({id:project,client_id:id,title:"Projeto sintético "+index,slug:"project-"+index+"-"+seed,status:"draft",data:{portalModules:["execution","content"],editorialCalendar:index===1?[{id:"legacy",title:legacyTopic,version:"V01",channel:"Instagram",format:"Reels",status:"idea",publishDate:date,visibleToClient:true,preparedClientAction:draft}]:[],executionTimeline:[{id:"task-1",kind:"task",title:"TÍTULO INTERNO DA TAREFA",status:"planned",visibleToClient:false,dueDate:date}]}}),"project");
 return {project,draft};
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
await http(route,strategist,"POST",{projectId,resourceType:"task",resourceId:"task-1",resourceVersion:null,clientUserId:recipient.id,actionType:"record_video",instructions:"Grave no formato combinado.",dueDate:date,requestKey:"client-action:task-"+randomUUID(),expectedAuthorUserId:strategist.id});
await http(route+"?"+query(other),other,"GET",undefined,403);

const browser=await chromium.launch();
let lastPage;
const report=[];
async function login(actor,path){
 const context=await browser.newContext({viewport:{width:1440,height:960},timezoneId:"America/Sao_Paulo",reducedMotion:"reduce"});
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
const snap=(page,name,fullPage=true)=>page.screenshot({path:join(evidence,name+".png"),fullPage});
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
 await saveDraft.click();
 await form.getByText(/rascunho não foi confirmado/).waitFor();
 assert.equal(await form.getByLabel("Instruções",{exact:true}).inputValue(),"Grave em ambiente iluminado.");
 assert.equal((await list(recipient)).assignments.length,2);
 await saveDraft.click();
 await form.getByRole("status").filter({hasText:"Rascunho salvo."}).waitFor();
 await closeEditor();
 await openExisting(topic);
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
 report.push("Rascunhos sem links e com links persistidos. Falha de PATCH preserva os campos. Lista autenticada segue sem liberação.");
 let lostResponse=false, firstAssignmentId;
 await admin.route("**/api/workflow/client-actions",async request=>{
  if(!lostResponse&&request.request().method()==="POST"){
   lostResponse=true;
   const saved=await request.fetch();
   assert.equal(saved.status(),200);
   firstAssignmentId=(await saved.json()).assignment.id;
   return request.fulfill({status:503,json:{error:"Resposta sintética indisponível"}});
  }
  return request.continue();
 });
 await assign.click();
 await form.getByText("Resposta sintética indisponível",{exact:true}).waitFor();
 await assign.click();
 await form.getByRole("status").filter({hasText:"Responsabilidade atribuída à conta"}).waitFor();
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
 assert.equal((await teamList()).assignments.length,4);
 report.push("Atribuição em conteúdo novo ocorre depois de PATCH confirmado. Reenvio após perda de resposta e registro legado retornam a mesma atribuição.");
 const {page:client,context}=await login(recipient,"cliente");
 await client.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Tarefas",exact:true}).click();
 await client.getByRole("button",{name:"Gravar vídeo",exact:true}).waitFor();
 assert.equal(await client.getByText("TÍTULO INTERNO DA TAREFA",{exact:true}).count(),0);
 await client.getByRole("button",{name:"Enviar material",exact:true}).click();
 const panel=client.locator("[data-ui3-client-actions]");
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
 await client.setViewportSize({width:390,height:844});
 await snap(client,"cliente-materiais-mobile",false);
 await client.setViewportSize({width:1440,height:960});
 await panel.getByLabel("Link do arquivo no Google Drive").fill(deliveryUrl);
 await panel.getByRole("button",{name:"Enviar para revisão",exact:true}).click();
 await panel.getByText("Aguardando validação",{exact:true}).waitFor();
 const teamItem=(await teamList()).assignments.find(item=>item.id===firstAssignmentId);
 assert.equal(teamItem.deliveries.length,1);
 assert.equal(teamItem.deliveries[0].driveUrl,deliveryUrl);
 await http(route+"/submit",other,"POST",{assignmentId:firstAssignmentId,driveUrl:deliveryUrl,note:"",requestKey:"other:"+randomUUID(),expectedAuthorUserId:other.id},403);
 await menu.getByRole("button",{name:"Tarefas",exact:true}).click();
 const review=admin.locator("[data-ui3-client-review]").first();
 await review.getByRole("link",{name:"Abrir material no Google Drive",exact:true}).waitFor();
 await snap(admin,"estrategista-revisao");
 await admin.setViewportSize({width:390,height:844});
 await snap(admin,"estrategista-revisao-mobile",false);
 await review.getByRole("button",{name:"Validar entrega",exact:true}).click();
 await review.getByText(/Nenhuma entrega aguardando revisão/).waitFor();
 assert.equal((await list(recipient)).assignments.find(item=>item.id===firstAssignmentId).status,"validated");
 report.push("Responsabilidades de tarefa e conteúdo visíveis à conta vinculada. Links abertos separadamente. Entrega e revisão reais no laboratório. Outra conta bloqueada.");
 console.log(report.join("\n"));
}catch(error){
 if(lastPage)await snap(lastPage,"falha-sintetica",false).catch(()=>{});
 throw error;
}finally{
 await writeFile(join(evidence,"resultado.json"),JSON.stringify(report,null,2));
 await browser.close();
}
