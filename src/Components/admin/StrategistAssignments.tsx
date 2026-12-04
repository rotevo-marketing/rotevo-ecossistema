"use client";

import {usePortalRefresh} from "@/hooks/usePortalRefresh";
import {useCallback,useEffect,useMemo,useState} from "react";
import {request} from "@/lib/operations/api";
import {supabase} from "@/lib/supabase";
import {ClientActionDeliveries,ClientActionJourney,SubtaskDetailFields,moveClientAction,useClientActionDetails} from "@/Components/shared/ClientActionJourney";
import ClientActionInstructions from "@/Components/cliente/ClientActionInstructions";
import DialogFocus from "@/Components/ui/DialogFocus";
import {assignmentLabels,assignmentStatusLabels} from "@/Components/cliente/ClientActionDeliveryPanel";
import ClientActionReviewPanel from "./ClientActionReviewPanel";
import {TaskPriorityCell,TaskStatusCell} from "@/Components/shared/TaskCenterCells";
import {type TaskPriority} from "@/lib/operations/taskPriority";
import {clientActionColor} from "@/lib/workflow/clientActionsContract";

type Project={id:string;title:string};
type Delivery={id:string;driveUrl:string;note:string;attempt:number;status:string;feedback?:string|null};
export type ProjectAssignment={
 id:string;projectId:string;resourceId:string;resourceType:"content"|"task";resourceVersion:string|null;
 clientUserId:string;responsible:string|null;actionType:string;instructions:string;dueDate:string|null;
 status:string;completedAt:string|null;deliveries:Delivery[];priority?:TaskPriority|null;subtask?:import("@/lib/workflow/clientActionsContract").SubtaskMetadata|null;
};
export async function setAssignmentPriority(item:ProjectAssignment,priority:TaskPriority,userId:string){
 const result=await request<{assignment:{id:string;priority:TaskPriority}}>("/api/workflow/client-actions","PATCH",{
  assignmentId:item.id,expectedPriority:item.priority??null,priority,expectedAuthorUserId:userId
 });
 return result.assignment;
}

export type AssignmentIntent="adjust"|"validate"|"cancel";

export function StrategistStatusCell({item,title,userId,onPatch,onOpen,compact=false}:{item:ProjectAssignment;title:string;userId?:string|null;
 onPatch:(id:string,patch:Partial<ProjectAssignment>)=>void;onOpen:(intent:AssignmentIntent)=>void;compact?:boolean;
}){
 const move=(next:"in_progress"|"in_review")=>async()=>{
  if(!userId)return;
  const result=await moveClientAction(item,next,userId);
  onPatch(item.id,{status:result.status});
 };
 const choices=[];
 if(userId&&item.status==="pending")choices.push({id:"start",label:"Em andamento",color:clientActionColor("in_progress",true),run:move("in_progress")});
 if(userId&&item.status==="submitted")choices.push({id:"review",label:"Em revisão",color:clientActionColor("in_review",true),run:move("in_review")});
 if(userId&&(item.status==="submitted"||item.status==="in_review")){
  choices.push({id:"adjust",label:"Solicitar ajustes…",color:clientActionColor("correction_requested",true),run:()=>onOpen("adjust")});
  choices.push({id:"validate",label:"Validar entrega…",color:clientActionColor("validated",true),run:()=>onOpen("validate")});
 }
 if(userId&&item.status!=="validated"&&item.status!=="cancelled")choices.push({id:"cancel",label:"Cancelar responsabilidade…",color:clientActionColor("cancelled",true),run:()=>onOpen("cancel")});
 return <TaskStatusCell label={"Situação de "+title} value={assignmentStatusLabels[item.status]??item.status} color={clientActionColor(item.status,true)} choices={choices} compact={compact}/>;
}

