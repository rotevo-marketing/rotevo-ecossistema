"use client";
import {useState} from "react";
import {registryOp,useClientRegistry} from "@/lib/clientRegistry/client";
import {validatePlanningLink} from "@/lib/planning/externalLink";

/**
 * Link do planejamento estratégico, vinculado diretamente ao cliente (tabela client_planning_links).
 * Funciona sem projeto de planejamento. Links legados em conflito nunca são escolhidos automaticamente.
 */
export default function PlanningLinkPanel({clientId}:{clientId:string}){
 const {view,error:loadError,reload}=useClientRegistry(clientId);
 const current=view?.links.find(l=>l.status==="active");
 const conflicts=(view?.links??[]).filter(l=>l.status==="conflict");
 const [editing,setEditing]=useState(false);
 const [url,setUrl]=useState(""),[title,setTitle]=useState(""),[shared,setShared]=useState(false);
 const [msg,setMsg]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);
 async function run(payload:Record<string,unknown>,done:string){
  setError("");setMsg("");setBusy(true);
  try{await registryOp(clientId,payload);await reload();setMsg(done);setEditing(false);}
  catch(e){setError(e instanceof Error?e.message:"Falha de conexão ao salvar.");}finally{setBusy(false);}
 }
 function save(next:{url:string;title:string;sharedWithClient:boolean}){
  if(!validatePlanningLink(next)){setError("Informe um endereço HTTPS válido, sem usuário ou senha.");return;}
  void run({op:"link.set",link:next},"Link salvo.");
 }
 async function copy(){try{await navigator.clipboard.writeText(current!.url);setMsg("Link copiado.");}catch{setError("Não foi possível copiar. Selecione e copie manualmente.");}}
 if(!view)return <p role="status" className="text-sm text-[#525B70]">{loadError||"Carregando planejamento…"}</p>;
 const showForm=editing||(!current&&conflicts.length===0);
 return <section aria-label="Planejamento estratégico do cliente" className="rounded-lg border border-[#E3E7F0] bg-white p-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[#344054]">Planejamento estratégico</h3>
   {current&&<span className={"rounded-full px-2 py-0.5 text-xs font-medium "+(current.sharedWithClient?"bg-[#E7F6EC] text-[#14633A]":"bg-[#F1F3F7] text-[#586274]")}>{current.sharedWithClient?"Disponível ao cliente":"Somente equipe"}</span>}</div>
  {view.mode==="legacy"&&current&&<p className="mt-2 rounded-md bg-[#FFF8E6] p-2 text-xs text-[#7A5B00]">Link importado do cadastro anterior. Passa para o cadastro do cliente na primeira alteração feita aqui.</p>}
  {conflicts.length>0&&!current&&<div role="alert" className="mt-3 rounded-md border border-[#F3D58A] bg-[#FFF8E6] p-3 text-sm text-[#5C4500]">
   <p className="font-semibold">Foram encontrados links diferentes no cadastro anterior. Escolha qual deve valer; nenhum foi selecionado automaticamente.</p>
   <ul className="mt-2 space-y-2">{conflicts.map(l=><li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E3E7F0] bg-white p-2"><span className="min-w-0 break-all text-xs">{l.title?l.title+" · ":""}{l.url}</span>
    <button type="button" disabled={busy} onClick={()=>void run({op:"link.resolve",id:l.id},"Conflito resolvido.")} className="min-h-8 rounded-md border border-[#B8D7F8] px-3 text-xs font-semibold text-[#0060B9] disabled:opacity-50">Usar este link</button></li>)}</ul></div>}
  {current&&!editing&&<div className="mt-3 space-y-2">
   <p className="text-sm font-medium text-[#1F2A44]">{current.title||"Planejamento estratégico"}</p>
   <p className="break-all text-xs text-[#586274]">{current.url}</p>
   <div className="flex flex-wrap gap-2">
    <a href={current.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-md bg-[#0060B9] px-3 text-sm font-medium text-white">Abrir planejamento estratégico</a>
    <button type="button" onClick={copy} className="min-h-9 rounded-md border border-[#B8D7F8] px-3 text-sm font-medium text-[#0060B9]">Copiar link</button>
    <button type="button" onClick={()=>{setUrl(current.url);setTitle(current.title??"");setShared(current.sharedWithClient);setEditing(true);}} className="min-h-9 rounded-md border border-[#D5DAE3] px-3 text-sm font-medium text-[#344054]">Editar</button>
    <button type="button" disabled={busy} onClick={()=>save({url:current.url,title:current.title??"",sharedWithClient:!current.sharedWithClient})} className="min-h-9 rounded-md border border-[#D5DAE3] px-3 text-sm font-medium text-[#344054]">{current.sharedWithClient?"Ocultar do cliente":"Disponibilizar ao cliente"}</button>
   </div></div>}
  {!current&&conflicts.length===0&&!editing&&<p className="mt-3 text-sm text-[#586274]">Nenhum link de planejamento estratégico cadastrado.</p>}
  {showForm&&<form className="mt-3 grid gap-3" onSubmit={e=>{e.preventDefault();save({url,title,sharedWithClient:shared});}}>
   <label className="grid gap-1 text-xs font-medium text-[#586274]">Título (opcional)<input value={title} maxLength={120} onChange={e=>setTitle(e.target.value)} className="min-h-10 rounded-md border border-[#D5DAE3] px-3 text-sm text-[#1F2A44]"/></label>
   <label className="grid gap-1 text-xs font-medium text-[#586274]">Link do planejamento (https) *<input required type="url" inputMode="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://" className="min-h-10 rounded-md border border-[#D5DAE3] px-3 text-sm text-[#1F2A44]"/></label>
   <label className="flex items-center gap-2 text-sm text-[#344054]"><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/>Disponibilizar ao cliente no Portal</label>
   <div className="flex gap-2"><button type="submit" disabled={busy} className="min-h-9 rounded-md bg-[#0060B9] px-4 text-sm font-medium text-white">Salvar link</button>
    {current&&<button type="button" onClick={()=>setEditing(false)} className="min-h-9 rounded-md border border-[#D5DAE3] px-3 text-sm">Cancelar</button>}
    {current&&<button type="button" disabled={busy} onClick={()=>void run({op:"link.remove"},"Link removido.")} className="min-h-9 rounded-md border border-[#F3C5BF] px-3 text-sm text-[#B42318]">Remover link</button>}</div>
  </form>}
  {error&&<p role="alert" className="mt-2 text-sm text-[#B42318]">{error}</p>}{msg&&<p role="status" className="mt-2 text-sm text-[#14633A]">{msg}</p>}
 </section>;
}
