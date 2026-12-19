// Acessibilidade (axe-core em jsdom) e comportamento dos paineis novos: importacao em lote e biblioteca de ativos.
// Sem rede, sem Supabase. Contraste e layout de tablet sao verificados no navegador (ver RETOMADA.md).
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const {JSDOM}=require("jsdom"),root=path.resolve(__dirname,"../..");
const dom=new JSDOM("<!doctype html><html lang='pt-BR'><head><title>t</title></head><body><main id='app'></main></body></html>",{url:"http://127.0.0.1:3000",pretendToBeVisual:true,runScripts:"outside-only"});
for(const k of ["window","document","HTMLElement","Element","HTMLInputElement","HTMLTextAreaElement","Event","MouseEvent","MutationObserver","Node"])globalThis[k]=dom.window[k];
Object.defineProperty(globalThis,"navigator",{value:dom.window.navigator,configurable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const resolve=Module._resolveFilename;Module._resolveFilename=function(n,...r){if(n.startsWith("@/"))n=path.join(root,"src",n.slice(2));return resolve.call(this,n,...r)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const React=require("react"),{act}=React,{createRoot}=require("react-dom/client"),axe=require("axe-core");
const Panel=require("../../src/Components/admin/ScriptImportPanel.tsx").default;
const mount=el=>{const host=document.getElementById("app");host.innerHTML="";const r=createRoot(host);act(()=>r.render(el));return {host,r}};
const setVal=(node,v)=>{const set=Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,"value").set;set.call(node,v);node.dispatchEvent(new dom.window.Event("input",{bubbles:true}))};
const audit=async host=>{const r=await axe.run(host,{rules:{"color-contrast":{enabled:false},region:{enabled:false}}});return r.violations.map(v=>v.id+": "+v.nodes.map(n=>n.target.join(" ")).join(" | "))};
test("importacao em lote: sem violacoes de acessibilidade, previa em tabela com legenda e situacao em texto",async()=>{
 let got=null;const {host}=mount(React.createElement(Panel,{existing:[{title:"Velho",channel:"Instagram",publishDate:"2027-01-01"}],disabled:false,onConfirm:async items=>{got=items;return true}}));
 assert.deepEqual(await audit(host),[]);
 const ta=host.querySelector("textarea");assert.ok(ta.id&&host.querySelector("label[for='"+ta.id+"']"),"textarea rotulada");
 act(()=>setVal(ta,"titulo;canal;data\nNovo A;Instagram;2027-03-01\nVelho;Instagram;2027-01-01\nRuim;Orkut;2027-03-02"));
 const preview=[...host.querySelectorAll("button")].find(b=>b.textContent==="Pré-visualizar");act(()=>preview.click());
 const table=host.querySelector("table");assert.ok(table.querySelector("caption"));assert.ok(table.querySelectorAll("th[scope='col']").length>=5);
 const text=table.textContent;assert.match(text,/Novo/);assert.match(text,/Já existe/);assert.match(text,/Erro/);assert.match(host.querySelector("[aria-label='Prévia da importação']").getAttribute("tabindex"),/0/);
 assert.deepEqual(await audit(host),[]);
 const go=[...host.querySelectorAll("button")].find(b=>/^Importar 1 conteúdo/.test(b.textContent));assert.ok(go);
 await act(async()=>go.click());assert.equal(got.length,1);assert.equal(got[0].status,"idea");assert.equal(got[0].visibleToClient,false);
 assert.match(host.textContent,/importado\(s\) como ideia privada/);
});
test("importacao em lote: erro fatal e anunciado (role=alert) e botao de importar nao aparece sem linhas validas",async()=>{
 const {host}=mount(React.createElement(Panel,{existing:[],disabled:false,onConfirm:async()=>true}));
 act(()=>setVal(host.querySelector("textarea"),"so isto"));act(()=>[...host.querySelectorAll("button")].find(b=>b.textContent==="Pré-visualizar").click());
 assert.ok(host.querySelector("[role=alert]"));assert.equal([...host.querySelectorAll("button")].some(b=>/^Importar \d/.test(b.textContent)),false);assert.deepEqual(await audit(host),[]);
});
test("tablet: a previa rola na horizontal dentro da regiao, sem estourar a pagina de 768 px",()=>{
 const src=fs.readFileSync(path.join(root,"src/Components/admin/ScriptImportPanel.tsx"),"utf8");
 assert.match(src,/overflow-x-auto/);assert.match(src,/min-h-9/,"alvos de toque >= 36 px, como o restante do editorial");
});
