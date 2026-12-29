"use client";
import {useState} from "react";
import {supabase} from "@/lib/supabase";
import {readPlanningLink,validatePlanningLink} from "@/lib/planning/externalLink";

type Proj={id:string;title:string;updated_at:string;data:Record<string,unknown>|null};
/** Cadastrar, editar, copiar, abrir e liberar ao cliente o link do planejamento estrategico. */
export default function PlanningLinkPanel({project,onChanged}:{project:Proj;onChanged:(id:string,data:never,updatedAt:string)=>void}){
 const current=readPlanningLink(project.data);
 const [editing,setEditing]=useState(!current);
 const [url,setUrl]=useState(current?.url??"");
 const [title,setTitle]=useState(current?.title??"");
 const [shared,setShared]=useState(current?.sharedWithClient??false);
 const [msg,setMsg]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);
 async function save(next:{url:string;title:string;sharedWithClient:boolean}|null){
  setError("");setMsg("");
  const link=next?validatePlanningLink({...next,updatedAt:new Date().toISOString()}):undefined;
  if(next&&!link){setError("Informe um endereço HTTPS válido, sem usuário ou senha.");return;}
  setBusy(true);
  try{
   const {data:session}=await supabase.auth.getSession();const token=session.session?.access_token;
   if(!token){setError("Sessão expirada. Entre novamente.");return;}
   const payload={...(project.data??{})} as Record<string,unknown>;
   if(link)payload.planningExternalLink=link;else delete payload.planningExternalLink;
   const r=await fetch("/api/admin/project/update",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({projectId:project.id,expectedUpdatedAt:project.updated_at,data:payload}),cache:"no-store"});
   if(r.status===409){setError("O projeto foi alterado em outra sessão. Atualize a página.");return;}
   if(!r.ok){setError("Não foi possível salvar o link. Confira as permissões.");return;}
   const res=await r.json();onChanged(project.id,res.project.data as never,res.project.updated_at);
   setMsg(link?"Link salvo.":"Link removido.");setEditing(false);
  }catch{setError("Falha de conexão ao salvar.");}finally{setBusy(false);}
 }
 async function copy(){try{await navigator.clipboard.writeText(current!.url);setMsg("Link copiado.");}catch{setError("Não foi possível copiar. Selecione e copie manualmente.");}}
 return <section aria-label={"Planejamento de "+project.title} className="rounded-lg border border-[#E3E7F0] bg-white p-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[#344054]">{project.title}</h3>
   {current&&<span className={"rounded-full px-2 py-0.5 text-xs font-medium "+(current.sharedWithClient?"bg-[#E7F6EC] text-[#14633A]":"bg-[#F1F3F7] text-[#586274]")}>{current.sharedWithClient?"Disponível ao cliente":"Somente equipe"}</span>}</div>
  {current&&!editing&&<div className="mt-3 space-y-2">
   <p className="text-sm font-medium text-[#1F2A44]">{current.title||"Planejamento estratégico"}</p>
   <p className="break-all text-xs text-[#586274]">{current.url}</p>
   <div className="flex flex-wrap gap-2">
    <a href={current.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-md bg-[#0060B9] px-3 text-sm font-medium text-white">Abrir planejamento estratégico</a>
    <button type="button" onClick={copy} className="min-h-9 rounded-md border border-[#B8D7F8] px-3 text-sm font-medium text-[#0060B9]">Copiar link</button>
    <button type="button" onClick={()=>setEditing(true)} className="min-h-9 rounded-md border border-[#D5DAE3] px-3 text-sm font-medium text-[#344054]">Editar</button>
    <button type="button" disabled={busy} onClick={()=>save({url:current.url,title:current.title??"",sharedWithClient:!current.sharedWithClient})} className="min-h-9 rounded-md border border-[#D5DAE3] px-3 text-sm font-medium text-[#344054]">{current.sharedWithClient?"Ocultar do cliente":"Disponibilizar ao cliente"}</button>
   </div></div>}
  {!current&&<p className="mt-3 text-sm text-[#586274]">Nenhum link de planejamento estratégico cadastrado.</p>}
  {editing&&<form className="mt-3 grid gap-3" onSubmit={e=>{e.preventDefault();void save({url,title,sharedWithClient:shared});}}>
   <label className="grid gap-1 text-xs font-medium text-[#586274]">Título (opcional)<input value={title} maxLength={120} onChange={e=>setTitle(e.target.value)} className="min-h-10 rounded-md border border-[#D5DAE3] px-3 text-sm text-[#1F2A44]"/></label>
   <label className="grid gap-1 text-xs font-medium text-[#586274]">Link do planejamento (https) *<input required type="url" inputMode="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://" className="min-h-10 rounded-md border border-[#D5DAE3] px-3 text-sm text-[#1F2A44]"/></label>
   <label className="flex items-center gap-2 text-sm text-[#344054]"><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/>Disponibilizar ao cliente no Portal</label>
   <div className="flex gap-2"><button type="submit" disabled={busy} className="min-h-9 rounded-md bg-[#0060B9] px-4 text-sm font-medium text-white">Salvar link</button>
    {current&&<button type="button" onClick={()=>{setEditing(false);setUrl(current.url);}} className="min-h-9 rounded-md border border-[#D5DAE3] px-3 text-sm">Cancelar</button>}
    {current&&<button type="button" disabled={busy} onClick={()=>save(null)} className="min-h-9 rounded-md border border-[#F3C5BF] px-3 text-sm text-[#B42318]">Remover link</button>}</div>
  </form>}
  {error&&<p role="alert" className="mt-2 text-sm text-[#B42318]">{error}</p>}{msg&&<p role="status" className="mt-2 text-sm text-[#14633A]">{msg}</p>}
 </section>;
}
