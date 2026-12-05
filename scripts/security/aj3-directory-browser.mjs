import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {mkdir, writeFile} from "node:fs/promises";
import {join, isAbsolute} from "node:path";

const address = "http://127.0.0.1:3000";
const source = "http://127.0.0.1:54321";
const evidence = process.env.ROTEVO_AJ3_EVIDENCE;
const toolPath = process.env.ROTEVO_BROWSER_TOOLS;
assert.ok(evidence && isAbsolute(evidence) && toolPath && isAbsolute(toolPath));
const {chromium} = createRequire(join(toolPath, "package.json"))("playwright-core");
await mkdir(evidence, {recursive: true});
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--no-sandbox"]});
const observations = [];
const admin = "00000000-0000-4000-8000-000000000001";
const clientId = "00000000-0000-4000-8000-000000000021";
const inactiveId = "00000000-0000-4000-8000-000000000022";
const firstProject = "00000000-0000-4000-8000-000000000031";
const secondProject = "00000000-0000-4000-8000-000000000032";
const createdId = "00000000-0000-4000-8000-000000000033";
const stamp = "2026-12-05T16:15:00Z";
const profile = {id: admin, role: "strategist", full_name: "Mariana Andrade", email: "mariana@synthetic.invalid"};
const user = {id: admin, email: profile.email, app_metadata: {}, user_metadata: {}, aud: "authenticated", role: "authenticated"};
const photo = address + "/fixture-avatar.svg";
let clients = [
  {id:clientId,name:"Aurora Consultoria",slug:"aurora",contact_name:"Lívia Ramos",contact_email:"livia@synthetic.invalid",whatsapp:"(21) 90000-0000",status:"active",cover_image_url:photo,created_at:stamp,updated_at:stamp},
  {id:inactiveId,name:"Horizonte Studio",slug:"horizonte",contact_name:"Rafael Costa",contact_email:"rafael@synthetic.invalid",whatsapp:null,status:"paused",cover_image_url:null,created_at:stamp,updated_at:stamp},
];
const meta = client => ({id: client.id, name: client.name, slug: client.slug, cover_image_url: client.cover_image_url});
let projects = [
  {id:firstProject,title:"Planejamento estratégico Aurora 2027",slug:"aurora-2027",description:"Plano do laboratório",status:"draft",created_at:stamp,updated_at:stamp,data:{planningStructureVersion:5},clients:meta(clients[0])},
  {id:secondProject,title:"Estratégia comercial Horizonte",slug:"horizonte-2027",description:"Plano comercial",status:"published",created_at:stamp,updated_at:"2026-12-05T13:30:00Z",data:{planningStructureVersion:5},clients:meta(clients[1])},
];
const mutations = [];
const created = [];
const workspace = {modules:["planning","execution"],contracts:[],folders:[]};
const sessionToken = "synthetic.playwright.token";
const context = await browser.newContext({viewport:{width:1440,height:1000},locale:"pt-BR",timezoneId:"America/Sao_Paulo",reducedMotion:"reduce"});
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
page.on("dialog", dialog => dialog.accept());
await context.addInitScript(({key, session}) => {
  if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(session));
}, {key:"sb-127-auth-token",session:{user,access_token:sessionToken,refresh_token:"synthetic-only",token_type:"bearer",expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600}});

