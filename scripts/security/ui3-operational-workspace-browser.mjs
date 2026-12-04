import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createRequire} from "node:module";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createClient} from "@supabase/supabase-js";

const api="http://127.0.0.1:54321";
const candidate="http://127.0.0.1:3000/";
const baseline="http://127.0.0.1:3001/";
assert.equal(process.env.ROTEVO_LOCAL_API_TESTS,"YES_LOCAL_ONLY");
assert.equal(process.env.API_URL,api);
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,api);
const {chromium}=createRequire(join(process.env.ROTEVO_BROWSER_TOOLS,"package.json"))("playwright");
const evidence=join(process.env.RUNNER_TEMP,"workspace-evidence");
await mkdir(evidence,{recursive:true});
const auth={persistSession:false,autoRefreshToken:false};
const service=createClient(api,process.env.SERVICE_ROLE_KEY,{auth});
async function must(promise,label){
 const {data,error}=await promise;
 assert.equal(error,null,label+": "+(error?.message??""));
 return data;
}
const seed=randomUUID();
async function identity(label){
 const email=label+"-"+seed+"@synthetic.invalid",password="Rotevo-local-"+seed+"!";
 const {user}=await must(service.auth.admin.createUser({email,password,email_confirm:true}),"Conta sintética");
 const anon=createClient(api,process.env.ANON_KEY,{auth});
 const {session}=await must(anon.auth.signInWithPassword({email,password}),"Sessão sintética");
 return {id:user.id,email,password,token:session.access_token};
}
const team=await identity("team"),client=await identity("client"),other=await identity("other");
const teamName="Mariana Pereira",clientName="Lucas Silva",hiddenName="Conta de outra organização";
await must(service.from("profiles").insert({id:team.id,email:team.email,full_name:teamName,role:"strategist"}),"Perfil administrativo");
await must(service.from("team_members").insert({user_id:team.id,display_name:teamName,role:"admin",active:true}),"Membro administrativo");
const modules=["execution","content","meetings"];
async function tenant(actor,name,slug){
 const id=randomUUID();
 await must(service.from("clients").insert({id,name,slug}),"Organização sintética");
 await must(service.rpc("rotevo_provision_client_profile",{p_user_id:actor.id,p_client_id:id,p_full_name:name,p_email:actor.email,p_enroll_notifications:true}),"Vínculo sintético");
 await must(service.from("client_workspaces").insert({client_id:id,data:{modules,contracts:[],folders:[]}}),"Módulos sintéticos");
 return id;
}
const tenantId=await tenant(client,clientName,"laboratorio-operacoes");
const otherId=await tenant(other,hiddenName,"laboratorio-conta-isolada");
const projectId=randomUUID();
const format=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});
const now=new Date();
const today=format.format(now);
const day=offset=>format.format(new Date(now.getTime()+offset*86400000));
const tasks=[
 {id:"team-today",title:"Alinhar materiais da reunião",dueDate:today,status:"in_progress",priority:"normal"},
 {id:"team-late",title:"Revisar briefing da campanha",dueDate:day(-1),status:"blocked",priority:"high"}
].map(task=>({...task,kind:"task",owner:teamName,ownerUserId:team.id,visibleToClient:false}));
const assignments=Array.from({length:8},(_,index)=>({
 id:"client-"+index,title:"Responsabilidade "+String(index+1).padStart(2,"0")+" do cliente",
 dueDate:index===6?today:day(index-8),kind:"task",status:"planned",
 priority:index===0?"high":"normal",visibleToClient:true
}));
const approvalTitle="Aprovar roteiro de lançamento";
await must(service.from("planning_projects").insert([
 {id:projectId,client_id:tenantId,title:"Operação de lançamento",slug:"operacao-lancamento",status:"draft",data:{
  portalModules:modules,executionTimeline:[...tasks,...assignments],
  operationalAgenda:[{id:"agenda-today",title:"Reunião de acompanhamento",kind:"meeting",date:today,time:"14:00",status:"planned"}],
  editorialCalendar:[{id:"approval",title:approvalTitle,version:"V01",channel:"YouTube",format:"Vídeo",status:"awaiting_client",publishDate:day(2),visibleToClient:true}]
 }},
 {id:randomUUID(),client_id:otherId,title:"Projeto restrito a outra conta",slug:"projeto-restrito",status:"draft",data:{portalModules:modules}}
]),"Projetos sintéticos");

