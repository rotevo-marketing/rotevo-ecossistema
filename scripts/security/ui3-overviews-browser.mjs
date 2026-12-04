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
const evidence=join(process.env.RUNNER_TEMP,"overview-evidence");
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
  editorialCalendar:[{id:"approval",title:approvalTitle,version:"V01",channel:"Instagram",format:"Reels",status:"awaiting_client",publishDate:day(2),visibleToClient:true}]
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
const observations=[];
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
async function fontReport(context,page,selectors){
 const cdp=await context.newCDPSession(page);
 try{
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const {root}=await cdp.send("DOM.getDocument");
  const results={};
  for(const [key,selector] of Object.entries(selectors)){
   const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector});
   assert.ok(nodeId,"Seletor tipográfico "+selector);
   const {fonts}=await cdp.send("CSS.getPlatformFontsForNode",{nodeId});
   results[key]=fonts;
  }
  return results;
 }finally{await cdp.detach();}
}
try{
 for(const [version,address] of [["antes",baseline],["depois",candidate]]){
  for(const [portal,actor,route,title] of [["estrategista",team,"admin","Meu dia na Rotevo"],["cliente",client,"cliente","Visão geral do cliente"]]){
   const {context,page}=await login(actor,address,route);
   const overview=page.getByRole("main",{name:title});
   await overview.waitFor();
   const overdue=overview.getByRole("region",{name:"Atrasadas",exact:true});
   const approvalHeading=portal==="cliente"?"Aprovações":version==="antes"?"Aprovações aguardando o cliente":"Aprovações com o cliente";
   const approvals=overview.getByRole("region",{name:approvalHeading,exact:true});
   await approvals.getByText(approvalTitle,{exact:true}).waitFor();
   if(portal==="cliente"){
    await overview.getByRole("link",{name:/^Atrasadas\s+6$/}).waitFor();
    assert.equal(await overview.getByText("Projeto restrito a outra conta").count(),0);
   }else{
    await overdue.getByText(tasks[1].title,{exact:true}).waitFor();
    await overview.getByRole("heading",{name:"Resumo financeiro"}).waitFor();
    await overview.getByRole("heading",{name:"Agenda",exact:true}).waitFor();
    await overview.getByRole("heading",{name:"Entregas para validar"}).waitFor();
    if(version==="depois")await overview.getByRole("link",{name:/^Entregas para validar\s+1$/}).waitFor();
   }
   await page.evaluate(()=>document.fonts.ready);
   const fonts=await fontReport(context,page,{
    heading:"main[aria-label='"+title+"'] header h2",
    indicator:version==="antes"?"main[aria-label='"+title+"'] .rv-ds-metric strong":".rv-overview-metric-label"
   });
   for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:width===390?844:1000});
    await page.evaluate(()=>window.scrollTo(0,0));
    const measures=await overview.evaluate(main=>{
     const heading=main.querySelector("header h2"),metric=main.querySelector(".rv-ds-metric[data-emphasized]");
     const row=main.querySelector("tbody tr:has(td[data-task-column='title'])");
     const owner=row?.querySelector("[data-task-column='owner']");
     const avatar=owner?.querySelector("summary,[data-overview-owner]");
     const firstCell=row?.querySelector("td[data-task-column='title']");
     const style=element=>{
      if(!element)return null;
      const s=getComputedStyle(element);
      return {family:s.fontFamily,weight:s.fontWeight,size:s.fontSize,background:s.backgroundColor,color:s.color,border:s.borderInlineEndWidth};
     };
     const center=element=>{const b=element.getBoundingClientRect();return b.left+b.width/2;};
     return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,heading:style(heading),metric:style(metric),rowHeight:row?.getBoundingClientRect().height,
      cell:style(firstCell),avatarOffset:avatar&&owner?Math.abs(center(avatar)-center(owner)):null,icons:main.querySelectorAll("svg").length};
    });
    if(version==="depois"){
     assert.ok(measures.documentWidth<=width+1,portal+" com transbordamento em "+width);
     assert.equal(measures.metric?.background,"rgb(255, 255, 255)",portal+" cartão de atraso");
     assert.ok(measures.icons>0);
     assert.ok(measures.avatarOffset===null||measures.avatarOffset<=3,portal+" avatar em "+width);
    }
    observations.push({version,portal,width,fonts,...measures});
    await page.screenshot({path:join(evidence,version+"-"+portal+"-"+width+".png"),fullPage:true,animations:"disabled"});
    if(width===1440)await page.screenshot({path:join(evidence,version+"-"+portal+"-revisao.jpg"),type:"jpeg",quality:66,animations:"disabled"});
   }
   if(version==="depois"){
    assert.ok(fonts.heading.some(font=>font.isCustomFont&&/Poppins/i.test(font.familyName)),portal+" Poppins renderizada");
    assert.ok(fonts.indicator.some(font=>font.isCustomFont&&/Figtree/i.test(font.familyName)),portal+" Figtree renderizada");
    if(portal==="cliente"){
     assert.equal(await overdue.locator("td[data-task-column='title']").count(),5);
     const avatar=overdue.locator("summary").first();
     await avatar.tap();
     assert.equal(await avatar.locator("..").getAttribute("open"),"");
     await page.keyboard.press("Escape");
     assert.equal(await avatar.locator("..").getAttribute("open"),null);
     await overdue.getByRole("button",{name:"Ver todas as atrasadas"}).tap();
     const tasksRegion=page.getByRole("region",{name:"Central de tarefas",exact:true});
     const rows=tasksRegion.locator("td[data-task-column='title']");
     await rows.nth(5).waitFor();
     assert.equal(await rows.count(),6,"A Central mantém o filtro de atraso");
     assert.equal(await tasksRegion.getByText("Responsabilidade 07 do cliente",{exact:true}).count(),0);
    }
   }
   await context.close();
  }
 }
}finally{
 await writeFile(join(evidence,"medicoes.json"),JSON.stringify(observations,null,2)+"\n");
 await browser.close();
}
console.log("Visões Gerais autenticadas e medidas nos 2 portais, antes e depois, em 1440, 768 e 390 px.");
