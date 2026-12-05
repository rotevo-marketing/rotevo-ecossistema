import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {createRequire} from "node:module";
import {join} from "node:path";
import {createClient} from "@supabase/supabase-js";
const api="http://127.0.0.1:54321", app="http://127.0.0.1:3000";
assert.equal(process.env.ROTEVO_AJ3_LAB,"YES_LOCAL_ONLY");
assert.equal(process.env.API_URL,api);
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,api);
const evidence=process.env.ROTEVO_AJ3_EVIDENCE;
await mkdir(evidence,{recursive:true});
const report={checks:[],captures:[]};
const auth={persistSession:false,autoRefreshToken:false};
const db=createClient(api,process.env.SERVICE_ROLE_KEY,{auth});
const {chromium}=createRequire(join(process.env.ROTEVO_BROWSER_TOOLS,"package.json"))("playwright");
const suffix=randomUUID().slice(0,8);
const must=async(p,label)=>{const {data,error}=await p;assert.equal(error,null,label+": "+(error?.message??""));return data;};
const note=label=>{report.checks.push(label);console.log("PASS "+label);};
async function account(label){
 const email=label+"-"+suffix+"@synthetic.invalid",password="Laboratorio-Rotevo-"+suffix+"!";
 const {user}=await must(db.auth.admin.createUser({email,password,email_confirm:true}),"Auth create");
 const caller=createClient(api,process.env.ANON_KEY,{auth});
 const {session}=await must(caller.auth.signInWithPassword({email,password}),"Auth sign in");
 return {id:user.id,email,session,caller};
}
async function request(actor,path,{method="GET",body,status=200}={}){
 const result=await fetch(app+path,{method,headers:{Authorization:"Bearer "+actor.session.access_token,
  ...(body instanceof FormData?{}:{"Content-Type":"application/json"})},
  body:body instanceof FormData?body:body===undefined?undefined:JSON.stringify(body)});
 const data=await result.json();
 assert.equal(result.status,status,method+" "+path.split("?")[0]+" "+(data?.error??""));
 return data;
}
const admin=await account("estrategista"),client=await account("cliente"),other=await account("outro");
await must(db.from("profiles").insert({id:admin.id,email:admin.email,full_name:"Estrategista sintético",role:"strategist"}),"admin profile");
await must(db.from("team_members").insert({user_id:admin.id,display_name:"Estrategista sintético",role:"admin",active:true}),"admin member");
const id=randomUUID(), second=randomUUID(), project=randomUUID(), empty=randomUUID(), expired=randomUUID();
const slug="aurora-"+suffix, title="Plano Aurora";
await must(db.from("clients").insert([{id,name:"Aurora Consultoria",slug,contact_email:client.email},{id:second,name:"Horizonte Estúdio",slug:"horizonte-"+suffix}]),"client fixtures");
for(const [actor,company] of [[client,id],[other,second]]){
 await must(db.rpc("rotevo_provision_client_profile",{p_user_id:actor.id,p_client_id:company,p_full_name:"Cliente sintético",p_email:actor.email,p_enroll_notifications:true}),"client profile");
 await must(db.from("client_workspaces").insert({client_id:company,data:{modules:["planning","execution","content","contract"],contracts:[],folders:[]}}),"workspace");
}
await must(db.from("planning_projects").insert([
 {id:project,client_id:id,title,slug:slug+"-plano",status:"published",data:{planningStructureVersion:5,executionTimeline:[{id:"tarefa",title:"Tarefa sintética",kind:"task",status:"planned",visibleToClient:true}]}},
 ...[[empty,"Rascunho antecipado"],[expired,"Rascunho vencido"]].map(([record,name])=>({id:record,client_id:second,title:name,slug:record,status:"draft",data:{planningStructureVersion:5}})),
]),"project fixtures");
const logo=new FormData();
logo.set("purpose","avatar");logo.set("clientId",id);
logo.set("file",new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aEt8AAAAASUVORK5CYII=","base64")],"marca.png",{type:"image/png"}));
const avatar=await request(admin,"/api/assets",{method:"POST",body:logo,status:201});
await must(db.from("clients").update({cover_image_url:"asset://"+avatar.id}).eq("id",id),"avatar reference");
const signed=await request(client,"/api/assets/resolve",{method:"POST",body:{ids:[avatar.id]}});
assert.equal((await fetch(signed.links[avatar.id])).status,200);
await request(other,"/api/assets/resolve",{method:"POST",body:{ids:[avatar.id]},status:403});
note("Auth real, tenants e Storage privado");
async function transition(kind,record,action,{confirmation,status=200}={}){
 const row=await must(db.from(kind==="client"?"clients":"planning_projects").select("updated_at").eq("id",record).single(),"version");
 return request(admin,"/api/admin/lifecycle",{method:"PATCH",body:{kind,id:record,action,expectedUpdatedAt:row.updated_at,confirmation},status});
}
const list=(actor,status)=>request(actor,"/api/client/projects",{status});
const listed=async expected=>assert.equal((await list(client)).projects.some(row=>row.id===project),expected);
await listed(true);
assert.equal((await list(other)).projects.some(row=>row.id===project),false);
const browser=await chromium.launch();
async function browserFor(actor){
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},locale:"pt-BR",timezoneId:"America/Sao_Paulo",permissions:["clipboard-read","clipboard-write"]});
 await ctx.route("**/*",route=>new URL(route.request().url()).hostname==="127.0.0.1"?route.continue():route.abort());
 await ctx.addInitScript(session=>localStorage.setItem("sb-127-auth-token",JSON.stringify(session)),actor.session);
 const page=await ctx.newPage();
 page.setDefaultTimeout(18000);
 return page;
}
const a=await browserFor(admin), c=await browserFor(client);
const shot=async(page,name)=>{await page.screenshot({path:join(evidence,name+".png"),animations:"disabled"});report.captures.push(name);};
const button=(root,name)=>root.getByRole("button",{name,exact:true});
const goto=(page,path)=>page.goto(app+path);
async function portal(name,expected="visible"){
 const pending=c.waitForResponse(value=>value.url().endsWith("/api/client/projects"));
 await goto(c,"/cliente");
 const response=await pending;
 assert.equal(response.status(),expected==="blocked"?403:200);
 if(expected==="blocked"){
  await c.getByRole("alert").filter({hasText:"O acesso ao portal está indisponível para esta conta."}).waitFor();
  assert.equal(await button(c,"Planejamento").count(),0);
  assert.equal(await c.getByText("Aurora Consultoria",{exact:true}).count(),0);
 }else{
  const view=button(c,"Planejamento");
  await view.click();
  if(expected==="empty"){
   await c.getByText("Nenhum planejamento está vinculado à sua conta.",{exact:true}).waitFor();
  }else{
   await c.getByText("Análise da Empresa",{exact:true}).first().waitFor();
  }
 }
 await shot(c,name);
}
try{
 await portal("01-portal-ativo");
 for(const [section,name] of [["clients","Tabela de clientes"],["projects","Tabela de projetos"]]){
  await goto(a,"/admin?section="+section);
  const region=a.getByRole("region",{name});
  await region.waitFor();
  await shot(a,"02-"+section);
  await a.setViewportSize({width:390,height:844});
  assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await region.evaluate(node=>node.scrollWidth>node.clientWidth),true);
  await region.focus();
  await a.keyboard.press("ArrowRight");
  await a.waitForFunction(label=>document.querySelector('[aria-label="'+label+'"]').scrollLeft>0,name);
  await shot(a,"03-"+section+"-mobile");
  await a.setViewportSize({width:1440,height:1000});
 }
 await button(a,"Mais ações para "+title).click();await shot(a,"04-menu-projeto");await a.keyboard.press("Escape");
 await goto(a,"/admin?section=clients");
 await button(a,"Novo cliente").click();await a.getByRole("dialog",{name:"Novo cliente"}).waitFor();
 await shot(a,"05-novo-cliente");await a.keyboard.press("Escape");
 await button(a,"Mais ações para Aurora Consultoria").click();await shot(a,"06-menu-cliente");await button(a,"Ver detalhes").click();
 for(const label of ["Serviços","Contratos","Drive","Acesso"]){
  await button(a,label).click();await shot(a,"07-aba-"+label.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase());
 }
 await a.keyboard.press("Escape");await button(a,"Novo planejamento").click();
 const form=a.getByRole("dialog",{name:"Novo planejamento"});
 await form.getByLabel("Cliente cadastrado").selectOption(second);
 await form.locator("#planning-project-title").fill("Criação direta sintética");
 await shot(a,"08-criacao-direta");await button(form,"Criar planejamento").click();
 await a.waitForURL(/\/admin\/planejamentos\//);
 await goto(a,"/admin/planejamentos/"+slug+"?projectId="+project);
 await button(a,"Apresentar").waitFor();await shot(a,"09-editor");
 await button(a,"Visualizar").click();await shot(a,"10-visualizar");
 await button(a,"Apresentar").click();
 await a.getByRole("dialog",{name:"Apresentação do planejamento"}).waitFor();await shot(a,"11-apresentar");
 await a.keyboard.press("Escape");
 await goto(a,"/admin?section=projects");await button(a,"Mais ações para "+title).click();
 await a.getByRole("link",{name:"Configurar acesso",exact:true}).click();
 await a.getByRole("dialog",{name:"Configurar acesso do cliente"}).waitFor();
 await button(a,"Copiar id do cliente (client_id)").click();await button(a,"Copiado!").waitFor();await shot(a,"12-acesso");
 await a.getByRole("button",{name:/Criar manualmente pelo Supabase/}).click();
 await a.getByText("SQL Editor",{exact:true}).scrollIntoViewIfNeeded();await shot(a,"13-procedimento-manual");
 note("browser real, navegação horizontal, quatro abas, criação V5, editor e acesso");
 await transition("client",id,"pause");await listed(true);await portal("14-portal-pausado");await transition("client",id,"activate");
 await transition("project",project,"archive");await listed(false);await portal("15-portal-projeto-arquivado","empty");
 await request(admin,"/api/admin/project?id="+project,{status:404});
 assert.deepEqual(await must(client.caller.from("planning_projects").select("id").eq("id",project),"RLS"),[]);
 await goto(a,"/admin?section=archived");await a.getByText(title,{exact:true}).waitFor();await shot(a,"16-arquivados");
 await button(a,"Mais ações para "+title).click();await button(a,"Recuperar").click();
 await a.getByText("Registro atualizado.").waitFor();await listed(true);await shot(a,"17-restauracao");
 await transition("client",id,"archive");await list(client,403);await request(client,"/api/client/workspace",{status:403});
 await request(client,"/api/assets/resolve",{method:"POST",body:{ids:[avatar.id]},status:403});
 assert.deepEqual(await must(client.caller.from("clients").select("id").eq("id",id),"archived client RLS"),[]);
 await portal("18-portal-cliente-arquivado","blocked");
 await request(admin,"/api/admin/project?id="+project);
 await transition("client",id,"trash");await list(client,403);await portal("19-portal-cliente-na-lixeira","blocked");
 await transition("client",id,"purge",{confirmation:"EXCLUIR",status:409});
 await transition("client",id,"restore");await list(client,403);await transition("client",id,"restore");await listed(true);
 note("transições, independência e bloqueio da origem");
 await transition("project",empty,"trash");await transition("project",expired,"trash");
 await must(db.from("planning_projects").update({trashed_at:new Date(Date.now()-31*86400000).toISOString()}).eq("id",expired),"age synthetic");
 await transition("project",expired,"restore",{status:409});await transition("project",empty,"purge",{status:400});
 await goto(a,"/admin?section=trash");await a.getByText("Rascunho antecipado",{exact:true}).waitFor();await shot(a,"20-lixeira");
 await button(a,"Mais ações para Rascunho antecipado").click();await button(a,"Excluir definitivamente").click();
 const dialog=a.getByRole("dialog",{name:"Excluir definitivamente"});await dialog.getByRole("textbox").fill("EXCLUIR");
 await shot(a,"21-confirmacao");
 await button(dialog,"Confirmar exclusão").click();await a.getByText("Registro atualizado.").waitFor();
 await transition("project",expired,"purge",{confirmation:"EXCLUIR"});
 assert.deepEqual(await must(db.from("planning_projects").select("id").in("id",[empty,expired]),"purged"),[]);
 note("purga antecipada, expiração e proteção");
 const hold=createServer((_req,res)=>res.writeHead(503,{"Cache-Control":"no-store"}).end("Manutenção"));
 await new Promise(resolve=>hold.listen(0,"127.0.0.1",resolve));
 try{
  for(const path of ["/cliente","/admin","/api/client/projects","/api/admin/projects","/api/assets/resolve"]){
   const response=await fetch("http://127.0.0.1:"+hold.address().port+path);
   assert.equal(response.status,503);assert.equal(response.headers.get("cache-control"),"no-store");
  }
 }finally{await new Promise(resolve=>hold.close(resolve));}
 note("contingência fechada, sem encaminhar ao build anterior");
}finally{
 await writeFile(join(evidence,"resultado.json"),JSON.stringify(report,null,2));
 await browser.close();
}