const path="/api/workflow/client-actions";
async function request(address,endpoint,actor,options={}){
 const {method="GET",body,status=200}=options;
 const response=await fetch(new URL(endpoint,address),{
  method,headers:{Authorization:"Bearer "+actor.token,"Content-Type":"application/json"},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 assert.equal(response.status,status,method+" "+endpoint.split("?")[0]);
 return response.json();
}
let reviewAssignment;
for(const task of assignments){
 const {assignment}=await request(candidate,path,team,{method:"POST",body:{
  projectId,resourceType:"task",resourceId:task.id,resourceVersion:null,clientUserId:client.id,
  actionType:"provide_information",instructions:"Envie a revisão dos materiais do laboratório.",
  dueDate:task.dueDate,priority:task.priority,requestKey:"overview:"+randomUUID(),expectedAuthorUserId:team.id
 }});
 if(task===assignments.at(-1))reviewAssignment=assignment;
}
await request(candidate,path+"/submit",client,{method:"POST",body:{
 assignmentId:reviewAssignment.id,driveUrl:null,note:"Revisão sintética concluída.",
 requestKey:"overview-submit:"+randomUUID(),expectedAuthorUserId:client.id
}});
await request(candidate,path+"?"+new URLSearchParams({projectId,expectedAuthorUserId:other.id}),other,{status:403});
const otherDb=createClient(api,process.env.ANON_KEY,{auth,global:{headers:{Authorization:"Bearer "+other.token}}});
assert.deepEqual(await must(otherDb.rpc("rotevo_editorial_pending_for_self",{p_project_id:projectId}),"Aprovação de outra conta"),[]);

const browser=await chromium.launch();
const checks=[];
async function login(actor,address,route){
 const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:"America/Sao_Paulo",hasTouch:true,locale:"pt-BR",reducedMotion:"reduce"});
 await context.route("**/*",request=>new URL(request.request().url()).hostname==="127.0.0.1"?request.continue():request.abort());
 const page=await context.newPage();
 await page.goto(address);
 await page.getByLabel("E-mail",{exact:true}).fill(actor.email);
 await page.getByLabel("Senha",{exact:true}).fill(actor.password);
 await page.getByRole("button",{name:"Acessar Ecossistema",exact:true}).click();
 await page.waitForURL("**/"+route,{timeout:60000});
 return {context,page};
}
async function capture(page,name){
 await page.evaluate(()=>document.fonts.ready);
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.evaluate(()=>window.scrollTo(0,0));
  const widthActual=await page.evaluate(()=>document.documentElement.scrollWidth);
  if(name.startsWith("depois"))assert.ok(widthActual<=width+1,name+" "+width+" não deve transbordar a página");
  const metrics=await page.evaluate(()=>{
   const element=document.querySelector(".rv-record-layout,.rv-workspace");
   const heading=element?.querySelector("h2,h3");
   const list=element?.querySelector(".rv-work-grid tbody tr");
   return {
    font:element?getComputedStyle(element).fontFamily:null,
    headingSize:heading?getComputedStyle(heading).fontSize:null,
    rowHeight:list?list.getBoundingClientRect().height:null,
    recordColumns:element?.matches(".rv-record-layout")?getComputedStyle(element).gridTemplateColumns:null
   };
  });
  checks.push({name,width,widthActual,...metrics});
  await page.screenshot({path:join(evidence,name+"-"+width+".png"),fullPage:true,animations:"disabled"});
  if(width===1440)await page.screenshot({path:join(evidence,name+"-revisao.jpg"),type:"jpeg",quality:59,animations:"disabled"});
 }
 await page.setViewportSize({width:1440,height:1000});
}
async function checkMobileCollaboration(page,dialog){
 await page.setViewportSize({width:390,height:844});
 const navigation=dialog.getByRole("navigation",{name:"Navegação do registro"});
 const collaboration=navigation.getByRole("button",{name:"Colaboração",exact:true});
 await collaboration.focus();
 await page.keyboard.press("Enter");
 assert.equal(await collaboration.getAttribute("aria-pressed"),"true");
 await dialog.getByRole("complementary",{name:"Colaboração do registro"}).waitFor();
 const details=navigation.getByRole("button",{name:"Detalhes",exact:true});
 await details.tap();
 assert.equal(await details.getAttribute("aria-pressed"),"true");
 await page.setViewportSize({width:1440,height:1000});
}
async function openArea(page,area){
 const nav=page.getByRole("navigation",{name:/Menu do estrategista|Navegação do portal/});
 await nav.getByRole("button",{name:area,exact:true}).click();
}
async function openList(page){
 const list=page.locator(".rv-ui3-editorial-calendar").getByRole("button",{name:"Lista",exact:true}).filter({visible:true});
 if(await list.count())await list.first().click();
}
const linkedTask="Revisar notas da campanha";
const linkedContent="Preparar roteiro de produção";
const message="Mensagem sintética de produção.";
try{
 for(const [version,address] of [["antes",baseline],["depois",candidate]]){
  for(const [portal,actor,route] of [["estrategista",team,"admin"],["cliente",client,"cliente"]]){
   const {context,page}=await login(actor,address,route);
   try{
    await page.getByRole("main",{name:portal==="cliente"?"Visão geral do cliente":"Meu dia na Rotevo"}).waitFor();
    await openArea(page,"Tarefas");
    const table=page.getByRole("region",{name:"Central de tarefas",exact:true});
    await table.getByRole("table").first().waitFor();
    if(portal==="cliente")assert.equal(await table.getByText(tasks[1].title,{exact:true}).count(),0);
    await capture(page,version+"-"+portal+"-tarefas");
    const taskRow=portal==="cliente"
     ?table.getByRole("button",{name:/Fornecer informações/}).first()
     :table.getByRole("button",{name:tasks[1].title,exact:true});
    await taskRow.click();
    const taskDetail=page.getByRole("dialog",{name:/^Detalhes da tarefa/});
    await taskDetail.waitFor();
    await capture(page,version+"-"+portal+"-tarefa-interna");
    if(version==="depois"&&portal==="cliente"){
     await page.setViewportSize({width:390,height:844});
     const sections=taskDetail.getByRole("navigation",{name:"Seções da responsabilidade"});
     const conversation=sections.getByRole("button",{name:"Conversa",exact:true});
     await conversation.focus();
     await page.keyboard.press("Enter");
     assert.equal(await conversation.getAttribute("aria-pressed"),"true");
     await sections.getByRole("button",{name:"Atividade",exact:true}).tap();
     await taskDetail.getByRole("list",{name:"Histórico de atividades"}).waitFor();
     await page.setViewportSize({width:1440,height:1000});
    }
    if(version==="depois"&&portal==="estrategista"){
     await checkMobileCollaboration(page,taskDetail);
     await taskDetail.getByRole("button",{name:"Atividade",exact:true}).click();
     await taskDetail.getByRole("region",{name:"Histórico da atividade"}).waitFor();
    }
    await taskDetail.getByRole("button",{name:"Fechar",exact:true}).press("Escape");
    await taskDetail.waitFor({state:"hidden"});
    await table.getByRole("button",{name:"Kanban",exact:true}).click();
    await page.getByLabel("Quadro Kanban",{exact:true}).waitFor();
    if(version==="depois")assert.ok(await page.locator(".rv-work-board-column").count()>0);
    await capture(page,version+"-"+portal+"-kanban");
    await openArea(page,"Conteúdo");
    const calendar=page.locator(".rv-ui3-editorial-calendar");
    await calendar.getByRole("button",{name:"Mês",exact:true}).click();
    await calendar.getByRole("button",{name:"Próximo mês",exact:true}).waitFor();
    await capture(page,version+"-"+portal+"-calendario");
    await openList(page);
    await calendar.getByRole("button",{name:new RegExp(approvalTitle)}).first().waitFor();
    await capture(page,version+"-"+portal+"-conteudo");
    await calendar.getByRole("button",{name:new RegExp(approvalTitle)}).first().click();
    const contentDetail=page.getByRole("dialog",{name:"Detalhes do conteúdo"});
    await contentDetail.waitFor();
    await capture(page,version+"-"+portal+"-conteudo-interno");
    if(version==="depois")await checkMobileCollaboration(page,contentDetail);
    await contentDetail.getByRole("button",{name:"Fechar",exact:true}).press("Escape");
    await contentDetail.waitFor({state:"hidden"});
    if(version==="depois"&&portal==="estrategista"){
     await calendar.getByRole("button",{name:new RegExp(approvalTitle)}).first().click();
     const detail=page.getByRole("dialog",{name:"Detalhes do conteúdo"});
     await detail.getByRole("button",{name:"Editar conteúdo e situação",exact:true}).click();
     const editor=page.getByRole("dialog",{name:"Editor de conteúdo"});
     const conversation=editor.getByRole("region",{name:"Conversa sobre este item"});
     await conversation.getByLabel("Nova mensagem").fill(message);
     await conversation.getByRole("button",{name:"Enviar mensagem"}).click();
     await conversation.getByText(message,{exact:true}).waitFor();
     await conversation.locator(".rv-work-message-day").waitFor();
     await editor.locator("summary").filter({hasText:"Atividades de produção"}).click();
     await editor.getByRole("button",{name:"Adicionar atividade interna"}).click();
     await editor.getByLabel("Nome da atividade").fill(linkedContent);
     await editor.getByLabel("Prazo da atividade").fill(today);
     await editor.getByRole("button",{name:"Criar atividade"}).click();
     await editor.getByRole("button",{name:linkedContent,exact:true}).waitFor();
     await capture(page,"depois-estrategista-editorial-interno");
     await editor.getByRole("button",{name:"Fechar",exact:true}).click();
     await openArea(page,"Tarefas");
     await page.getByRole("button",{name:tasks[1].title,exact:true}).waitFor();
     await page.getByRole("button",{name:tasks[1].title,exact:true}).click();
     const task=page.getByRole("dialog",{name:"Detalhes da tarefa",exact:true});
     await task.locator("summary").filter({hasText:"Subtarefas internas"}).click();
     await task.getByRole("button",{name:"Adicionar atividade interna"}).click();
     await task.getByLabel("Nome da atividade").fill(linkedTask);
     await task.getByRole("button",{name:"Criar atividade"}).click();
     await task.getByRole("button",{name:linkedTask,exact:true}).waitFor();
     await capture(page,"depois-estrategista-subtarefas");
     const saved=await must(service.from("planning_projects").select("data").eq("id",projectId).single(),"Atividades gravadas");
     const children=saved.data.executionTimeline.filter(row=>row.operationalParent);
     assert.equal(children.length,2,"Uma única tarefa por atividade");
     assert.deepEqual(children.find(row=>row.title===linkedTask)?.operationalParent,{type:"task",id:tasks[1].id});
     assert.deepEqual(children.find(row=>row.title===linkedContent)?.operationalParent,{type:"content",id:"approval"});
     assert.ok(children.every(row=>row.visibleToClient===false));
     await page.reload();
     await page.getByRole("button",{name:linkedContent,exact:true}).waitFor();
     await page.getByRole("button",{name:linkedTask,exact:true}).waitFor();
    }
    if(version==="depois"&&portal==="cliente"){
     assert.equal(await page.getByText(linkedContent,{exact:true}).count(),0);
     assert.equal(await page.getByText(linkedTask,{exact:true}).count(),0);
     await calendar.getByRole("button",{name:new RegExp(approvalTitle)}).first().tap();
     const detail=page.getByRole("dialog",{name:"Detalhes do conteúdo"});
     await detail.waitFor();
     await detail.getByText(message,{exact:true}).waitFor();
     assert.equal(await detail.getByText(linkedContent,{exact:true}).count(),0);
     await capture(page,"depois-cliente-editorial-interno");
     await detail.getByRole("button",{name:"Fechar",exact:true}).press("Escape");
     await detail.waitFor({state:"hidden"});
    }
   }finally{await context.close();}
  }
 }
}finally{
 await writeFile(join(evidence,"workspace-resultados.json"),JSON.stringify(checks,null,2)+"\n");
 await browser.close();
}
console.log("Pacote 02: tarefas, Kanban, conteúdo, persistência, isolamento e responsividade conferidos.");
