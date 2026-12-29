"use client";
import {useState} from "react";
import {editorialChannels} from "@/lib/editorial/channels";
import {cleanHandle,newAccountId,profileLabel,readAllSocialAccounts,validProfileUrl,type SocialAccount} from "@/lib/editorial/profile";
import {saveSocialProfiles} from "@/lib/editorial/profileStore";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
type Proj={id:string;title:string;updated_at:string;data:Record<string,unknown>|null};
const input="mt-1 block w-full rounded-lg border border-[#D7DCE6] bg-white px-3 py-2 text-sm";
/**
 * Perfis e canais digitais do cliente (contas sociais). Separado de contas de anúncios, conteúdos e tarefas.
 * Fica no JSON do projeto (data.socialProfiles) e é gravado em todos os projetos do cliente para manter a mesma lista.
 */
export default function SocialProfilesPanel({projects,onChanged}:{projects:Proj[];onChanged:(id:string,data:never,updatedAt:string)=>void}){
 const registry=readAllSocialAccounts(projects[0]?.data);
 const [channel,setChannel]=useState("Instagram"),[displayName,setDisplayName]=useState(""),[handle,setHandle]=useState(""),[url,setUrl]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[msg,setMsg]=useState("");
 async function persist(next:Record<string,SocialAccount[]>,done:string):Promise<boolean>{
  setBusy(true);setError("");setMsg("");
  try{for(const p of projects){const res=await saveSocialProfiles(p,next);onChanged(p.id,res.data as never,res.updated_at);}setMsg(done);return true;}
  catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar.");return false;}finally{setBusy(false);}
 }
 async function add(){
  const h=cleanHandle(handle),n=displayName.trim(),u=url.trim()?validProfileUrl(url):"";
  if(!h&&!n){setError("Informe o nome de exibição ou o username.");return;}
  if(url.trim()&&!u){setError("A URL do perfil deve ser um endereço HTTPS válido.");return;}
  if(await persist({...registry,[channel]:[...(registry[channel]??[]),{id:newAccountId(),displayName:n,handle:h,url:u}]},"Perfil adicionado.")){setDisplayName("");setHandle("");setUrl("");}
 }
 const remove=(ch:string,id:string)=>{if(window.confirm("Remover este perfil do cadastro? Conteúdos já criados mantêm o perfil exibido."))void persist({...registry,[ch]:(registry[ch]??[]).filter(a=>a.id!==id)},"Perfil removido.");};
 const channels=Object.keys(registry);
 if(!projects.length)return <p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Este cliente ainda não tem projeto para guardar os perfis.</p>;
 return <div className="space-y-4">
  <p className="text-sm text-[#525B70]">Contas sociais usadas na identificação das publicações. Várias contas por canal são permitidas. Contas de anúncios e criativos ficam separadas (Campanhas).</p>
  {channels.length===0?<p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Nenhum perfil cadastrado. Enquanto isso, as publicações exibem o nome do cliente.</p>:
   <ul className="space-y-3">{channels.map(ch=><li key={ch}><p className="text-xs font-semibold uppercase tracking-wide text-[#697386]">{ch}</p>
    <ul className="mt-1 space-y-1">{registry[ch].map(a=><li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3E7F0] px-3 py-2 text-sm">
     <span className="min-w-0"><strong className="font-semibold">{profileLabel(a)}</strong>{a.handle&&a.displayName&&<span className="text-[#586274]"> · {a.displayName}</span>}{a.url&&<a href={a.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs font-semibold text-[#0060B9] hover:underline">Abrir perfil</a>}</span>
     <button type="button" disabled={busy} onClick={()=>remove(ch,a.id)} className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[#B42318] hover:bg-[#FEF3F2]"><RotevoTablerIcon name="trash" size={15}/>Remover</button></li>)}</ul></li>)}</ul>}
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