const noAssignments:ProjectAssignment[]=[];
export function useStrategistAssignments(projects:Project[],enabled:boolean){
 const ids=useMemo(()=>[...new Set(projects.map(p=>p.id))].sort().join("|"),[projects]);
 const [snapshot,setSnapshot]=useState<{ids:string;rows:ProjectAssignment[];error:string}|null>(null);
 const [revision,setRevision]=useState(0);
 const revalidate=useCallback(()=>setRevision(value=>value+1),[]);
 usePortalRefresh(revalidate,enabled&&!!ids,60000);
 useEffect(()=>{
  if(!enabled||!ids)return;
  let active=true,requestNumber=0,loadedUser="";
  const refresh=async()=>{
   const generation=++requestNumber;
   try{
    const {data,error}=await supabase.auth.getUser();
    if(error||!data.user)throw new Error("Sessão expirada.");
    const author=data.user.id;
    if(!active||generation!==requestNumber)return;
    if(loadedUser&&loadedUser!==author)setSnapshot(null);
    loadedUser=author;
    const results=await Promise.allSettled(ids.split("|").map(async projectId=>{
     const query=new URLSearchParams({projectId,expectedAuthorUserId:author});
     const response=await request<{assignments:ProjectAssignment[]}>("/api/workflow/client-actions/project?"+query);
     return response.assignments.filter(row=>row.projectId===projectId);
    }));
    if(!active||generation!==requestNumber)return;
    setSnapshot({ids,rows:results.flatMap(result=>result.status==="fulfilled"?result.value:[]),
     error:results.some(result=>result.status==="rejected")?"Algumas atribuições não puderam ser carregadas.":""});
   }catch{
    if(active&&generation===requestNumber)setSnapshot({ids,rows:[],error:"Não foi possível consultar as atribuições."});
   }
  };
  const auth=supabase.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||(event==="SIGNED_IN"&&loadedUser&&loadedUser!==session?.user.id))setSnapshot(null);
   if(event==="SIGNED_IN"||event==="SIGNED_OUT")requestNumber++;
   if(event==="SIGNED_IN")setTimeout(()=>{if(active)void refresh();},0);
  });
  void refresh();
  return()=>{active=false;auth.data.subscription.unsubscribe();};
 },[enabled,ids,revision]);
 return {
  rows:enabled&&snapshot?.ids===ids?snapshot.rows:noAssignments,
  error:enabled&&snapshot?.ids===ids?snapshot.error:"",
  loading:enabled&&!!ids&&snapshot?.ids!==ids,
  patch:(id:string,patch:Partial<ProjectAssignment>)=>{
   setSnapshot(prev=>prev?{...prev,rows:prev.rows.map(row=>row.id===id?{...row,...patch}:row)}:prev);
   revalidate();
  },
  refresh:revalidate
 };
}
export function StrategistAssignmentDetails({items,project,client,title,onClose,onReviewed,onOpenResource,initialId,intent}:{
 items:ProjectAssignment[];initialId?:string;intent?:AssignmentIntent;project:Project;client?:string;title:string;onClose:()=>void;onReviewed:()=>void;onOpenResource?:()=>void;
}){
 const [active,setActive]=useState(initialId??items[0]?.id);
 const item=items.find(row=>row.id===active)??items[0];
 if(!item)return null;
 return <div className="fixed inset-0 z-[130] flex items-center justify-center bg-[#090D1C]/60 p-2 sm:p-4">
  <section role="dialog" aria-modal="true" aria-label="Detalhes da atribuição" className="flex h-[min(94dvh,880px)] w-full max-w-[1260px] min-w-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-xl">
   <DialogFocus onClose={onClose}/>
   <header className="shrink-0 border-b border-[#E3E7F0] p-4 sm:px-6">
    <div className="flex justify-between gap-3">
     <div className="min-w-0">
      <h2 className="break-words text-xl font-semibold">{item.subtask?.title??assignmentLabels[item.actionType]??"Subtarefa"}</h2>
      {title&&title!==assignmentLabels[item.actionType]&&<p className="mt-1 break-words text-sm text-[#525B70]">{title}</p>}
     </div>
     <button type="button" onClick={onClose} className="self-start rounded-lg border px-3 py-2 text-sm">Fechar</button>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
     <span>{project.title} · {item.responsible??client??"Cliente"} · {item.dueDate?.split("-").reverse().join("/")??"Sem prazo"}</span>
     <TaskStatusCell label="Situação" value={assignmentStatusLabels[item.status]} color={clientActionColor(item.status,true)} compact/>
    </div>
    {items.length>1&&<label className="mt-2 block text-xs font-semibold">Responsabilidade
     <select className="ml-2 max-w-full rounded border p-1" value={item.id} onChange={event=>setActive(event.target.value)}>
      {items.map(row=><option key={row.id} value={row.id}>{row.subtask?.title??assignmentLabels[row.actionType]} · {row.responsible??"Cliente"} · {assignmentStatusLabels[row.status]}</option>)}
     </select>
    </label>}
   </header>
   <StrategistJourney key={item.id} item={item} project={project} onReviewed={onReviewed} onOpenResource={onOpenResource} intent={item.id===initialId?intent:undefined}/>
  </section>
 </div>;
}

