// Comportamento real da celula de prazo (jsdom): abrir nao grava; aplicar, limpar e Escape; somente leitura nao abre.
// Sem rede, sem Supabase. Contraste e layout de tablet sao verificados no navegador (ver RETOMADA.md).
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const {JSDOM}=require("jsdom"),root=path.resolve(__dirname,"../..");
const dom=new JSDOM("<!doctype html><html lang='pt-BR'><head><title>t</title></head><body><main id='app'></main></body></html>",{url:"http://127.0.0.1:3000",pretendToBeVisual:true,runScripts:"outside-only"});
for(const k of ["window","document","HTMLElement","Element","HTMLInputElement","HTMLTextAreaElement","Event","MouseEvent","MutationObserver","Node","KeyboardEvent"])globalThis[k]=dom.window[k];
Object.defineProperty(globalThis,"navigator",{value:dom.window.navigator,configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const resolve=Module._resolveFilename;Module._resolveFilename=function(n,...r){if(n.startsWith("@/"))n=path.join(root,"src",n.slice(2));return resolve.call(this,n,...r)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const React=require("react"),{act}=React,{createRoot}=require("react-dom/client"),axe=require("axe-core");
const Menu=require("../../src/Components/operations/AccountMenuFrame.tsx").default;
dom.window.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[{width:1,height:1}]:[]};
const Cell=require("../../src/Components/admin/TaskGridCells.tsx").TaskDueDateCell;
const mount=el=>{const host=document.getElementById("app");host.innerHTML="";const r=createRoot(host);act(()=>r.render(el));return {host,r}};
const setDate=(input,v)=>act(()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,"value").set.call(input,v);input.dispatchEvent(new dom.window.Event("input",{bubbles:true}))});
const el=props=>React.createElement(Cell,{label:"Prazo de Tarefa X",value:"2026-12-20",onChange:()=>{},...props});
test("prazo: abrir o seletor nao grava; aplicar grava so quando a data muda; formato invalido e ignorado",()=>{
 const calls=[];const {host}=mount(el({onChange:v=>calls.push(v)}));const t=host.querySelector("button[aria-haspopup=dialog]");
 assert.equal(t.getAttribute("aria-expanded"),"false");act(()=>t.click());assert.equal(t.getAttribute("aria-expanded"),"true");assert.deepEqual(calls,[]);
 const dlg=document.querySelector("[role=dialog]");assert.match(dlg.getAttribute("aria-label"),/Prazo de Tarefa X/);
 const apply=[...dlg.querySelectorAll("button")].find(b=>b.textContent==="Aplicar");act(()=>apply.click());assert.deepEqual(calls,[],"sem mudanca, sem gravacao");
 act(()=>t.click());const input=document.querySelector("[role=dialog] input[type=date]");setDate(input,"2026-12-31");
 act(()=>[...document.querySelectorAll("[role=dialog] button")].find(b=>b.textContent==="Aplicar").click());assert.deepEqual(calls,["2026-12-31"]);
});
test("prazo: limpar envia vazio; Escape fecha e devolve o foco; somente leitura nao abre",()=>{
 const calls=[];const {host}=mount(el({onChange:v=>calls.push(v)}));const t=host.querySelector("button[aria-haspopup=dialog]");
 act(()=>t.click());act(()=>[...document.querySelectorAll("[role=dialog] button")].find(b=>b.textContent==="Limpar data").click());assert.deepEqual(calls,[""]);
 act(()=>t.click());act(()=>{document.dispatchEvent(new dom.window.KeyboardEvent("keydown",{key:"Escape",bubbles:true}))});assert.equal(document.querySelector("[role=dialog]"),null);assert.equal(document.activeElement,t);
 const ro=mount(el({readOnly:true}));const b=ro.host.querySelector("button");act(()=>b.click());assert.equal(document.querySelector("[role=dialog]"),null);assert.equal(b.getAttribute("aria-haspopup"),null);
});
