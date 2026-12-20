const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const {JSDOM}=require("jsdom"),dom=new JSDOM("<!doctype html><html><body><div id='app'></div></body></html>",{url:"http://127.0.0.1:3000"});
dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute("open","")};dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute("open")};
for(const k of ["window","document","HTMLElement","Element","HTMLInputElement","HTMLTextAreaElement","HTMLSelectElement","Event","MouseEvent","MutationObserver"])globalThis[k]=dom.window[k];
globalThis.self=dom.window;
Object.defineProperty(globalThis,"navigator",{value:dom.window.navigator,configurable:true});
Object.defineProperty(document,"visibilityState",{value:"visible",configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=require("react"),{act}=React,{createRoot}=require("react-dom/client"),root=path.resolve(__dirname,"../..");
let assignmentsMock=[],actor="00000000-0000-4000-8000-000000000021",notifications=[],messages=[],requests=[],failStatus=0,authListeners=[];
class RequestError extends Error{constructor(message,status){super(message);this.status=status;}}
const api={RequestError,async request(url,method="GET",body){requests.push({url,method,body});if(failStatus)throw new RequestError("Synthetic failure",failStatus);
 if(url.includes("/notifications")){if(method==="PATCH"){notifications=notifications.map(n=>n.notification_id===body.notificationId?{...n,read_at:"2026-11-18T12:01:00Z"}:n);return {read:true};}return {notifications,unreadCount:notifications.filter(n=>!n.read_at).length};}
 if(url.includes("/client-actions"))return {assignments:assignmentsMock};
 if(url.includes("/messages")){if(method==="POST"){messages.push({id:"message-1",author_role:"client",author_name:"Cliente sintético",author_avatar_url:null,body:body.body,created_at:"2026-11-18T12:00:00Z",content_version:"01"});return {message:messages.at(-1)};}return {messages:structuredClone(messages),nextCursor:null};}
 throw Error("Unexpected request "+url);
}};
const mocks={"@/lib/operations/api":api,"@/lib/supabase":{supabase:{auth:{getUser:async()=>({data:{user:{id:actor}},error:null}),onAuthStateChange:fn=>{authListeners.push(fn);return {data:{subscription:{unsubscribe(){authListeners=authListeners.filter(x=>x!==fn);}}}};}}}},
 "@/Components/RotevoTablerIcon":{RotevoTablerIcon:()=>null},"@/Components/admin/TaskGridCells":{TaskAvatar:({name})=>React.createElement("span",{},name),TaskOwnerAvatar:({name})=>React.createElement("span",{},name),ProjectClientAvatar:({name})=>React.createElement("span",{},name),TaskDropdown:()=>null,TaskDueDateCell:()=>null},"@/Components/ui/DialogFocus":{default:()=>null}};
const cache=new Map();
function load(file){const full=path.resolve(root,file);if(cache.has(full))return cache.get(full).exports;const m={exports:{}};cache.set(full,m);const code=ts.transpileModule(fs.readFileSync(full,"utf8"),{fileName:full,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 const req=name=>{if(mocks[name])return {__esModule:true,...mocks[name]};if(name.endsWith(".css"))return new Proxy({},{get:(_,k)=>k});let rel;if(name.startsWith("@/"))rel="src/"+name.slice(2);else if(name.startsWith("."))rel=path.relative(root,path.resolve(path.dirname(full),name));else return require(name);if(!fs.existsSync(path.join(root,rel)))rel+=fs.existsSync(path.join(root,rel+".tsx"))?".tsx":".ts";return load(rel);};new Function("require","module","exports",code)(req,m,m.exports);return m.exports;}

mocks['@/lib/supabase'].supabase.from=()=>({select(){return this},in:async()=>({data:[],error:null})});
const Timeline=load('src/Components/cliente/ProjectTimeline.tsx').default,Overview=load('src/Components/cliente/ClientOverview.tsx').default,Sharing=load('src/Components/admin/TaskClientSharingFields.tsx').default,{projectForClient}=load('src/lib/security/projectForClient.ts'),{usePortalRefresh}=load('src/hooks/usePortalRefresh.ts');
const container=document.getElementById("app");let mounted;
const tick=()=>new Promise(r=>setTimeout(r,15));
async function mount(Component,props){await act(async()=>{mounted=createRoot(container);mounted.render(React.createElement(Component,props));await tick();});await act(async()=>{await tick();});}
async function unmount(){if(mounted){await act(async()=>mounted.unmount());mounted=null;}assignmentsMock=[];requests=[];failStatus=0;notifications=[];}
async function click(button){assert.ok(button);await act(async()=>{button.click();await tick();});}
const button=label=>[...container.querySelectorAll("button")].find(b=>b.textContent.trim()===label);
const rawTask=()=>({id:'task-safe',title:'Roteiro compartilhado',kind:'task',status:'in_progress',clientVisibility:'project',visibleToClient:true,clientProjectionVersion:1,clientSummary:'Resumo aprovado',checklist:[{id:'a',text:'Briefing recebido',done:true,visibleToClient:true},{id:'b',text:'PRIVATE_STEP',done:true},{id:'c',text:'Validar roteiro',done:false,visibleToClient:true}]});
const row=t=>({id:'project-safe',client_id:'client-safe',title:'Projeto sintético',slug:'synthetic',description:null,status:'draft',updated_at:'2026-11-19T12:00:00Z',data:{portalModules:['execution','content'],executionTimeline:[t],editorialCalendar:[]}});
test('open read-only task updates checklist and progress on focus and on confirmed strategist changes, without closing the dialog',async()=>{
 let source=row(rawTask());
 function Panel(){const [project,setProject]=React.useState(()=>projectForClient(source));usePortalRefresh(()=>setProject(projectForClient(source)));return React.createElement(Timeline,{projects:[project],assignmentUserId:actor});}
 try{await mount(Panel,{});await click(button('Roteiro compartilhado'));let dialog=container.querySelector('[role="dialog"]');assert.ok(dialog);assert.match(dialog.textContent,/Briefing recebido|Validar roteiro/);assert.doesNotMatch(dialog.textContent,/PRIVATE_STEP/);assert.equal(dialog.querySelectorAll('input[type="checkbox"]').length,0);assert.equal(dialog.querySelector('progress').value,1);assert.equal(dialog.querySelector('progress').max,2); // progresso conta apenas etapas compartilhadas (a privada nao entra)
 source.data.executionTimeline[0].checklist[2].done=true;source.data.executionTimeline[0].clientSummary='Resumo atualizado';await act(async()=>{window.dispatchEvent(new Event('focus'));await tick();});dialog=container.querySelector('[role="dialog"]');assert.match(dialog.textContent,/Resumo atualizado/);assert.equal(dialog.querySelector('progress').value,2);assert.equal(dialog.querySelectorAll('[data-checklist-done="true"]').length,2);
 source.data.executionTimeline[0].checklist[0].done=false;await act(async()=>{window.dispatchEvent(new Event('rotevo:operational-change'));await tick();});assert.equal(dialog.querySelector('progress').value,1);assert.equal(requests.filter(r=>r.url.includes('/admin/project/update')).length,0);
 await unmount();await mount(Panel,{});await click(button('Roteiro compartilhado'));assert.equal(container.querySelector('progress').value,1);
 }finally{await unmount();}
});
test('strategist opts into description and individual steps; old flags remain private until selected',async()=>{
 let result;
 function Editor(){const [value,setValue]=React.useState({clientSummary:'Resumo',checklist:rawTask().checklist});result=value;return React.createElement(Sharing,{value,onChange:patch=>setValue(v=>({...v,...patch}))});}
 try{await mount(Editor,{});const toggle=[...container.querySelectorAll('input')].find(i=>i.getAttribute('aria-label')==='Compartilhar etapa: PRIVATE_STEP');assert.equal(toggle.checked,false);await click(toggle);assert.equal(result.checklist[1].visibleToClient,true);const description=container.querySelector('input');await click(description);assert.equal(result.clientDescriptionApproved,true);assert.equal(container.querySelector('textarea').disabled,true);await click(toggle);assert.equal(result.checklist[1].visibleToClient,false);
 }finally{await unmount();}
});
test('timeline keeps an already shared legacy description separate when sharing a checklist step',async()=>{
 const supabase=mocks['@/lib/supabase'].supabase;
 const previousFrom=supabase.from;
 supabase.from=()=>({select(){return this;},eq(){return this;},order:async()=>({data:[],error:null})});
 const Editor=load('src/Components/admin/ExecutionTimelineEditor.tsx').default;
 const shared={...rawTask(),clientProjectionVersion:undefined,clientSummary:undefined,visibleToClient:true,description:'Descrição antes compartilhada'};
 try{
  await mount(Editor,{projectId:'project-safe',projectData:{executionTimeline:[shared]},updatedAt:'2026-11-19T12:00:00Z',onSaved(){}});
  await click(button('Editar'));
  const sharing=container.querySelector('.rv-ui3-task-sharing');
  await click(sharing.querySelector('[aria-label="Compartilhar etapa: PRIVATE_STEP"]'));
  assert.equal(sharing.querySelector('textarea').value,shared.description);
  assert.equal(sharing.querySelector('input').checked,false);
  assert.equal(shared.checklist[1].visibleToClient,undefined);
 }finally{await unmount();supabase.from=previousFrom;}
});
test('both strategist modals save explicit sharing on an existing task with nine private steps',async()=>{
 const supabase=mocks['@/lib/supabase'].supabase;
 const originalFetch=globalThis.fetch, originalFrom=supabase.from, originalSession=supabase.auth.getSession;
 supabase.from=()=>({select(){return this;},eq(){return this;},order:async()=>({data:[],error:null})});
 supabase.auth.getSession=async()=>({data:{session:{access_token:'synthetic-test'}},error:null});
 const {recordTaskPrivacy}=load('src/lib/security/clientTaskPolicy.ts');
 const variants=[
  {Component:load('src/Components/admin/CentralTarefas.tsx').default,open:'Tarefa preexistente',save:'Salvar alterações',props:project=>({projects:[project],onChanged(){}})},
  {Component:load('src/Components/admin/ExecutionTimelineEditor.tsx').default,open:'Editar',save:'Salvar entrega',props:project=>({projectId:project.id,projectData:project.data,updatedAt:project.updated_at,onSaved(){}})},
 ];
 let refreshEvents=0;
 const onRefresh=()=>refreshEvents++;
 window.addEventListener('rotevo:operational-change',onRefresh);
 try{
  for(const {Component,open,save,props} of variants){
   const source=row({id:'task-existing',title:'Tarefa preexistente',kind:'task',status:'planned',visibleToClient:false,description:'Descrição interna sintética',checklist:Array.from({length:9},(_,i)=>({id:'step-'+i,text:i===0?'Etapa autorizada':'Etapa privada '+i,done:i<3}))});
   let saved;
   globalThis.fetch=async(url,options)=>{
    assert.equal(url,'/api/admin/project/update');
    assert.equal(options.method,'PATCH');
    const {projectId,expectedUpdatedAt,data}=JSON.parse(options.body);
    assert.equal(projectId,source.id);
    assert.equal(expectedUpdatedAt,saved?.updated_at??source.updated_at);
    assert.equal(recordTaskPrivacy(saved?.data??source.data,data,actor),true);
    saved={...source,data,updated_at:'2026-11-19T12:01:00Z'};
    return {ok:true,json:async()=>({project:saved})};
   };
   await mount(Component,props(source));
   await click(button(open));
   const region=container.querySelector('[role="dialog"] [aria-label="Acompanhamento do cliente"]');
   assert.ok(region);
   const [description,...steps]=region.querySelectorAll('.rv-ui3-task-sharing input[type="checkbox"]');
   assert.equal(description.checked,false);
   assert.equal(steps.length,9);
   assert.ok(steps.every(step=>!step.checked));
   await click(description);
   await click(steps[0]);
   // Tarefa legada privada so passa a ser compartilhada por decisao explicita: marcar descricao/etapas sozinho nao a expoe.
   if(!container.querySelector('[role="dialog"] select[aria-label*="isibilidade"]')){const conf=[...container.querySelectorAll('[role="dialog"] label')].find(l=>/Manter tarefa confidencial/.test(l.textContent))?.querySelector('input');if(conf){await click(conf);await click(conf);}}
   const priorRefreshEvents=refreshEvents;
   await click(button(save));
   assert.equal(refreshEvents,priorRefreshEvents+1);
   assert.ok(saved);
   const [task]=saved.data.executionTimeline;
   assert.equal(task.id,'task-existing');
   assert.equal(task.checklist.length,9);
   assert.equal(task.clientDescriptionApproved,true);
   assert.equal(task.clientSummary,'');
   assert.equal(task.checklist.filter(step=>step.visibleToClient===true).length,1);
   const [projected]=projectForClient(saved).data.executionTimeline;
   assert.equal(projected.description,'Descrição interna sintética');
   assert.deepEqual(projected.checklist,[{id:'step-0',text:'Etapa autorizada',done:true}]);
   assert.deepEqual(projected.progress,{completed:1,total:1}); // so etapas compartilhadas contam: nao revela quantas etapas privadas existem
   await unmount();
   await mount(Component,props(saved));
   await click(button(open));
   await click(container.querySelector('.rv-ui3-task-sharing input'));
   await click(button(save));
   assert.equal(projectForClient(saved).data.executionTimeline[0].description,undefined);
   await unmount();
  }
 }finally{
  await unmount();
  window.removeEventListener('rotevo:operational-change',onRefresh);
  globalThis.fetch=originalFetch;
  supabase.from=originalFrom;
  supabase.auth.getSession=originalSession;
 }
});
test('today, overdue and approval rows preserve counts and targets and show only real priority flags',async()=>{
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const p=row(rawTask());p.data.executionTimeline=[{...rawTask(),id:'today-urgent',title:'Hoje urgente',visibleToClient:true,dueDate:date,priority:'urgent'},{...rawTask(),id:'today-none',title:'Hoje sem prioridade',visibleToClient:true,dueDate:date},{...rawTask(),id:'late',title:'Entrega atrasada',visibleToClient:true,dueDate:'2020-01-01',priority:'high'}];
 p.data.editorialCalendar=[{id:'content-1',title:'Aprovação com prioridade',channel:'Instagram',format:'Reels',publishDate:date,status:'awaiting_client',visibleToClient:true,priority:'low',version:'01'},{id:'content-2',title:'Aprovação sem prioridade',channel:'Instagram',format:'Reels',publishDate:date,status:'awaiting_client',visibleToClient:true,version:'01'}];
 const asg=(id,title,dueDate,priority)=>({id,projectId:'project-safe',resourceType:'task',resourceId:'task-safe',resourceVersion:null,actionType:'custom',instructions:'',dueDate,status:'pending',priority,subtask:{title,startDate:null,checklist:[]}});
 assignmentsMock=[asg('as-1','Hoje urgente',date,'urgent'),asg('as-2','Hoje sem prioridade',date),asg('as-3','Entrega atrasada','2020-01-01','high')];
 const calls=[];
 const previousFrom=mocks["@/lib/supabase"].supabase.from;
 mocks["@/lib/supabase"].supabase.from=()=>({select(){return this;},in(){return this;},order(){return this;},range:async()=>({data:[],error:null})});
 try{
  await mount(Overview,{projects:[projectForClient(p)],assignmentUserId:actor,// o portal sempre recebe a projecao autorizada (explicitShare so existe nela)
   workspace:{modules:['execution','content']},onNavigate:(...args)=>calls.push(args)});
  const sections=['Para hoje','Atrasadas','Aprovações'].map(name=>container.querySelector(`section[aria-label="${name}"]`));
  assert.deepEqual(sections.map(section=>section.querySelectorAll('table').length),[1,1,1]);
  assert.deepEqual(sections.map(section=>section.querySelectorAll('tbody tr').length),[2,1,2]);
  const rowFor=(section,title)=>[...section.querySelectorAll('tbody tr')].find(row=>row.textContent.includes(title));
  assert.match(rowFor(sections[0],'Hoje urgente').textContent,/Urgente/);
  assert.doesNotMatch(rowFor(sections[0],'Hoje sem prioridade').textContent,/Normal|Urgente|Alta|Baixa/);
  assert.doesNotMatch(rowFor(sections[2],'Aprovação sem prioridade').textContent,/Normal|Urgente|Alta|Baixa/);
  await click(button('Hoje urgente'));
  assert.ok(container.querySelector('[aria-label="Detalhes da tarefa Hoje urgente"]'));
  await click(container.querySelector('button[aria-label="Fechar detalhes"]'));
  await click(button('Aprovação com prioridade'));
  assert.deepEqual(calls,[['content','project-safe','content-1']]);
  assert.doesNotMatch(sections[0].textContent,/Entrega atrasada/);
  assert.equal(sections[0].querySelector('[aria-label="Kanban"]'),null,'secoes diarias embutidas nao tem barra de visualizacao');
  // O quadro Kanban existe na Central de tarefas completa (nao embutida), com as mesmas responsabilidades.
  await unmount();assignmentsMock=[asg('as-1','Hoje urgente',date,'urgent'),asg('as-2','Hoje sem prioridade',date),asg('as-3','Entrega atrasada','2020-01-01','high')];
  await mount(Timeline,{projects:[projectForClient(p)],assignmentUserId:actor});
  await click(container.querySelector('[aria-label="Kanban"]'));
  assert.equal(container.querySelector('table'),null);
  assert.match(container.querySelector('[aria-label^="Quadro Kanban"]').textContent,/Hoje urgente/);
 }finally{
  await unmount();
  mocks["@/lib/supabase"].supabase.from=previousFrom;
 }
});
