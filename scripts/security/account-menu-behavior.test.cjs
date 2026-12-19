// Comportamento real do menu da conta (jsdom): Escape, clique fora, foco e aria-expanded. Substitui o contrato textual antigo.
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
const mount=el=>{const host=document.getElementById("app");host.innerHTML="";const r=createRoot(host);act(()=>r.render(el));return {host,r}};
const setVal=(node,v)=>{const set=Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,"value").set;set.call(node,v);node.dispatchEvent(new dom.window.Event("input",{bubbles:true}))};
const audit=async host=>{const r=await axe.run(host,{rules:{"color-contrast":{enabled:false},region:{enabled:false}}});return r.violations.map(v=>v.id+": "+v.nodes.map(n=>n.target.join(" ")).join(" | "))};
const mk=()=>mount(React.createElement("div",null,React.createElement("button",{id:"outside"},"fora"),React.createElement(Menu,{name:"Rafael Lima",email:"r@x.invalid",portal:"strategist"},close=>React.createElement("button",{id:"inside",onClick:close},"Sair"))));
const key=(k)=>act(()=>{document.dispatchEvent(new dom.window.KeyboardEvent("keydown",{key:k,bubbles:true,cancelable:true}))});
test("menu da conta: abre, anuncia estado, fecha com Escape e devolve o foco ao botao",async()=>{
 const {host}=mk();const t=host.querySelector("button[aria-expanded]");assert.equal(t.getAttribute("aria-expanded"),"false");assert.match(t.getAttribute("aria-label"),/Rafael Lima/);
 act(()=>t.click());assert.equal(t.getAttribute("aria-expanded"),"true");assert.ok(host.querySelector("#inside"));
 key("Escape");assert.equal(t.getAttribute("aria-expanded"),"false");assert.equal(document.activeElement,t);assert.equal(host.querySelector("#inside"),null);
 assert.deepEqual(await audit(host),[]);
});
test("menu da conta: clique fora fecha; clique dentro nao fecha; tecla comum nao fecha",()=>{
 const {host}=mk();const t=host.querySelector("button[aria-expanded]");act(()=>t.click());
 key("a");assert.equal(t.getAttribute("aria-expanded"),"true");
 act(()=>{host.querySelector("#inside").dispatchEvent(new dom.window.Event("pointerdown",{bubbles:true}))});
 act(()=>{host.querySelector("#outside").dispatchEvent(new dom.window.Event("pointerdown",{bubbles:true}))});
 assert.equal(t.getAttribute("aria-expanded"),"false");
});
