"use client";
import {usePortalRefresh,announceOperationalChange} from "@/hooks/usePortalRefresh";

import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";
import {request} from "@/lib/operations/api";
import {canDeliverClientAction,clientJourneyLabels,safeClientActionSupportUrl,teamJourneyLabels,validGoogleDriveUrl,type ClientActionDetails} from "@/lib/workflow/clientActionsContract";
import {ClientActionDeliveries,moveClientAction} from "@/Components/shared/ClientActionJourney";

type Project={id:string;title:string};
import type {TaskPriority} from "@/lib/operations/taskPriority";
export type ClientAssignment={id:string;projectId:string;projectTitle:string;resourceType:"content"|"task";resourceId:string;resourceVersion:string|null;actionType:string;instructions:string;dueDate:string|null;status:string;priority?:TaskPriority|null;updatedAt?:string;completedAt?:string|null;relatedContentTitle?:string};
const emptyAssignments:ClientAssignment[]=[];

export function useClientAssignments(projects:Project[],userId?:string){
 const key=JSON.stringify([userId,projects.map(p=>[p.id,p.title]).sort()]);
 const [snapshot,setSnapshot]=useState<{key:string;items:ClientAssignment[]}>({key:"",items:[]});
 const [loading,setLoading]=useState(false),[error,setError]=useState("");
 const revision=useRef(0);
 const refresh=useCallback(async()=>{
  const generation=++revision.current;
  if(!userId){setSnapshot({key,items:[]});setLoading(false);return;}
  setLoading(true);
  try{
   const actor=await supabase.auth.getUser();
   if(actor.error||actor.data.user?.id!==userId)throw Error("Sessão alterada.");
   const results=await Promise.allSettled(projects.map(async p=>{
    const query=new URLSearchParams({projectId:p.id,expectedAuthorUserId:userId});
    const response=await request<{assignments:Omit<ClientAssignment,"projectTitle">[]}>("/api/workflow/client-actions?"+query);
    return (response.assignments??[]).filter(a=>a.projectId===p.id).map(a=>({...a,projectTitle:p.title}));
   }));
   const latest=await supabase.auth.getUser();
   if(generation!==revision.current)return;
   if(latest.error||latest.data.user?.id!==userId)throw Error("Sessão alterada.");
   setSnapshot({key,items:results.flatMap(r=>r.status==="fulfilled"?r.value:[])});
   setError(results.some(r=>r.status==="rejected")?"Alguns projetos não puderam ser consultados.":"");
  }catch(cause){if(generation===revision.current){setSnapshot({key,items:[]});setError(cause instanceof Error?cause.message:"Não foi possível consultar suas entregas.");}}
  finally{if(generation===revision.current)setLoading(false);}
 // Projects are captured by their stable ID/title identity.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key]);
 const invalidate=useCallback(()=>{revision.current++;},[]);
 useEffect(()=>{const timer=window.setTimeout(()=>void refresh(),0);return()=>{window.clearTimeout(timer);invalidate();};},[key,refresh,invalidate]);
 usePortalRefresh(refresh,!!userId);
 return {items:snapshot.key===key?snapshot.items:emptyAssignments,loading:!!userId&&(loading||snapshot.key!==key),error:snapshot.key===key?error:"",
  markStatus:(id:string,status:string)=>{setSnapshot(current=>current.key===key?{...current,items:current.items.map(item=>item.id===id?{...item,status}:item)}:current);announceOperationalChange();}};
}

export const assignmentLabels:Record<string,string>={
 record_video:"Gravar vídeo",send_material:"Enviar material",provide_information:"Fornecer informações",
 review_material:"Revisar material",custom:"Atribuição"
};

// Existing strategist callers use this export.
export const assignmentStatusLabels=teamJourneyLabels;

export function ClientActionStatusControl({item,userId,onDone,onStatus}:{item:ClientAssignment;userId:string;onDone:()=>void;onStatus:(id:string,status:string)=>void}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const pending=useRef(false);
 if(!canDeliverClientAction(item.status))return <span>{clientJourneyLabels[item.status]}</span>;
 async function start(){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");
  try{
   const result=await moveClientAction(item,"in_progress",userId);
   onStatus(item.id,result.status);
  }catch(error){setError(error instanceof Error?error.message:"Não foi possível alterar a situação.");}
  finally{pending.current=false;setBusy(false);}
 }
 return <div className="min-w-0">
  <select aria-label={"Situação: "+(assignmentLabels[item.actionType]??assignmentLabels.custom)} disabled={busy}
   className="max-w-full rounded border border-transparent bg-transparent py-1 text-sm font-semibold hover:border-current focus-visible:outline-2"
   value={clientJourneyLabels[item.status]} onChange={event=>event.target.value==="Feito"?onDone():void start()}>
   {item.status==="pending"&&<option>Pendente</option>}
   <option>Em andamento</option><option>Feito</option>
  </select>
  {item.status==="correction_requested"&&<p className="text-xs font-semibold text-[#87521F]">Ajustes solicitados</p>}
  {error&&<p role="alert" className="max-w-52 break-words text-xs text-[#9C3340]">{error}</p>}
 </div>;
}

const field="mt-1 block w-full rounded-lg border border-[#CFD4DF] p-2 text-sm";

export default function ClientActionDeliveryPanel({item,userId,onSubmitted,deliveries,focusDelivery=false}:{
 item:ClientAssignment;userId:string;onSubmitted:(id:string,status:string)=>void;deliveries:ClientActionDetails["deliveries"];focusDelivery?:boolean;
}){
 const [url,setUrl]=useState("");
 const [note,setNote]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const pending=useRef(false);
 const draft=useRef<{url:string;note:string;key:string}|null>(null);
 const form=useRef<HTMLFormElement>(null);
 const video=item.actionType==="record_video";
 const material=video||item.actionType==="send_material";
 const information=item.actionType==="provide_information";
 const review=item.actionType==="review_material";
 const showForm=canDeliverClientAction(item.status);
 useEffect(()=>{
  if(focusDelivery)form.current?.querySelector<HTMLElement>("input,textarea")?.focus();
 },[focusDelivery]);

 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(pending.current||!showForm)return;
  const link=url.trim(),response=note.trim();
  if(video&&!validGoogleDriveUrl(link)){setError("Cole um link válido do Google Drive.");return;}
  if(!video&&(material||link)&&!safeClientActionSupportUrl(link)){setError("Informe um link HTTPS válido.");return;}
  if(information&&!response){setError("Preencha sua resposta.");return;}
  if(!material&&!information&&!confirmed){setError("Confirme que realizou a responsabilidade.");return;}
  const current=draft.current?.url===link&&draft.current.note===response?draft.current:{
   url:link,note:response,key:"client-action-delivery:"+crypto.randomUUID()
  };
  draft.current=current;
  pending.current=true;setBusy(true);setError("");
  try{
   const {data,error}=await supabase.auth.getUser();
   if(error||data.user?.id!==userId)throw Error("Sessão expirada.");
   const result=await request<{submission:{id:string;status:string;replayed:boolean}}>("/api/workflow/client-actions/submit","POST",{
    assignmentId:item.id,driveUrl:video?link:null,note:response,
    ...(!video&&link?{linkUrl:link}:{}),
    requestKey:current.key,expectedAuthorUserId:userId
   });
   const identity=await supabase.auth.getUser();
   if(identity.error||identity.data.user?.id!==userId)throw Error("A sessão mudou.");
   if(!result.submission?.id)throw Error("A entrega ainda não foi confirmada.");
   draft.current=null;
   setUrl("");setNote("");setConfirmed(false);
   onSubmitted(item.id,result.submission.status);
  }catch(error){setError(error instanceof Error?error.message:"Não foi possível registrar sua entrega.");}
  finally{pending.current=false;setBusy(false);}
 }

 return <section data-ui3-client-actions aria-label="Minha entrega" className="space-y-3 rounded-xl border border-[#E3E6ED] p-4">
  <h3 className="text-sm font-semibold">Minha entrega</h3>
  {(item.status==="submitted"||item.status==="in_review")&&<p role="status" className="rounded-md bg-[#FFF8EC] p-3 text-sm text-[#7A4C10]">Sua parte foi registrada. A equipe da Rotevo fará a validação.</p>}
  {item.status==="validated"&&<p role="status" className="rounded-md bg-[#F0FBF3] p-3 text-sm text-[#176F40]">A equipe da Rotevo validou sua entrega.</p>}
  {item.status==="correction_requested"&&<p className="rounded-md bg-[#FFF2E6] p-3 text-sm text-[#87521F]">A equipe solicitou ajustes. Consulte as orientações da última entrega e envie a nova versão.</p>}
  {deliveries.length>0&&<ClientActionDeliveries deliveries={deliveries}/>}
  {showForm&&<form ref={form} onSubmit={submit} className="space-y-3">
   {!material&&<label className="block text-sm font-medium">{information?"Resposta":review?"Parecer ou observação (opcional)":"Informações ou observação (opcional)"}
    <textarea className={field} rows={3} maxLength={4000} required={information} value={note} onChange={e=>setNote(e.target.value)}/>
   </label>}
   <label className="block text-sm font-medium">{video?"Link do arquivo no Google Drive":material?"Link do material":"Link complementar (opcional)"}
    <input type="url" required={material} maxLength={2048} value={url} onChange={e=>setUrl(e.target.value)} placeholder={video?"https://drive.google.com/file/d/...":undefined} className={field}/>
   </label>
   {video&&<p className="text-xs text-[#697386]">Conceda à equipe da Rotevo acesso para visualizar o material no Drive.</p>}
   {material&&<label className="block text-sm font-medium">Observação (opcional)
    <textarea className={field} rows={2} maxLength={4000} value={note} onChange={e=>setNote(e.target.value)}/>
   </label>}
   {!material&&!information&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
    {review?"Confirmo que revisei o material.":"Confirmo que concluí esta responsabilidade."}
   </label>}
   {error&&<p role="alert" className="text-sm text-[#9C3340]">{error}</p>}
   <button type="submit" disabled={busy} className="rounded-lg bg-[#6C5CE7] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
    {busy?"Registrando…":item.status==="correction_requested"?"Enviar nova entrega":"Marcar como feito"}
   </button>
  </form>}
 </section>;
}
