"use client";
import {useState} from "react";
import {editorialChannels} from "@/lib/editorial/channels";
import {cleanHandle,profileLabel,validProfileUrl} from "@/lib/editorial/profile";
import {registryOp,useClientRegistry,RegistryRequestError} from "@/lib/clientRegistry/client";
import type {RegistryAccount} from "@/lib/clientRegistry/model";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
const input="mt-1 block w-full rounded-lg border border-[#D7DCE6] bg-white px-3 py-2 text-sm";
/**
 * Perfis e canais digitais do cliente (contas sociais), vinculados diretamente ao cliente (tabela client_social_accounts).
 * Nao depende de projeto de planejamento. Contas de anuncios e criativos ficam separadas (Campanhas).
 */
export default function SocialProfilesPanel({clientId}:{clientId:string}){
 const {view,error:loadError,reload}=useClientRegistry(clientId);
 const [channel,setChannel]=useState("Instagram"),[displayName,setDisplayName]=useState(""),[handle,setHandle]=useState(""),[url,setUrl]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[msg,setMsg]=useState("");
 async function run(payload:Record<string,unknown>,done:string):Promise<boolean>{
  setBusy(true);setError("");setMsg("");
  try{await registryOp(clientId,payload);await reload();setMsg(done);return true;}
  catch(e){setError(e instanceof RegistryRequestError&&e.status===409?"Este perfil já está cadastrado para o cliente (verifique os inativos).":e instanceof Error?e.message:"Não foi possível salvar.");return false;}
  finally{setBusy(false);}
 }
 async function add(){
  const h=cleanHandle(handle),n=displayName.trim(),u=url.trim()?validProfileUrl(url):"";
  if(!h&&!n){setError("Informe o nome de exibição ou o username.");return;}
  if(url.trim()&&!u){setError("A URL do perfil deve ser um endereço HTTPS válido.");return;}
  if(await run({op:"account.add",account:{channel,displayName:n,handle:h,url:u||null}},"Perfil adicionado.")){setDisplayName("");setHandle("");setUrl("");}
 }
 const toggle=(a:RegistryAccount)=>{if(a.active&&!window.confirm("Desativar este perfil? Ele deixa de ser oferecido em novos conteúdos; conteúdos e versões já criados não mudam."))return;void run({op:"account.update",id:a.id,patch:{active:!a.active}},a.active?"Perfil desativado.":"Perfil reativado.");};
 const byChannel=new Map<string,RegistryAccount[]>();for(const a of view?.accounts??[])byChannel.set(a.channel,[...(byChannel.get(a.channel)??[]),a]);
 if(!view)return <p role="status" className="text-sm text-[#525B70]">{loadError||"Carregando perfis…"}</p>;
 return <div className="space-y-4">
  <p className="text-sm text-[#525B70]">Contas sociais usadas na identificação das publicações. Várias contas por canal são permitidas. Contas de anúncios e criativos ficam separadas (Campanhas).</p>
  {view.mode==="legacy"&&view.accounts.length>0&&<p className="rounded-md bg-[#FFF8E6] p-3 text-xs text-[#7A5B00]">Perfis importados do cadastro anterior. Eles passam para o cadastro do cliente na primeira alteração feita aqui.</p>}
  {byChannel.size===0?<p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Nenhum perfil cadastrado. Enquanto isso, as publicações exibem o nome do cliente.</p>:
   <ul className="space-y-3">{[...byChannel.entries()].map(([ch,list])=><li key={ch}><p className="text-xs font-semibold uppercase tracking-wide text-[#697386]">{ch}</p>
    <ul className="mt-1 space-y-1">{list.map(a=><li key={a.id} className={"flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3E7F0] px-3 py-2 text-sm "+(a.active?"":"bg-[#F6F7FB] text-[#697386]")}>
     <span className="min-w-0"><strong className="font-semibold">{profileLabel(a)}</strong>{a.handle&&a.displayName&&<span className="text-[#586274]"> · {a.displayName}</span>}{!a.active&&<span className="ml-2 rounded-full bg-[#EAECF0] px-2 py-0.5 text-xs font-medium">Inativo</span>}{a.url&&<a href={a.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs font-semibold text-[#0060B9] hover:underline">Abrir perfil</a>}</span>
     <button type="button" disabled={busy} onClick={()=>toggle(a)} className={"inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold "+(a.active?"text-[#B42318] hover:bg-[#FEF3F2]":"text-[#0060B9] hover:bg-[#E5F1FF]")}><RotevoTablerIcon name={a.active?"trash":"refresh"} size={15}/>{a.active?"Desativar":"Reativar"}</button></li>)}</ul></li>)}</ul>}
  <fieldset disabled={busy} className="rounded-lg border border-[#E3E7F0] p-3"><legend className="px-1 text-xs font-semibold text-[#344054]">Adicionar conta</legend>
   <div className="grid gap-3 sm:grid-cols-2">
    <label className="text-xs font-medium">Canal<select value={channel} onChange={e=>setChannel(e.target.value)} className={input}>{editorialChannels.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
    <label className="text-xs font-medium">Nome de exibição<input value={displayName} maxLength={120} onChange={e=>setDisplayName(e.target.value)} className={input}/></label>
    <label className="text-xs font-medium">Username ou @<input value={handle} maxLength={60} placeholder="@usuario" onChange={e=>setHandle(e.target.value)} className={input}/></label>
    <label className="text-xs font-medium">URL do perfil (opcional)<input type="url" value={url} placeholder="https://" onChange={e=>setUrl(e.target.value)} className={input}/></label>
   </div>
   <button type="button" onClick={()=>void add()} className="mt-3 min-h-9 rounded-md bg-[#0060B9] px-4 text-sm font-semibold text-white disabled:opacity-50">Adicionar perfil</button>
  </fieldset>
  {error&&<p role="alert" className="text-sm text-[#B42318]">{error}</p>}{msg&&<p role="status" className="text-sm text-[#14633A]">{msg}</p>}
 </div>;
}
