// Comportamento real de DialogFocus (jsdom): foco inicial, Escape, armadilha de Tab e devolucao do foco. Substitui contratos textuais.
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
// jsdom nao calcula layout: todo elemento conectado conta como visivel (getClientRects)
dom.window.HTMLElement.prototype.getClientRects=function(){return this.isConnected?[{width:1,height:1}]:[]};
const Focus=require("../../src/Components/ui/DialogFocus.tsx").default;
const mount=el=>{const host=document.getElementById("app");host.innerHTML="";const r=createRoot(host);act(()=>r.render(el));return {host,r}};
const key=(el,k,o={})=>act(()=>{el.dispatchEvent(new dom.window.KeyboardEvent("keydown",{key:k,bubbles:true,cancelable:true,...o}))});
function Dlg({onClose}){return React.createElement("section",{role:"dialog","aria-modal":"true","aria-label":"Detalhes"},React.createElement(Focus,{onClose}),React.createElement("button",{id:"a"},"A"),React.createElement("button",{id:"b"},"B"),React.createElement("button",{id:"c"},"C"))}
test("dialogo: foco inicial no primeiro controle, Escape fecha e Tab/Shift+Tab ficam presos no dialogo",()=>{
 const opener=document.createElement("button");opener.id="opener";document.body.appendChild(opener);opener.focus();
 let closed=0;const {host,r}=mount(React.createElement(Dlg,{onClose:()=>closed++}));
 const dlg=host.querySelector("[role=dialog]");assert.equal(document.activeElement.id,"a");
 document.getElementById("c").focus();key(dlg,"Tab");assert.equal(document.activeElement.id,"a","Tab no ultimo volta ao primeiro");
 key(dlg,"Tab",{shiftKey:true});assert.equal(document.activeElement.id,"c","Shift+Tab no primeiro vai ao ultimo");
 key(dlg,"Escape");assert.equal(closed,1);
 act(()=>r.unmount());assert.equal(document.activeElement.id,"opener","foco volta a quem abriu o dialogo");
});