function StrategistJourney({item,project,onReviewed,onOpenResource,intent}:{
 item:ProjectAssignment;project:Project;onReviewed:()=>void;onOpenResource?:()=>void;intent?:AssignmentIntent;
}){
 const {details,error}=useClientActionDetails(project.id,item.id);
 const status=details?.status??item.status;
 const [busy,setBusy]=useState(false);
 const [failure,setFailure]=useState("");
 const [confirmCancel,setConfirmCancel]=useState(intent==="cancel");
 async function changePriority(next:TaskPriority){
  if(busy)return;
  setBusy(true);setFailure("");
  try{
   const {data,error}=await supabase.auth.getUser();
   if(error||!data.user)throw Error("Sessão expirada.");
   await request("/api/workflow/client-actions","PATCH",{
    assignmentId:item.id,expectedPriority:item.priority??null,priority:next,expectedAuthorUserId:data.user.id
   });
   onReviewed();
  }catch(error){setFailure(error instanceof Error?error.message:"Falha ao alterar a prioridade.");}
  finally{setBusy(false);}
 }
 async function move(next:"in_progress"|"cancelled"){
  if(busy)return;
  setBusy(true);setFailure("");
  try{
   const {data,error}=await supabase.auth.getUser();
   if(error||!data.user)throw Error("Sessão expirada.");
   await moveClientAction({id:item.id,status},next,data.user.id);
   setConfirmCancel(false);
   onReviewed();
  }catch(error){setFailure(error instanceof Error?error.message:"Falha ao alterar a situação.");}
  finally{setBusy(false);}
 }
 return <ClientActionJourney projectId={project.id} assignmentId={item.id} status={status} activity={details?.history} error={error}>
  <TaskPriorityCell value={item.priority} label="Prioridade da responsabilidade" onChange={changePriority} disabled={busy} compact/>
  <ClientActionInstructions value={item.instructions}/>
  {details?.subtask&&<SubtaskDetailFields subtask={details.subtask} projectId={project.id} assignmentId={item.id}/> }
  {onOpenResource&&<button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={onOpenResource}>Abrir registro original</button>}
  {details&&<section className="space-y-2">
   <h3 className="text-sm font-semibold">Entregas do cliente</h3>
   {details.deliveries.length>0?<ClientActionDeliveries deliveries={details.deliveries}/>:<p className="text-sm text-[#697386]">Nenhuma entrega registrada.</p>}
  </section>}
  {(status==="submitted"||status==="in_review")&&<ClientActionReviewPanel projects={[project]} assignmentId={item.id} onReviewed={onReviewed} focusAction={intent==="cancel"?undefined:intent}/>}
  {status==="pending"&&<button type="button" disabled={busy} onClick={()=>void move("in_progress")} className="rounded-lg border px-3 py-2 text-sm">Marcar em andamento</button>}
  {status!=="validated"&&status!=="cancelled"&&<div className="flex flex-wrap gap-2">
   <button type="button" disabled={busy} onClick={()=>confirmCancel?void move("cancelled"):setConfirmCancel(true)} className="rounded-lg border px-3 py-2 text-sm text-[#9C3340]">{confirmCancel?"Confirmar cancelamento":"Cancelar responsabilidade"}</button>
   {confirmCancel&&<button type="button" onClick={()=>setConfirmCancel(false)} className="rounded-lg border px-3 py-2 text-sm">Voltar</button>}
  </div>}
  {failure&&<p role="alert" className="text-sm text-[#9C3340]">{failure}</p>}
 </ClientActionJourney>;
}
