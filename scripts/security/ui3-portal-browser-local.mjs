// Viewport smoke tests of the real Client and Strategist portals on disposable local Supabase.
// No external network, hosted identities or customer data.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {createClient} from "@supabase/supabase-js";
import {EMPTY_COMPANY_ANALYSIS,publicCompanyAnalysis} from "../../src/lib/planning/companyAnalysis.ts";
import {chromium} from "playwright";
import axe from "axe-core";
const api=process.env.API_URL,app=process.env.ROTEVO_LOCAL_APP_URL;
assert.equal(process.env.ROTEVO_LOCAL_API_TESTS,"YES_LOCAL_ONLY");
assert.equal(api,"http://127.0.0.1:54321");
assert.equal(app,"http://127.0.0.1:3000/");
const db=createClient(api,process.env.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const suffix=randomUUID();
async function must(query,label){const r=await query;assert.equal(r.error,null,label+": "+(r.error?.message??""));return r.data;}
async function identity(role){
 const email="ui3-"+role+"-"+suffix+"@synthetic.invalid",password="Local-Ui3-"+suffix+"!";
 const {user}=await must(db.auth.admin.createUser({email,password,email_confirm:true}),"create "+role);
 await must(db.from("profiles").insert({id:user.id,email,role:role==="client-secondary"?"client":role,full_name:"Synthetic "+role}),"create profile "+role);
 if(role==="strategist")await must(db.from("team_members").insert({user_id:user.id,display_name:"Synthetic Administrator",role:"admin",active:true}),"admin membership");
 return {email,password,id:user.id};
}
const admin=await identity("strategist"),client=await identity("client"),secondAccount=await identity("client-secondary");
const clientId=randomUUID(),projectId=randomUUID();
await must(db.from("clients").insert({id:clientId,name:"Synthetic Portal Client",slug:"browser-"+suffix}),"client");
await must(db.from("profiles").update({client_id:clientId}).eq("id",client.id),"client association");
await must(db.from("client_users").insert({client_id:clientId,user_id:client.id}),"client account membership for workflow authorization");
const releasedRich={format:"blocknote-v1",blocks:[{id:"released-html",type:"visualHtml",props:{label:"Documento publicado sintético",description:"Leitura autorizada",height:300,markup:"<section><p>PLANNING_PUBLIC_CANARY</p></section>",stylesheet:"section{padding:12px}p{color:#344054}"},children:[]}]};
const unreleasedRich={format:"blocknote-v1",blocks:[{id:"unreleased",type:"paragraph",content:"PLANNING_DRAFT_SECRET"}]};
const company=structuredClone(EMPTY_COMPANY_ANALYSIS);
company.identity.displayName="Empresa V5 publicada";
const overflowDate=new Date().toISOString().slice(0,7)+"-14";
const overflowItems=Array.from({length:13},(_,i)=>({id:"overflow-"+i,
 title:i===12?"Conteúdo interno do calendário":`Conteúdo sintético ${String(i+1).padStart(2,"0")}`,
 channel:"YouTube",format:"Vídeo",version:"01",status:"production",publishDate:overflowDate,visibleToClient:i!==12}));
const planData={publishedCompanyAnalysis0201:publicCompanyAnalysis(company),internalNotes:"DO_NOT_EXPOSE_INTERNAL_FIXTURE",editorialCalendar:[{id:"ui3-drive-demo",title:"Synthetic Drive Delivery",version:"01",status:"idea",visibleToClient:true},...overflowItems],planningClientAccessEnabled:true,ecosystem2027:{version:1,selectedDocumentCodes:["01.06"],presentedDocumentCodes:["01.06"],documents:{"01.06":{content:"PLANNING_DRAFT_SECRET",richContent:unreleasedRich,reviewStatus:"approved",updatedAt:"2026-11-10T00:00:00Z",publishedAt:"2026-11-10T00:00:00Z",publishedContent:"PLANNING_PUBLIC_CANARY",publishedRichContent:releasedRich}}}};
await must(db.from("planning_projects").insert({id:projectId,client_id:clientId,title:"Synthetic Portal Plan",slug:"browser-"+suffix,status:"published",data:planData}),"project");
const secondClientId=randomUUID(),secondProjectId=randomUUID();
await must(db.from("clients").insert({id:secondClientId,name:"Synthetic Other Client",slug:"browser-other-"+suffix}),"second synthetic client");
await must(db.from("profiles").update({client_id:secondClientId}).eq("id",secondAccount.id),"second client association");
await must(db.from("client_users").insert({client_id:secondClientId,user_id:secondAccount.id}),"linked synthetic recipient");
await must(db.from("planning_projects").insert({id:secondProjectId,client_id:secondClientId,title:"Synthetic Other Project",slug:"browser-other-"+suffix,status:"published",data:{executionTimeline:[]}}),"second synthetic project");
const sharedContract={id:randomUUID(),title:"Contrato Sintético Visível",status:"active",service:"Planejamento Estratégico",summary:"Escopo aprovado para teste exclusivamente sintético.",scope:["Diagnóstico autorizado","Planejamento autorizado"],startDate:"2026-11-10",endDate:"2027-02-10",signedDate:"2026-11-10",documentUrl:"",visibleToClient:true,history:[{id:randomUUID(),title:"Contrato formalizado",date:"2026-11-10"}]};
const privateContract={...sharedContract,id:randomUUID(),title:"PRIVATE_CONTRACT_CANARY",visibleToClient:false};
await must(db.from("client_workspaces").insert({client_id:clientId,data:{modules:["planning","content","meetings","contract","finance"],contracts:[sharedContract,privateContract],folders:[]}}),"workspace");

// Only synthetic tenant and a loopback API: assign a Drive delivery before testing browser reload.
const syntheticAuth=createClient(api,process.env.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const adminLogin=await must(syntheticAuth.auth.signInWithPassword({email:admin.email,password:admin.password}),"login synthetic strategist to assign client deliverable");
const assignResult=await fetch(new URL("/api/workflow/client-actions",app),{
 method:"POST",headers:{Authorization:"Bearer "+adminLogin.session.access_token,"Content-Type":"application/json"},
 body:JSON.stringify({projectId,resourceType:"content",resourceId:"ui3-drive-demo",resourceVersion:"01",
 clientUserId:client.id,actionType:"send_material",instructions:"Enviar URL sintética da entrega no Google Drive",
 dueDate:null,requestKey:"ui3-browser-delivery-"+randomUUID(),expectedAuthorUserId:admin.id})
});
assert.equal(assignResult.status,200,"synthetic assignment must be available before client browser login");
const assignmentPayload=await assignResult.json();assert.ok(assignmentPayload.assignment?.id);
async function verifyCalendarOverflow(page,{clientView}){
 const overflowDay=overflowDate.split("-").reverse().join("/");
 const total=clientView?12:13;
 const calendar=page.locator(".rv-ui3-editorial-calendar");
 const monthView=calendar.locator(".rv-ui3-editorial-month");
 await monthView.waitFor();
 const channel=calendar.getByRole("group",{name:"Filtrar conteúdos por canal"}).getByRole("button",{name:"YouTube",exact:true});
 await channel.click();
 const trigger=calendar.getByRole("button",{name:`Ver os ${total} conteúdos de ${overflowDay}`,exact:true});
 assert.equal((await trigger.textContent()).trim(),`+${total-2} · Ver todos`);
 const month=await calendar.getByRole("heading",{level:3}).textContent();
 const url=page.url();
 const popup=calendar.getByRole("region",{name:`Conteúdos de ${overflowDay}`,exact:true});
 const visible=()=>popup.waitFor({state:"visible"});
 const hidden=()=>popup.waitFor({state:"hidden"});
 await trigger.click();await visible();
 assert.equal(await popup.getByRole("listitem").count(),total);
 assert.equal(await popup.getByText("Conteúdo interno do calendário",{exact:true}).count(),clientView?0:1);
 await popup.getByText("YouTube · Vídeo",{exact:true}).first().waitFor();
 await popup.getByRole("button",{name:"Fechar conteúdos do dia",exact:true}).click();
 await hidden();
 await trigger.click();await visible();
 await page.mouse.click(2,2);await hidden();
 await trigger.click();await visible();
 await page.setViewportSize({width:900,height:640});
 await page.waitForFunction(()=>{
  const el=document.querySelector("[popover]:popover-open");
  if(!el)return false;
  const r=el.getBoundingClientRect(),root=document.documentElement;
  return r.left>=0&&r.top>=0&&r.right<=root.clientWidth&&r.bottom<=root.clientHeight;
 });
 const list=popup.getByRole("list");
 assert.ok(await list.evaluate(el=>el.scrollHeight>el.clientHeight));
 await page.setViewportSize({width:1440,height:900});
 const chosen=popup.getByRole("button",{name:/Conteúdo sintético 12/});
 await chosen.click();await hidden();
 const detail=page.getByRole("dialog",{name:"Detalhes do conteúdo",exact:true});
 await detail.getByRole("heading",{name:"Conteúdo sintético 12",exact:true}).waitFor();
 await detail.getByRole("button",{name:"Fechar",exact:true}).click();
 await detail.waitFor({state:"hidden"});
 assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
 assert.equal(page.url(),url);
 assert.equal(await calendar.getByRole("heading",{level:3}).textContent(),month);
 assert.equal(await channel.getAttribute("aria-pressed"),"true");
 assert.ok(await monthView.isVisible());
 await calendar.getByRole("group",{name:"Filtrar conteúdos por canal"}).getByRole("button",{name:"Todos os canais",exact:true}).click();
 console.log("PASS editorial overflow "+(clientView?"client":"strategist")+": authorized rows, close controls, viewport bounds, scroll, detail and calendar state");
}
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
async function session(role,account,path,destination){
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:"pt-BR"});
 await page.goto(new URL(path,app).href,{waitUntil:"networkidle"});
 await page.waitForTimeout(350);
 await page.getByLabel("E-mail").fill(account.email);
 await page.getByLabel("Senha",{exact:true}).fill(account.password);
 await page.getByRole("button",{name:"Acessar Ecossistema"}).click();
 await page.waitForURL("**"+destination,{timeout:25000});
 await page.getByRole("heading",{name:"Visão geral",exact:true}).first().waitFor({timeout:22000});
 return page;
}
async function checkWidths(role,page){
 for(const width of [320,375,390,430,768,1024,1440]){
  await page.setViewportSize({width,height:900});
  await page.waitForTimeout(120);
  const measured=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  assert.ok(measured.scroll<=measured.viewport+1,role+" overflow at "+width+"px: "+JSON.stringify(measured));
  assert.equal(await page.getByRole("heading",{name:"Visão geral",exact:true}).first().count(),1);
  console.log("PASS "+role+" responsive viewport "+width+" px");
 }
 await page.setViewportSize({width:390,height:900});
 await page.screenshot({path:process.env.RUNNER_TEMP+"/ui3-synthetic-"+role+"-390.png",fullPage:true});
 await page.addScriptTag({content:axe.source});
 const scan=await page.evaluate(async()=>await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}));
 const serious=scan.violations.filter(v=>v.impact==="serious"||v.impact==="critical");
 console.log("ACCESSIBILITY",role,JSON.stringify(scan.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary?.slice(0,450),html:n.html?.slice(0,180)}))}))));
 assert.equal(serious.length,0,role+" critical/serious automated WCAG violations: "+JSON.stringify(serious.map(v=>({id:v.id,nodes:v.nodes.length}))));

}
/** Synthetic-only visual audit; no feature flags enabled, no backend mutations. */
async function auditAppearance(role,page){
 for(const mode of ["light","dark"]){
  await page.setViewportSize({width:390,height:900});
  await page.evaluate(value=>{document.documentElement.dataset.rotevoAppearance=value;},mode);
  await page.waitForTimeout(180);
  const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  assert.ok(dimensions.scroll<=dimensions.viewport+1,role+" "+mode+" horizontal overflow");
  if(mode==="dark"){
   const shell=page.locator("main.rv-ui3");
   assert.equal(await shell.evaluate(element=>getComputedStyle(element).backgroundColor),"rgb(0, 0, 0)",role+" dark workspace canvas");
  }
  await page.screenshot({path:process.env.RUNNER_TEMP+"/ui3-synthetic-"+role+"-"+mode+"-390.png",fullPage:true});
  await page.addScriptTag({content:axe.source});
  const report=await page.evaluate(async()=>await window.axe.run(document,{runOnly:{type:"rule",values:["color-contrast"]}}));
  const issues=report.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary?.slice(0,190)}))}));
  console.log("APPEARANCE_VISUAL_AUDIT",role,mode,JSON.stringify(issues));
  if(mode==="dark"&&issues.length)console.log("NO_GO_DARK_VISUAL_AUDIT",role,JSON.stringify(issues));
 }
 await page.evaluate(()=>document.documentElement.removeAttribute("data-rotevo-appearance"));
}

