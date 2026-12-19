"use client";
import {useId,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";

type Project={id:string;title?:string};
/** Cliente abre uma solicitação por iniciativa própria. A equipe a recebe em triagem na Central de Tarefas. */
export default function ClientRequestCreate({projects,onCreated}:{projects:Project[];onCreated:()=>void}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[done,setDone]=useState(false);
 const [projectId,setProjectId]=useState(projects[0]?.id??""),[title,setTitle]=useState(""),[description,setDescription]=useState(""),[link,setLink]=useState(""),[due,setDue]=useState("");
 const key=useRef(crypto.randomUUID());
 const id=useId();
 const reset=()=>{setTitle("");setDescription("");setLink("");setDue("");setError("");key.current=crypto.randomUUID();};
 if(!projects.length)return null;
 async function submit(e:React.FormEvent){
  e.preventDefault();if(busy)return;setError("");
  if(title.trim().length<3){setError("Descreva a solicitação em pelo menos 3 caracteres.");return;}
  if(link.trim()&&!/^https:\/\/\S+$/i.test(link.trim())){setError("Use um link seguro que comece com https://");return;}
  setBusy(true);
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token){setError("Sessão expirada. Entre novamente.");return;}
   const res=await fetch("/api/client/requests",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
    body:JSON.stringify({projectId:projectId||projects[0].id,title:title.trim(),description:description.trim(),referenceUrl:link.trim(),dueDate:due,requestKey:key.current})});
   const body=await res.json().catch(()=>({}));
   if(!res.ok){setError(typeof body.error==="string"?body.error:"Não foi possível enviar. Tente novamente.");return;}
   setDone(true);reset();setOpen(false);onCreated();
  }finally{setBusy(false);}
 }
 return <section aria-label="Nova solicitação" className="mb-4">
  {done&&!open&&<p role="status" className="mb-3 rounded-lg border border-[#B8D7F8] bg-[#E5F1FF] px-3 py-2 text-sm text-[#0060B9]">Solicitação enviada. Nossa equipe fará a triagem e você acompanha o andamento aqui.</p>}
  {!open?<button type="button" onClick={()=>{setOpen(true);setDone(false);}} className="min-h-10 rounded-lg bg-[#0073EA] px-4 text-sm font-semibold text-white hover:bg-[#0060B9]">Nova solicitação</button>:
  <form onSubmit={submit} className="space-y-3 rounded-xl border border-[#D0D4E4] bg-white p-4" aria-busy={busy}>
   <h2 className="text-base font-semibold text-[#323338]">Nova solicitação</h2>
   {projects.length>1&&<label className="block text-xs font-semibold text-[#323338]" htmlFor={id+"-p"}>Serviço<select id={id+"-p"} value={projectId} onChange={e=>setProjectId(e.target.value)} className="mt-1 block min-h-10 w-full rounded-lg border border-[#D0D4E4] bg-white px-3 text-sm font-normal">{projects.map(p=><option key={p.id} value={p.id}>{p.title??"Serviço"}</option>)}</select></label>}
   <label className="block text-xs font-semibold text-[#323338]" htmlFor={id+"-t"}>O que você precisa? *<input id={id+"-t"} required minLength={3} maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex.: Edição de vídeo para o YouTube" className="mt-1 block min-h-10 w-full rounded-lg border border-[#D0D4E4] px-3 text-sm font-normal"/></label>
   <label className="block text-xs font-semibold text-[#323338]" htmlFor={id+"-d"}>Orientações<textarea id={id+"-d"} rows={4} maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Descreva referências, tom, duração e o que não pode faltar." className="mt-1 block w-full rounded-lg border border-[#D0D4E4] p-3 text-sm font-normal"/></label>
   <div className="grid gap-3 sm:grid-cols-2">
    <label className="block text-xs font-semibold text-[#323338]" htmlFor={id+"-l"}>Link dos arquivos (opcional)<input id={id+"-l"} type="url" inputMode="url" maxLength={1000} value={link} onChange={e=>setLink(e.target.value)} placeholder="https://drive.google.com/…" className="mt-1 block min-h-10 w-full rounded-lg border border-[#D0D4E4] px-3 text-sm font-normal"/><span className="mt-1 block text-[11px] font-normal text-[#5A6275]">Compartilhe a pasta do Google Drive, sem precisar enviar o arquivo.</span></label>
    <label className="block text-xs font-semibold text-[#323338]" htmlFor={id+"-due"}>Prazo desejado (opcional)<input id={id+"-due"} type="date" value={due} onChange={e=>setDue(e.target.value)} className="mt-1 block min-h-10 w-full rounded-lg border border-[#D0D4E4] px-3 text-sm font-normal"/></label>
   </div>
   {error&&<p role="alert" className="text-sm text-[#B3261E]">{error}</p>}
   <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-[#0073EA] px-4 text-sm font-semibold text-white hover:bg-[#0060B9] disabled:opacity-60">{busy?"Enviando…":"Enviar solicitação"}</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);reset();}} className="min-h-10 rounded-lg border border-[#D0D4E4] px-4 text-sm font-semibold text-[#323338]">Cancelar</button></div>
  </form>}
 </section>;
}