await context.route("**/*", async route => {
  const req = route.request();
  const url = new URL(req.url());
  const json = (value,status=200) => route.fulfill({json:value,status,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,PATCH,DELETE,OPTIONS"}});
  if(req.method()==="OPTIONS")return json({});
  if(url.origin!==address && url.origin!==source)return route.abort();
  if(url.pathname==="/fixture-avatar.svg"){
    return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#e1eefc"/><path d="M14 59 40 12l26 47H14Z" fill="#0073ea"/><circle cx="40" cy="50" r="10" fill="#e1eefc"/></svg>'});
  }

  if(url.origin===source){
    if(url.pathname==="/auth/v1/user")return json(user);
    if(url.pathname==="/rest/v1/profiles")return json(profile);
    if(url.pathname==="/rest/v1/team_members")return json({role:"admin",active:true,avatar_url:null});
    if(url.pathname==="/rest/v1/planning_projects"){
      const slug=url.searchParams.get("clients.slug")?.slice(3);
      const id=url.searchParams.get("id")?.slice(3);
      return json(projects.filter(project=>!project.trashed_at&&(!id||project.id===id)&&(!slug||project.clients.slug===slug)));
    }
    if(url.pathname.startsWith("/storage/v1/object/"))return json({Key:"planning-covers/aurora/capa.png",Id:"synthetic-file"});
    return json([]);
  }
  if(!url.pathname.startsWith("/api/"))return route.continue();
  const body = req.postDataJSON();
  switch(url.pathname){
    case "/api/admin/projects":return json({projects:projects.filter(project=>!project.trashed_at)});
    case "/api/admin/clients":return json({clients:clients.filter(client=>!client.trashed_at)});
    case "/api/admin/client-workspace":return json({data:workspace,updatedAt:stamp});
    case "/api/admin/client-users":return json({users:[]});
    case "/api/admin/project":return json({project:projects.find(project=>project.id===url.searchParams.get("id"))});
    case "/api/admin/project/update": {
      const project=projects.find(item=>item.id===body.projectId);
      assert.ok(project);
      assert.equal(body.expectedUpdatedAt,project.updated_at);
      project.data=body.data;
      project.updated_at=new Date().toISOString();
      mutations.push({kind:"save",id:project.id});
      return json({project});
    }
    case "/api/admin/project/create": {
      assert.equal(body.status,"draft");
      assert.equal(body.data.planningStructureVersion,5);
      assert.ok(!("selectedModules" in body.data));
      created.push(body);
      const company=clients.find(item=>item.id===body.client_id);
      assert.ok(company);
      projects=[...projects,{...body,id:createdId,clients:meta(company),created_at:stamp,updated_at:stamp}];
      return json({project:{id:createdId,clientSlug:company.slug}},201);
    }
    case "/api/admin/lifecycle": {
      if(req.method()==="GET"){
        const trash=url.searchParams.get("view")==="trash";
        const match=item=>item.status==="archived"&&!!item.trashed_at===trash;
        return json({clients:clients.filter(match),projects:projects.filter(match).map(item=>({...item,name:item.title}))});
      }
      const item=(body.kind==="client"?clients:projects).find(entry=>entry.id===body.id);
      assert.ok(item);
      assert.equal(body.expectedUpdatedAt,item.updated_at);
      mutations.push(body);
      if(body.action==="pause")item.status="paused";
      if(body.action==="activate")item.status="active";
      if(body.action==="archive"){item.prior=item.status;item.status="archived";}
      if(body.action==="trash"){item.prior=item.status;item.status="archived";item.trashed_at=new Date().toISOString();}
      if(body.action==="restore"){item.status=item.prior;item.trashed_at=null;}
      item.updated_at=new Date().toISOString();
      return json({record:item});
    }
    case "/api/admin/project/status":throw new Error("Apresentação não pode publicar.");
    case "/api/profile":return json({profile:{displayName:profile.full_name,email:profile.email}});
    default:return json({notifications:[],unread:0,enabled:false,items:[]});
  }
});

const button = (name, root=page) => root.getByRole("button",{name,exact:true});
const link = (name, root=page) => root.getByRole("link",{name,exact:true});
async function visible(locator) {await locator.waitFor({state:"visible",timeout:12000});}
async function shot(name) {
  await page.screenshot({path:join(evidence,name+".png"),animations:"disabled"});
  observations.push(name);
}
async function layout(width) {
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),true,"Sem rolagem horizontal da página a "+width+"px");
}
async function clientsPage() {
  await page.goto(address+"/admin?section=clients");
  await visible(page.getByRole("table"));
  await visible(button("Aurora Consultoria"));
}