try {
 const customer=await session("client",client,"/","/cliente");
  await auditAppearance('client',customer);
 // Verify the actual per-account UI preference, media query switching, and persistence (not only forced CSS tokens).
 await customer.setViewportSize({width:390,height:900});
 await customer.emulateMedia({colorScheme:"dark"});
 await customer.getByRole("button",{name:"Abrir menu da conta"}).click();
 const appearance=customer.getByRole("group",{name:"Aparência da plataforma"});
 await appearance.getByRole("button",{name:"Sistema"}).waitFor();
 await appearance.getByRole("button",{name:"Sistema"}).click();
 await customer.waitForFunction(()=>document.documentElement.dataset.rotevoAppearance==="dark");
 assert.equal(await appearance.getByRole("button",{name:"Sistema"}).getAttribute("aria-pressed"),"true");
 await customer.emulateMedia({colorScheme:"light"});
 await customer.waitForFunction(()=>document.documentElement.dataset.rotevoAppearance==="light");
 await appearance.getByRole("button",{name:"Escuro"}).click();
 await customer.waitForFunction(()=>document.documentElement.dataset.rotevoAppearance==="dark");
 await customer.emulateMedia({colorScheme:"light"});
 assert.equal(await customer.locator("html").getAttribute("data-rotevo-appearance"),"dark","explicit dark overrides system");
 await appearance.getByRole("button",{name:"Sistema"}).click();
 await customer.waitForFunction(()=>document.documentElement.dataset.rotevoAppearance==="light");
 await customer.getByRole("button",{name:"Fechar menu da conta"}).click();
 await customer.reload({waitUntil:"domcontentloaded",timeout:45000});
 await customer.getByRole("heading",{name:"Visão geral",exact:true}).first().waitFor();
 await customer.waitForFunction(()=>document.documentElement.dataset.rotevoAppearance==="light");
 await customer.getByRole("button",{name:"Abrir menu da conta"}).click();
 const savedChoice=customer.getByRole("group",{name:"Aparência da plataforma"}).getByRole("button",{name:"Sistema"});
 await savedChoice.waitFor();
 assert.equal(await savedChoice.getAttribute("aria-pressed"),"true","system preference persists across reload");
 await customer.getByRole("button",{name:"Fechar menu da conta"}).click();
 console.log("PASS client appearance UI: system dark/light, explicit override, saved account preference and reload");
 // Full UI tests the assigned Drive delivery. Minimal release must prove the pilot is NOT mounted.
 const clientPortalSource=readFileSync(new URL("../../src/app/cliente/page.tsx",import.meta.url),"utf8");
 const delivery=customer.locator("[data-ui3-client-actions]");
 if(clientPortalSource.includes("assignmentUserId=")){
  const openTasks=async()=>{await customer.getByText("Carregando seu ambiente...").waitFor({state:"hidden",timeout:20000});const menu=customer.getByRole("button",{name:"Menu",exact:true});if(await menu.isVisible())await menu.click();await customer.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Tarefas",exact:true}).click();};
  await openTasks();
  const assignedTask=customer.getByRole("button",{name:"Enviar material · Synthetic Drive Delivery",exact:true});
  await assignedTask.waitFor({timeout:20000});
  assert.equal(await assignedTask.count(),1,"assignment appears once in task list");
  assert.equal(await customer.getByText("Atribuídas a mim",{exact:true}).count(),0);
  await assignedTask.click();
  await delivery.getByText("Enviar URL sintética da entrega no Google Drive").waitFor();
  await customer.getByRole("dialog",{name:/Detalhes da tarefa/}).getByRole("button",{name:"Fechar",exact:true}).click();
  await customer.getByRole("button",{name:"Kanban",exact:true}).click();
  await assignedTask.click();
  await delivery.getByLabel("Link do arquivo no Google Drive").fill("https://drive.google.com/file/d/synthetic-browser-ui3/view");
  await delivery.getByLabel("Observação (opcional)").fill("Observação sintética da entrega.");
  await delivery.getByRole("button",{name:"Enviar para revisão"}).click();
  await delivery.getByText("Aguardando validação",{exact:true}).waitFor({timeout:20000});
  await customer.reload({waitUntil:"domcontentloaded",timeout:45000});await openTasks();
  await assignedTask.click();
  await delivery.getByText("Aguardando validação",{exact:true}).waitFor({timeout:20000});
  assert.equal(await delivery.getByLabel("Link do arquivo no Google Drive").count(),0,"submitted delivery is no longer editable after refresh");
  await customer.getByRole("dialog",{name:/Detalhes da tarefa/}).getByRole("button",{name:"Fechar",exact:true}).click();
  const menu=customer.getByRole("button",{name:"Menu",exact:true});if(await menu.isVisible())await menu.click();await customer.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Visão geral",exact:true}).click();
  console.log("PASS browser client Drive URL submission and persisted status after refresh");
 }else{
  assert.equal(await delivery.count(),0,"client action pilot must stay hidden in minimal release");
  console.log("PASS browser client actions pilot remains unmounted in minimal release");
 }
 await checkWidths("client",customer);
 // Inspect an explicitly shared contract in the real portal (desktop nav, all four tabs).
 await customer.setViewportSize({width:1440,height:900});
 await customer.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Contrato"}).click();
 await customer.getByRole("heading",{name:"Contrato Sintético Visível"}).waitFor();
 assert.equal(await customer.getByText("PRIVATE_CONTRACT_CANARY").count(),0,"unshared contract must not be projected");
 const contractTabs=customer.getByRole("tablist",{name:"Detalhes do contrato"});
 for(const label of ["Resumo","Escopo contratado","Documento","Histórico"]){
  await contractTabs.getByRole("tab",{name:label}).click();
  assert.equal(await contractTabs.getByRole("tab",{name:label}).getAttribute("aria-selected"),"true");
  assert.equal(await customer.getByRole("tabpanel").count(),1);
 }
 await contractTabs.getByRole("tab",{name:"Escopo contratado"}).click();
 await customer.getByText("Diagnóstico autorizado").waitFor();
 await customer.getByText("Planejamento autorizado").waitFor();
 await contractTabs.getByRole("tab",{name:"Resumo"}).click();
 await customer.getByText("Escopo aprovado para teste exclusivamente sintético.").waitFor();
 for(const width of [320,375,390,430,768,1024,1440]){
  await customer.setViewportSize({width,height:900});
  await customer.waitForTimeout(100);
  const measure=await customer.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  assert.ok(measure.scroll<=measure.viewport+1,"Contract page overflow at "+width+"px: "+JSON.stringify(measure));
  await customer.getByRole("heading",{name:"Contrato Sintético Visível"}).waitFor();
  console.log("PASS shared contract responsive viewport",width,"px");
 }
 await customer.setViewportSize({width:390,height:900});
 await customer.screenshot({path:process.env.RUNNER_TEMP+"/ui3-synthetic-shared-contract-390.png",fullPage:true});
 for(const label of ["Resumo","Escopo contratado","Documento","Histórico"]){
  const tab=contractTabs.getByRole("tab",{name:label});
  await tab.click();
  // Audit settled visual states, not intermediate CSS transition frames.
  await customer.waitForTimeout(400);
  await customer.addScriptTag({content:axe.source});
  const scan=await customer.evaluate(async()=>await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}));
  const serious=scan.violations.filter(v=>v.impact==="serious"||v.impact==="critical");
  console.log("ACCESSIBILITY shared contract",label,JSON.stringify(scan.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary?.slice(0,280)}))}))));
  assert.equal(serious.length,0,"Shared contract "+label+" WCAG issues: "+JSON.stringify(serious.map(v=>({id:v.id,nodes:v.nodes.length}))));
 }
 await contractTabs.getByRole("tab",{name:"Resumo"}).click();
 // Keyboard navigation test is automated and does not replace a human screen reader.
 const firstTab=contractTabs.getByRole("tab",{name:"Resumo"});
 await firstTab.focus();
 assert.equal(await firstTab.getAttribute("aria-selected"),"true");
 await customer.keyboard.press("ArrowRight");
 const scopeTab=contractTabs.getByRole("tab",{name:"Escopo contratado"});
 assert.equal(await scopeTab.getAttribute("aria-selected"),"true","ArrowRight must activate next tab");
 assert.equal(await scopeTab.evaluate(node=>node===document.activeElement),true,"focus must follow active tab");
 await customer.keyboard.press("End");
 const lastTab=contractTabs.getByRole("tab",{name:"Histórico"});
 assert.equal(await lastTab.getAttribute("aria-selected"),"true","End must activate last tab");
 await customer.keyboard.press("Home");
 assert.equal(await firstTab.getAttribute("aria-selected"),"true","Home must activate first tab");
 assert.equal(await customer.getByRole("tabpanel").getAttribute("aria-labelledby"),await firstTab.getAttribute("id"),"tabpanel maps active tab");
 console.log("PASS shared contract keyboard ArrowRight/Home/End, focus and ARIA tabpanel mapping");
 console.log("PASS synthetic shared contract visual, four tabs, authorized scope and hidden contract excluded");

 // Published V5 page on an existing project; historical documents stay private.
 await customer.setViewportSize({width:1440,height:900});
 await customer.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Planejamento",exact:true}).click();
 await customer.getByText("Empresa V5 publicada",{exact:true}).waitFor({timeout:15000});
 assert.equal(await customer.getByText("PLANNING_PUBLIC_CANARY").count(),0,"historical publication must not appear in V5");
 assert.equal(await customer.getByRole("button",{name:/Investigar/}).count(),0,"investigation stays internal");
 assert.equal(await customer.getByText("PLANNING_DRAFT_SECRET").count(),0,"private draft must not be displayed");
 assert.equal(await customer.getByText("DO_NOT_EXPOSE_INTERNAL_FIXTURE").count(),0,"internal notes must remain absent");
 for(const width of [320,375,390,430,768,1024,1440]){
  await customer.setViewportSize({width,height:900});
  await customer.waitForTimeout(100);
  const measure=await customer.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  assert.ok(measure.scroll<=measure.viewport+1,"Published planning overflow at "+width+"px: "+JSON.stringify(measure));
  await customer.getByText("Empresa V5 publicada",{exact:true}).waitFor();
  console.log("PASS published planning responsive viewport",width,"px");
 }
 await customer.setViewportSize({width:390,height:900});
 await customer.screenshot({path:process.env.RUNNER_TEMP+"/ui3-synthetic-published-planning-390.png",fullPage:true});
 await customer.addScriptTag({content:axe.source});
 const planScan=await customer.evaluate(async()=>await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}));
 console.log("ACCESSIBILITY published planning",JSON.stringify(planScan.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary?.slice(0,280)}))}))));
 assert.equal(planScan.violations.filter(v=>v.impact==="serious"||v.impact==="critical").length,0,"published planning critical/serious WCAG violations");
 console.log("PASS existing published planning uses V5 and hides historical content");
 assert.equal(await customer.getByText("DO_NOT_EXPOSE_INTERNAL_FIXTURE").count(),0,"private data stays hidden");
 await customer.setViewportSize({width:1440,height:900});
 await customer.getByRole("navigation",{name:"Navegação do portal"}).getByRole("button",{name:"Conteúdo",exact:true}).click();
 await verifyCalendarOverflow(customer,{clientView:true});
 await customer.close();
 const strategist=await session("strategist",admin,"/estrategista/login","/admin");
 await checkWidths("strategist",strategist);
  await auditAppearance('strategist',strategist);
 await strategist.setViewportSize({width:1440,height:900});
 const accountButton=strategist.getByRole("button",{name:/Abrir menu de/});
 await accountButton.waitFor();
 assert.ok((await accountButton.innerText()).trim().length<=2,"strategist name must stay inside the expanded account menu");
 await accountButton.click();
 await strategist.getByRole("button",{name:"Sair",exact:true}).waitFor();
 const darkOption=strategist.getByRole("group",{name:"Aparência da plataforma"}).getByRole("button",{name:"Escuro",exact:true});
 await darkOption.click();
 const currentTheme=()=>strategist.locator("html").getAttribute("data-rotevo-appearance");
 await strategist.waitForFunction(()=>document.documentElement.dataset.rotevoAppearance==="dark");
 await accountButton.click();
 for(const moduleName of ["Visão geral","Projetos"]){
  await strategist.getByRole("button",{name:moduleName,exact:true}).click();
  const launcher=strategist.getByRole("button",{name:"Novo planejamento",exact:true}).first();
  const workspaceUrl=strategist.url();
  await launcher.click();
  const planning=strategist.getByRole("dialog",{name:"Novo planejamento",exact:true});
  await planning.waitFor();
  assert.equal(await currentTheme(),"dark","planning modal must inherit dark account appearance");
  assert.equal(strategist.url(),workspaceUrl,"opening the dialog must keep the original module URL");
  assert.ok(await launcher.isVisible(),"the original module remains mounted behind the dialog");
  const backdrop=await planning.evaluate(element=>{
   const wrapper=element.parentElement;
   return [getComputedStyle(wrapper).backgroundColor,getComputedStyle(wrapper.firstElementChild).backgroundColor];
  });
  assert.deepEqual(backdrop,["rgba(0, 0, 0, 0)","rgba(0, 0, 0, 0.55)"],"only the translucent backdrop covers the workspace");
  const headerBackground=await planning.locator("header").first().evaluate(element=>getComputedStyle(element).backgroundColor);
  assert.equal(headerBackground,"rgb(23, 23, 23)","planning dialog header must be graphite");
  await planning.getByRole("button",{name:"Fechar cadastro",exact:true}).click();
  await planning.waitFor({state:"hidden"});
  assert.equal(await currentTheme(),"dark","closing planning modal must not clear account theme");
 }
 await strategist.getByRole("button",{name:"Clientes",exact:true}).click();
 assert.equal(await currentTheme(),"dark","module navigation must retain account theme");
 await strategist.getByRole("heading",{name:"Cadastro de clientes"}).waitFor();
 const clientDirectoryRow=strategist.locator(".rv-ui2-directory-row").filter({hasText:"Synthetic Portal Client"});
  await clientDirectoryRow.waitFor({state:"visible",timeout:20000});
  await clientDirectoryRow.hover();
  await strategist.waitForFunction(()=>{const row=document.querySelector(".rv-ui2-directory-row:hover");return row&&getComputedStyle(row).backgroundColor==="rgb(37, 37, 37)";});
  await clientDirectoryRow.getByRole("button",{name:"Detalhes",exact:true}).click();
 const details=strategist.getByRole("dialog",{name:"Synthetic Portal Client"});
 await details.waitFor();
 assert.equal(await details.locator('button[aria-label="Fechar detalhes do cliente"]').count(),1,"client modal needs accessible close button");
 const detailsBox=await details.boundingBox();
 assert.ok(detailsBox&&Math.abs(detailsBox.x+detailsBox.width/2-720)<50,"client details must be centered");
 await details.getByRole("button",{name:"Fechar detalhes do cliente"}).click();
 assert.equal(await strategist.getByRole("dialog",{name:"Synthetic Portal Client"}).count(),0);
 console.log("PASS admin client details central modal, close and visible user menu");
 await strategist.getByRole("button",{name:"Onboarding",exact:true}).click();
 const onboardingRow=strategist.getByRole("row").filter({hasText:"Synthetic Portal Client"});
 await onboardingRow.waitFor();
 assert.ok(await onboardingRow.locator("span[aria-hidden=true] > span, span[aria-hidden=true]").count()>0,"onboarding row includes client avatar");
 await onboardingRow.getByRole("button",{name:/Iniciar|Gerenciar/}).click();
 const onboardingModal=strategist.getByRole("dialog",{name:"Gerenciar onboarding"});
 await onboardingModal.waitFor();
 const onboardingBox=await onboardingModal.boundingBox();
 assert.ok(onboardingBox&&Math.abs(onboardingBox.x+onboardingBox.width/2-720)<50,"onboarding management must be centered");
 await onboardingModal.getByRole("button",{name:"Fechar"}).click();
 assert.equal(await strategist.getByRole("dialog",{name:"Gerenciar onboarding"}).count(),0);
 console.log("PASS admin onboarding avatar/action and central modal with close; no checklist mutations");
 async function prepareResponsibility(editor,content=false){
  await editor.getByRole("region",{name:"Responsabilidade do cliente"}).getByRole("button",{name:"Preparar responsabilidade do cliente"}).click();
  await editor.getByLabel("Conta do cliente").selectOption(secondAccount.id);
  await editor.getByLabel("Instruções").fill("Instrução sintética preparada para liberação posterior.");
  await editor.getByLabel("Prazo",{exact:true}).fill("2027-01-12");
  await editor.getByRole("button",{name:content?"Salvar rascunho":"Preparar no formulário"}).click();
  await editor.getByText(content?"Rascunho salvo.":"Preparação no formulário.",{exact:false}).first().waitFor();
 }
 // The second client's new task must appear immediately even when urgency sorting would place it on another page.
 await strategist.getByRole("button",{name:"Tarefas",exact:true}).click();
 await strategist.getByRole("heading",{name:"Central de tarefas"}).waitFor();
 const strategistAssignment=strategist.getByRole("button",{name:"Enviar material · Synthetic Drive Delivery",exact:true});
 await strategistAssignment.waitFor();
 assert.equal(await strategistAssignment.count(),1);
 const assignmentRow=strategist.getByRole("row").filter({has:strategistAssignment});
 const statusCell=assignmentRow.locator('[data-ui3-color-cell="status"]');
 const priorityCell=assignmentRow.locator('[data-ui3-color-cell="priority"]');
 assert.equal(await statusCell.count(),1);
 assert.equal(await priorityCell.count(),1);
 assert.equal(await statusCell.getAttribute("aria-disabled"),"true");
 assert.match(await statusCell.innerText(),/Aguardando validação/);
 assert.equal(await assignmentRow.getByRole("link",{name:/Abrir projeto/}).count(),1);
 assert.equal(await assignmentRow.getByRole("button",{name:/Responsável por/}).getAttribute("aria-disabled"),"true");
 assert.equal(await assignmentRow.locator('[aria-label^="Prazo de"]').count(),1);
 assert.notEqual(await statusCell.locator(".rv-ui3-task-cell-label").evaluate(element=>getComputedStyle(element).backgroundColor),"rgba(0, 0, 0, 0)");
 const taskState=await must(db.from("planning_projects").select("id,data"),"synthetic task counters");
 const countedKeys=new Set(taskState.flatMap(project=>(project.data?.executionTimeline??[]).filter(item=>!item.deletedAt).map(item=>project.id+":"+item.id)));
 for(const project of taskState){
  const response=await fetch(new URL("/api/workflow/client-actions/project?"+new URLSearchParams({projectId:project.id,expectedAuthorUserId:admin.id}),app),{headers:{Authorization:"Bearer "+adminLogin.session.access_token}});
  assert.equal(response.status,200);
  const body=await response.json();
  for(const assignment of body.assignments){
   const native=assignment.resourceType==="task"&&(project.data?.executionTimeline??[]).some(item=>item.id===assignment.resourceId);
   countedKeys.add(project.id+":"+(native?assignment.resourceId:"client-assignment:"+assignment.id));
  }
 }
 const expectedTasks=countedKeys.size;
 assert.equal(Number(await strategist.getByRole("button",{name:/^Todas \d+/}).locator("strong").innerText()),expectedTasks);
 await strategist.getByRole("button",{name:"Kanban",exact:true}).click();
 const assignmentCard=strategist.locator(".rv-ui3-kanban-card").filter({has:strategistAssignment});
 assert.equal(await assignmentCard.locator('[aria-label^="Responsável, prazo e prioridade"]').count(),1);
 await strategistAssignment.click();
 const assignmentDetails=strategist.getByRole("dialog",{name:"Detalhes da atribuição",exact:true});
 await assignmentDetails.getByText("Enviar URL sintética da entrega no Google Drive",{exact:true}).waitFor();
 const submittedDelivery=assignmentDetails.locator("[data-ui3-client-review]").getByRole("listitem").filter({hasText:"Observação sintética da entrega."});
 await submittedDelivery.waitFor({timeout:20000});
 assert.equal(await submittedDelivery.getByRole("link",{name:"Abrir material no Google Drive"}).getAttribute("href"),"https://drive.google.com/file/d/synthetic-browser-ui3/view");
 await submittedDelivery.getByRole("button",{name:"Validar entrega"}).click();
 await submittedDelivery.waitFor({state:"hidden",timeout:20000});
 await assignmentDetails.getByText(/Validada/).first().waitFor({timeout:20000});
 await assignmentDetails.getByRole("button",{name:"Fechar",exact:true}).click();
 await strategist.getByRole("button",{name:"Lista",exact:true}).click();
 await strategist.getByRole("button",{name:"Criar tarefa",exact:true}).click();
 const newTaskDialog=strategist.getByRole("dialog",{name:"Nova tarefa"});
 await newTaskDialog.waitFor();
 await newTaskDialog.getByLabel("Nome da tarefa *").fill("Synthetic Other Client Task");
 await newTaskDialog.getByLabel("Prazo de entrega").fill("2020-01-15");
 await newTaskDialog.getByRole("button",{name:"Projeto da tarefa"}).click();
 await newTaskDialog.getByRole("option",{name:/Synthetic Other Client.*Synthetic Other Project/}).click();
 await prepareResponsibility(newTaskDialog);
 await newTaskDialog.getByRole("button",{name:"Criar tarefa",exact:true}).click();
 await newTaskDialog.waitFor({state:"hidden"});
 await strategist.getByRole("button",{name:"Synthetic Other Client Task",exact:true}).waitFor({timeout:15000});
 const otherProject=await must(db.from("planning_projects").select("data").eq("id",secondProjectId).single(),"read synthetic other project");
 assert.equal(otherProject.data.executionTimeline.filter(x=>x.title==="Synthetic Other Client Task").length,1,"second client task persisted exactly once");
 assert.equal(otherProject.data.executionTimeline.find(x=>x.title==="Synthetic Other Client Task")?.preparedClientAction?.clientUserId,secondAccount.id);
 console.log("PASS synthetic cross-client task creation, persisted task visible on first filtered page");
 const focusProjectAttention=()=>strategist.getByRole("region",{name:"Projetos que exigem atenção"}).getByText("Synthetic Other Project",{exact:true});
 const openAdminOverview=async()=>await strategist.getByRole("button",{name:"Visão geral",exact:true}).click();
 const openAdminTasks=async()=>await strategist.getByRole("button",{name:"Tarefas",exact:true}).click();
 await openAdminOverview();
 await focusProjectAttention().waitFor();
 const overdueBeforeTrash=Number(await strategist.getByLabel("Tarefas atrasadas",{exact:true}).innerText());
 assert.ok(overdueBeforeTrash>0);
 await openAdminTasks();
 await strategist.getByRole("button",{name:"Ações da tarefa Synthetic Other Client Task"}).click();
 await strategist.getByRole("menuitem",{name:"Arquivar",exact:true}).click();
 await strategist.getByRole("button",{name:"Arquivo",exact:true}).click();
 await strategist.getByRole("button",{name:"Ações da tarefa Synthetic Other Client Task"}).click();
 await strategist.getByRole("menuitem",{name:"Restaurar do Arquivo"}).click();
 await strategist.getByRole("button",{name:"Ativas",exact:true}).click();
 await strategist.getByRole("button",{name:"Synthetic Other Client Task",exact:true}).waitFor();
 console.log("PASS synthetic archive and restore using real local API");
 await strategist.getByRole("button",{name:"Ações da tarefa Synthetic Other Client Task"}).click();
 strategist.once("dialog",dialog=>void dialog.accept());
 await strategist.getByRole("menuitem",{name:"Excluir (Lixeira)"}).click();
 await strategist.getByRole("button",{name:"Synthetic Other Client Task",exact:true}).waitFor({state:"hidden"});
 await openAdminOverview();
 await focusProjectAttention().waitFor({state:"hidden"});
 assert.equal(Number(await strategist.getByLabel("Tarefas atrasadas",{exact:true}).innerText()),overdueBeforeTrash-1);
 await openAdminTasks();
 await strategist.getByRole("button",{name:"Lixeira",exact:true}).click();
 await strategist.getByRole("button",{name:"Ações da tarefa Synthetic Other Client Task"}).click();
 await strategist.getByRole("menuitem",{name:"Restaurar da Lixeira"}).click();
 await strategist.getByRole("button",{name:"Ativas",exact:true}).click();
 await strategist.getByRole("button",{name:"Synthetic Other Client Task",exact:true}).waitFor();
 await openAdminOverview();
 await focusProjectAttention().waitFor();
 assert.equal(Number(await strategist.getByLabel("Tarefas atrasadas",{exact:true}).innerText()),overdueBeforeTrash);
 console.log("PASS synthetic reversible trash and restore without permanent deletion");
 // Create a YouTube editorial entry for the second synthetic client and verify the dynamic channel tab.
 await strategist.getByRole("button",{name:"Conteúdo",exact:true}).click();
 await verifyCalendarOverflow(strategist,{clientView:false});
 await strategist.getByRole("button",{name:/Novo conteúdo/}).click();
 const newEditorial=strategist.getByRole("dialog",{name:"Editor de conteúdo"});
 await newEditorial.waitFor();
 await newEditorial.locator("select").first().selectOption(projectId);
 await newEditorial.getByRole("button",{name:"Preparar responsabilidade do cliente"}).click();
 await newEditorial.getByLabel("Conta do cliente").selectOption(client.id);
 await newEditorial.locator("select").first().selectOption(secondProjectId);
 assert.equal(await newEditorial.getByLabel("Conta do cliente").count(),0,"changing project resets the open recipient picker");
 await newEditorial.getByLabel("Título *").fill("Synthetic Other YouTube Editorial");
 await newEditorial.locator("select").nth(1).selectOption("YouTube");
 const editorialDate=new Date().toISOString().slice(0,7)+"-15";
 await newEditorial.getByLabel("Data de publicação *").fill(editorialDate);
 await newEditorial.getByLabel("Resumo da ideia *").fill("Canal novo e visualização contextual do calendário.");
 await newEditorial.getByLabel("Objetivo do conteúdo *").fill("Testar a persistência isolada de conteúdo editorial.");
 await newEditorial.getByLabel("Link do roteiro ou briefing",{exact:true}).fill("https://example.com/script");
 await newEditorial.getByLabel("Link do material da publicação",{exact:true}).fill("https://drive.google.com/file/d/synthetic/view");
 await newEditorial.getByLabel("Legenda",{exact:true}).fill("Legenda sintética\n\nSegunda parte.");
 await prepareResponsibility(newEditorial,true);
 await newEditorial.getByRole("checkbox",{name:"Compartilhar conteúdo no Portal do Cliente"}).check();
 await newEditorial.getByRole("button",{name:"Salvar conteúdo"}).click();
 await newEditorial.waitFor({state:"hidden"});
 await strategist.getByRole("button",{name:"YouTube",exact:true}).waitFor({timeout:15000});
 const editorialDay=strategist.locator(".rv-ui3-editorial-day").first();
 await editorialDay.waitFor();
 assert.equal(await editorialDay.evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(21, 21, 21)");
 await strategist.getByRole("button",{name:/^Synthetic Other YouTube Editorial ·/}).click();
 const editorialDetails=strategist.getByRole("dialog",{name:"Detalhes do conteúdo"});
 await editorialDetails.waitFor();
 await editorialDetails.getByRole("heading",{name:"Solicitar ajustes",exact:true}).waitFor();
 const detailBadges=editorialDetails.getByRole("list",{name:"Canal, formato e versão"});
 assert.equal(await detailBadges.getByRole("listitem").count(),3);
 const darkColors=await detailBadges.getByRole("listitem").evaluateAll(items=>items.map(item=>getComputedStyle(item).backgroundColor));
 assert.equal(new Set(darkColors).size,3);
 assert.ok(darkColors.every(color=>color!=="rgba(0, 0, 0, 0)"));
 const detailMaterials=editorialDetails.getByRole("region",{name:"Materiais e referências"});
 assert.deepEqual(await detailMaterials.getByRole("link").evaluateAll(items=>items.map(item=>item.href)),["https://example.com/script","https://drive.google.com/file/d/synthetic/view"]);
 assert.equal(await detailMaterials.getByRole("heading",{name:"Referências criativas"}).count(),0);
 assert.equal(await editorialDetails.getByRole("button",{name:"Solicitar ajuste",exact:true}).count(),0);
 if(process.env.NEXT_PUBLIC_ROTEVO_COLLABORATION_ENABLED==="true"){
  const editorThread=editorialDetails.getByRole("region",{name:"Conversa sobre este item"});
  assert.equal(await editorThread.getByRole("textbox").count(),1);
  await editorThread.getByRole("textbox",{name:"Nova mensagem"}).fill("Mensagem sintética do estrategista");
  await editorThread.getByRole("button",{name:"Enviar mensagem"}).click();
  await editorThread.getByText("Mensagem sintética do estrategista",{exact:true}).waitFor();
 }
 for(const title of ["Resumo da ideia","Direcionamento estratégico","Legenda"]){
  const block=editorialDetails.getByRole("region",{name:title,exact:true});
  await block.getByRole("heading",{name:title,exact:true}).waitFor();
  const style=await block.evaluate(e=>{
   const style=getComputedStyle(e.lastElementChild);
   return {heading:e.firstElementChild.tagName,surface:style.backgroundColor,whiteSpace:style.whiteSpace};
  });
  assert.deepEqual(style,{heading:"H4",surface:"rgb(37, 37, 37)",whiteSpace:"pre-wrap"});
 }
 console.log("PASS strategist detail: uniform dark text boxes, materials and permission-dependent composer");
 const otherEditorial=await must(db.from("planning_projects").select("data").eq("id",secondProjectId).single(),"read synthetic editorial");
 assert.equal(otherEditorial.data.editorialCalendar.filter(x=>x.title==="Synthetic Other YouTube Editorial"&&x.channel==="YouTube").length,1,"YouTube entry persisted for second client only");
 assert.equal(otherEditorial.data.editorialCalendar.find(x=>x.title==="Synthetic Other YouTube Editorial")?.preparedClientAction?.clientUserId,secondAccount.id);
 await editorialDetails.getByRole("button",{name:"Fechar"}).click();
 console.log("PASS synthetic editorial creation, new channel tab, centered detail and cross-client isolation");
 await strategist.getByRole("button",{name:"Campanhas",exact:true}).click();
 await strategist.getByLabel("Filtrar projeto de campanhas").selectOption(secondProjectId);
 await strategist.getByRole("button",{name:"Nova campanha",exact:true}).click();
 const campaign=strategist.getByRole("dialog",{name:"Nova campanha",exact:true});
 await campaign.getByLabel("Campanha *",{exact:true}).fill("Campanha sintética integrada");
 await campaign.getByRole("checkbox",{name:"Synthetic Other YouTube Editorial",exact:true}).check();
 await campaign.getByRole("checkbox",{name:"Synthetic Other Client Task",exact:true}).check();
 assert.equal(await campaign.getByRole("checkbox",{name:"Synthetic Drive Delivery",exact:true}).count(),0,"campaign only lists records within the selected project");
 await campaign.getByRole("button",{name:"Salvar campanha",exact:true}).click();
 await campaign.waitFor({state:"hidden"});
 const campaignRow=strategist.getByRole("row").filter({hasText:"Campanha sintética integrada"});
 await campaignRow.waitFor();
 const campaignData=(await must(db.from("planning_projects").select("data").eq("id",secondProjectId).single(),"read synthetic campaign links")).data;
 assert.deepEqual(campaignData.marketingCampaigns[0].contentIds,[otherEditorial.data.editorialCalendar.find(x=>x.title==="Synthetic Other YouTube Editorial").id]);
 assert.deepEqual(campaignData.marketingCampaigns[0].taskIds,[otherProject.data.executionTimeline.find(x=>x.title==="Synthetic Other Client Task").id]);
 assert.equal(campaignData.editorialCalendar.length,otherEditorial.data.editorialCalendar.length);
 assert.equal(campaignData.executionTimeline.length,otherProject.data.executionTimeline.length);
 await campaignRow.getByRole("button",{name:"Gerenciar",exact:true}).click();
 const campaignEditor=strategist.getByRole("dialog",{name:"Editar campanha",exact:true});
 await campaignEditor.getByRole("group",{name:"Execução",exact:true}).getByRole("button",{name:"Abrir detalhes",exact:true}).click();
 const taskDetails=strategist.getByRole("dialog",{name:"Detalhes da tarefa",exact:true});
 await taskDetails.getByRole("textbox",{name:"Título da tarefa",exact:true}).waitFor();
 assert.equal(await taskDetails.getByRole("textbox",{name:"Título da tarefa",exact:true}).inputValue(),"Synthetic Other Client Task");
 await taskDetails.getByRole("button",{name:"Fechar",exact:true}).click();
 console.log("PASS campaign links reuse scoped tasks and editorial records; native task details open");
 await strategist.getByRole("button",{name:"Reuniões",exact:true}).click();
 await strategist.getByRole("button",{name:"Novo compromisso",exact:true}).click();
 const meetingDialog=strategist.getByRole("dialog",{name:"Novo compromisso",exact:true});
 await meetingDialog.getByLabel("Projeto do novo compromisso").selectOption(secondProjectId);
 await meetingDialog.getByLabel("Título",{exact:true}).fill("Synthetic Meet Meeting");
 await meetingDialog.getByLabel("Data",{exact:true}).fill("2027-01-20");
 await meetingDialog.getByLabel("Horário (opcional)",{exact:true}).fill("14:00");
 const conference=meetingDialog.getByRole("group",{name:"Videoconferência",exact:true});
 await conference.getByRole("checkbox",{name:"Gerar link do Google Meet",exact:true}).check();
 await meetingDialog.getByLabel("Horário de término",{exact:true}).fill("15:00");
 await conference.getByText("Salve o compromisso e use Sincronizar com Google Calendar para solicitar o link.",{exact:true}).waitFor();
 assert.equal(await conference.getByRole("link").count(),0);
 await meetingDialog.getByRole("button",{name:"Salvar compromisso",exact:true}).click();
 await meetingDialog.waitFor({state:"hidden"});
 const meetingProject=await must(db.from("planning_projects").select("data").eq("id",secondProjectId).single(),"read synthetic Meet preference");
 const meeting=meetingProject.data.operationalAgenda.find(item=>item.title==="Synthetic Meet Meeting");
 assert.equal(meeting.googleOptions.meet,true);
 assert.equal(meeting.googleLink,undefined);
 console.log("PASS Meet preference is visible at creation, persists, and displays no unconfirmed link");

 // Exercise the same editor on an existing published plan, a historical draft and a new V5 draft.
 const historicalDraftId=randomUUID();
 const historicalDraftSlug="browser-draft-"+suffix;
 await must(db.from("planning_projects").insert({id:historicalDraftId,client_id:clientId,title:"Synthetic historical draft",slug:historicalDraftSlug,status:"draft",data:{ecosystem2027:planData.ecosystem2027}}),"historical draft");
 const openPlanning=async id=>{
  await strategist.goto(new URL("/admin/planejamentos/browser-"+suffix+"?projectId="+id,app).href);
  const navigation=strategist.getByRole("navigation",{name:"Etapas do planejamento"});
  const diagnose=navigation.getByRole("button",{name:/02.*Diagnosticar/});
  await diagnose.click();
  await navigation.getByRole("button",{name:/02.01.*Análise da Empresa/}).click();
  await strategist.getByLabel("Nome de apresentação",{exact:true}).waitFor();
 };
 await openPlanning(projectId);
 const draftName="Rascunho V5 sintético";
 await strategist.getByLabel("Nome de apresentação",{exact:true}).fill(draftName);
 await strategist.getByRole("button",{name:"Salvar rascunho",exact:true}).first().click();
 await strategist.getByText("Análise da Empresa salva.",{exact:true}).waitFor();
 await openPlanning(projectId);
 assert.equal(await strategist.getByLabel("Nome de apresentação",{exact:true}).inputValue(),draftName);
 await strategist.getByRole("button",{name:"Visualizar",exact:true}).click();
 await strategist.getByText(draftName,{exact:true}).waitFor();
 const retained=await must(db.from("planning_projects").select("data").eq("id",projectId).single(),"read historical plan after V5 draft save");
 assert.deepEqual(retained.data.ecosystem2027,planData.ecosystem2027);
 assert.equal(retained.data.publishedCompanyAnalysis0201.identity.displayName,"Empresa V5 publicada");
 await openPlanning(historicalDraftId);
 assert.equal(await strategist.getByLabel("Nome de apresentação",{exact:true}).inputValue(),"");
 const created=await fetch(new URL("/api/admin/project/create",app),{method:"POST",
  headers:{"Content-Type":"application/json",Authorization:"Bearer "+adminLogin.session.access_token},
  body:JSON.stringify({client_id:clientId,title:"Synthetic new V5",slug:"browser-new-"+suffix,description:null,status:"draft",data:{planningStructureVersion:5}})});
 assert.equal(created.status,201);
 await openPlanning((await created.json()).project.id);
 assert.equal(await strategist.getByLabel("Nome de apresentação",{exact:true}).inputValue(),"");
 console.log("PASS V5 opens legacy published, legacy draft and new draft; 02.01 persists, preview works and history stays intact");
 await strategist.close();
 console.log("PASS synthetic client and strategist portal logins, private projection and all seven widths");
} finally {await browser.close();}
