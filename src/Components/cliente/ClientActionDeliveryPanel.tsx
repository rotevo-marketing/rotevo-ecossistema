"use client";
import {TaskStatusCell} from "@/Components/shared/TaskCenterCells";
import {usePortalRefresh,announceOperationalChange} from "@/hooks/usePortalRefresh";

import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";
import {request} from "@/lib/operations/api";
import {canDeliverClientAction,clientActionColor,clientJourneyLabels,safeClientActionSupportUrl,teamJourneyLabels,validGoogleDriveUrl,type ClientActionDetails} from "@/lib/workflow/clientActionsContract";
import {ClientActionDeliveries,moveClientAction} from "@/Components/shared/ClientActionJourney";

type Project={id:string;title:string};
import type {TaskPriority} from "@/lib/operations/taskPriority";
export type ClientAssignment={id:string;projectId:string;projectTitle:string;resourceType:"content"|"task";resourceId:string;resourceVersion:string|null;actionType:string;instructions:string;dueDate:string|null;status:string;priority?:TaskPriority|null;updatedAt?:string;completedAt?:string|null;relatedContentTitle?:string;subtask?:import("@/lib/workflow/clientActionsContract").SubtaskMetadata|null};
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
   if(generation!==revision.current)return;
   const uniqueProjects=[...new Map(projects.map(p=>[p.id,p])).values()];
   const results=await Promise.allSettled(uniqueProjects.map(async p=>{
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
 usePortalRefresh(refresh,!!userId&&projects.length>0,60000);
 return {items:snapshot.key===key?snapshot.items:emptyAssignments,loading:!!userId&&(loading||snapshot.key!==key),error:snapshot.key===key?error:"",
  markStatus:(id:string,status:string)=>{setSnapshot(current=>current.key===key?{...current,items:current.items.map(item=>item.id===id?{...item,status}:item)}:current);announceOperationalChange();}};
}

export const assignmentLabels:Record<string,string>={
 record_video:"Gravar vídeo",send_material:"Enviar material",provide_information:"Fornecer informações",
 review_material:"Revisar material",custom:"Atribuição"
};

// Existing strategist callers use this export.
export const assignmentStatusLabels=teamJourneyLabels;

export function ClientActionStatusControl({item,userId,onDone,onStatus,compact=false}:{item:ClientAssignment;userId:string;onDone:()=>void;onStatus:(id:string,status:string)=>void;compact?:boolean}){
 const choices=[];
 if(item.status==="pending")choices.push({id:"start",label:"Em andamento",color:clientActionColor("in_progress"),run:async()=>{
  const result=await moveClientAction(item,"in_progress",userId);
  onStatus(item.id,result.status);
 }});
 if(canDeliverClientAction(item.status))choices.push({id:"deliver",label:"Feito",color:clientActionColor("submitted"),run:onDone});
 return <TaskStatusCell label={"Situação: "+(assignmentLabels[item.actionType]??assignmentLabels.custom)}
  value={clientJourneyLabels[item.status]+(item.status==="correction_requested"?" · Ajustes solicitados":"")}
  color={clientActionColor(item.status)} choices={choices} compact={compact}/>;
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
   <button type="submit" disabled={busy} className="rounded-lg bg-[#0073EA] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
    {busy?"Registrando…":item.status==="correction_requested"?"Enviar nova entrega":"Marcar como feito"}
   </button>
  </form>}
 </section>;
}