try {
  await clientsPage();
  for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:width===390?844:1000});
    await layout(width);
    await shot("01-clientes-"+width);
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole("searchbox",{name:"Buscar cliente"}).fill("Horizonte");
  assert.equal(await button("Aurora Consultoria").count(),0);
  await page.getByRole("searchbox",{name:"Buscar cliente"}).clear();
  await page.getByLabel("Ordenar clientes").selectOption("reverse");
  assert.match(await page.getByRole("row").nth(1).innerText(),/Horizonte Studio/);
  await button("1 projetos de Aurora Consultoria").click();
  const details=page.getByRole("dialog",{name:"Aurora Consultoria"});
  await visible(button("Contratos",details));
  await button("Contratos",details).click();
  await visible(button("Novo contrato",details));
  await button("Drive",details).click();
  await visible(details.getByText("Visível para o cliente").first());
  await button("Acesso",details).click();
  await visible(details.getByText("Usuários vinculados ao cliente"));
  await button("Serviços",details).click();
  await shot("02-ficha-do-cliente");
  await page.keyboard.press("Escape");

  await button("Mais ações para Aurora Consultoria").click();
  await shot("03-acoes-do-cliente");
  await button("Pausar cliente").click();
  await visible(page.getByText("Situação do cliente atualizada."));
  assert.match(await page.getByRole("row").filter({hasText:"Aurora Consultoria"}).innerText(),/Pausado/);
  await button("Mais ações para Aurora Consultoria").click();
  await button("Reativar cliente").click();
  await visible(page.getByText("Situação do cliente atualizada."));
  assert.match(await page.getByRole("row").filter({hasText:"Aurora Consultoria"}).innerText(),/Ativo/);

  await page.goto(address+"/admin?section=projects");
  await visible(link(projects[0].title));
  assert.match(await page.getByRole("row").filter({hasText:projects[0].title}).innerText(),/05\/12\/2026.*13:15/s);
  for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:width===390?844:1000});
    await layout(width);
    await shot("04-projetos-"+width);
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole("button",{name:/Publicados/}).click();
  assert.equal(await link(projects[0].title).count(),0);
  await page.getByLabel("Filtrar planejamentos").selectOption("all");
  await button("Mais ações para "+projects[1].title).click();
  await button("Arquivar planejamento").click();
  await visible(page.getByText("Planejamento arquivado."));
  await page.getByRole("button",{name:/Abrir menu da conta/}).click();
  await button("Arquivados").click();
  await visible(page.getByText(projects[1].title,{exact:true}));
  await shot("05-arquivados");
  await button("Mais ações para "+projects[1].title).click();
  await button("Mover para a lixeira").click();
  await visible(page.getByText("Registro atualizado."));
  await page.getByRole("button",{name:/Abrir menu da conta/}).click();
  await button("Lixeira").click();
  await visible(page.getByText(projects[1].title,{exact:true}));
  await shot("06-lixeira");
  await button("Mais ações para "+projects[1].title).click();
  await button("Recuperar").click();
  await visible(page.getByText("Registro atualizado."));

  await page.goto(address+"/admin?section=projects");
  await visible(link(projects[0].title));
  await button("Novo planejamento").click();
  const form=page.getByRole("dialog",{name:"Novo planejamento"});
  await form.getByLabel("Cliente cadastrado").selectOption(clientId);
  await form.locator("#planning-project-title").fill("Planejamento piloto");
  await form.locator("textarea").fill("Descrição do laboratório.");
  await form.locator('input[type="file"]').setInputFiles({name:"capa.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aEt8AAAAASUVORK5CYII=","base64")});
  await visible(form.getByText("Imagem enviada com sucesso"));
  await shot("07-criacao-v5");
  await button("Criar planejamento",form).click();
  await page.waitForURL(new RegExp(createdId));
  assert.equal(created.length,1);
  assert.equal(created[0].description,"Descrição do laboratório.");
  assert.match(created[0].data.coverImageUrl,/\/storage\/v1\/object\/public\/planning-covers\//);

  await page.goto(address+"/admin/planejamentos/aurora?projectId="+firstProject);
  await visible(button("Apresentar"));
  await visible(button("Documentos"));
  await button("Documentos").click();
  assert.equal(await button("Documentos").getAttribute("aria-expanded"),"false");
  await button("Documentos").click();
  const selected=page.getByRole("button",{name:"Análise da Empresa",exact:true});
  await visible(selected);
  assert.equal(await selected.evaluate(node=>getComputedStyle(node).backgroundColor),"rgb(232, 242, 255)");
  assert.equal(await selected.evaluate(node=>getComputedStyle(node,"::before").backgroundColor),"rgb(0, 115, 234)");
  const section=page.getByRole("region",{name:"Sobre a empresa"});
  const editor=section.locator(".tiptap");
  await editor.fill("Texto sintético preservado ao apresentar.");
  await section.getByRole("button",{name:"Negrito",exact:true}).focus();
  await shot("08-editor");
  const before=mutations.length;
  await button("Apresentar").click();
  let presentation=page.getByRole("dialog",{name:"Apresentação do planejamento"});
  await visible(presentation);
  assert.equal(await button("Documentos",presentation).getAttribute("aria-expanded"),"false");
  await visible(presentation.getByText("Texto sintético preservado ao apresentar.",{exact:true}));
  assert.equal(await button("Publicar",presentation).count(),0);
  await shot("09-apresentacao-1440");
  await page.setViewportSize({width:390,height:844});
  await layout(390);
  await shot("09-apresentacao-390");
  await page.keyboard.press("Escape");
  await visible(editor);
  assert.match(await editor.innerText(),/Texto sintético preservado/);
  assert.equal(mutations.length,before);
  await page.setViewportSize({width:1440,height:1000});
  await button("Salvar rascunho").click();
  await visible(page.getByText("Rascunho salvo.",{exact:true}));
  await page.reload();
  await visible(editor);
  assert.match(await editor.innerText(),/Texto sintético preservado/);
  assert.equal(mutations.filter(item=>item.kind==="save"&&item.id===firstProject).length,1);

  await page.goto(address+"/admin?section=projects");
  await visible(link(projects[0].title));
  await button("Mais ações para "+projects[0].title).click();
  await link("Configurar acesso").click();
  const access=page.getByRole("dialog",{name:"Configurar acesso do cliente"});
  await visible(access);
  await visible(access.getByLabel("E-mail do cliente"));
  await visible(access.getByText("Mensagem para o cliente",{exact:true}));
  const message=access.locator("pre").first();
  assert.equal(await message.evaluate(node=>getComputedStyle(node.parentElement).backgroundColor),"rgb(244, 248, 254)");
  await shot("10-configuracao-de-acesso");
  await access.getByRole("button",{name:/Configuração manual|Configurar manualmente|Supabase/}).last().click();
  await visible(access.getByText("SQL Editor",{exact:true}));
  await shot("11-procedimento-manual");
  assert.deepEqual(errors,[]);
  console.log("PASS: Clientes, Projetos, cadastro V5, navegação do editor, apresentação e acesso em Chromium. Backend simulado.");
} finally {
  await writeFile(join(evidence,"navegador.json"),JSON.stringify({captures:observations,mutations,creates:created.length,errors},null,2));
  await browser.close();
}
