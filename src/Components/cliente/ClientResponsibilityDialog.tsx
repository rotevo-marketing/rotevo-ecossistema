"use client";

import {useRef,useState,type ReactNode} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {TaskAvatar} from "@/Components/admin/TaskGridCells";
import DialogFocus from "@/Components/ui/DialogFocus";
import {ClientActionJourney,SubtaskDetailFields,useClientActionDetails,type JourneyTab} from "@/Components/shared/ClientActionJourney";
import ClientActionDeliveryPanel,{ClientActionStatusControl,type ClientAssignment} from "./ClientActionDeliveryPanel";
import ClientActionInstructions from "./ClientActionInstructions";
import {TaskPriorityCell} from "@/Components/shared/TaskCenterCells";
import {canDeliverClientAction,isClientActionOverdue} from "@/lib/workflow/clientActionsContract";

export default function ClientResponsibilityDialog({item,title,owner,avatar,userId,focusDelivery,onClose,onStatus,sharedChecklist}:{
 item:ClientAssignment;title:string;owner:string;avatar?:string;userId:string;focusDelivery:boolean;
 onClose:()=>void;onStatus:(id:string,status:string)=>void;sharedChecklist?:ReactNode;
}){
 const {details,error,refresh}=useClientActionDetails(item.projectId,item.id,userId);
 const current={...item,status:details?.status??item.status};
 const priority=details?details.priority:item.priority;
 const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const [mobileTab,setMobileTab]=useState<JourneyTab>("details");
 const delivery=useRef<HTMLDivElement>(null);
 const openDelivery=()=>{
  setMobileTab("details");
  window.requestAnimationFrame(()=>delivery.current?.querySelector<HTMLElement>("input,textarea")?.focus());
 };
 return <div className="fixed inset-0 z-[130] flex items-center justify-center p-2 sm:p-5">
  <button type="button" aria-label="Fechar detalhes" tabIndex={-1} className="absolute inset-0 bg-[#090D1C]/60" onClick={onClose}/>
  <section role="dialog" aria-modal="true" aria-label={"Detalhes da tarefa "+title} className="rv-ds-dialog rv-work-dialog rv-work-responsibility relative flex h-[min(94dvh,880px)] w-full max-w-[1260px] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E3E6ED] bg-white text-[#293144] shadow-2xl">
   <DialogFocus onClose={onClose}/>
   <header className="rv-work-responsibility-heading shrink-0 border-b border-[#E3E7F0] p-4 sm:px-6">
    <div className="flex items-start justify-between gap-3">
     <div className="min-w-0">
      <h2 className="break-words text-xl font-semibold leading-tight sm:text-2xl">{title}</h2>
      {item.relatedContentTitle&&<p className="mt-1 break-words text-sm text-[#525B70]">{item.relatedContentTitle}</p>}
     </div>
     <button type="button" aria-label="Fechar" onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E3E7F0]"><RotevoTablerIcon name="x" size={18}/></button>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#525B70]">
     <span className="inline-flex items-center gap-2"><RotevoTablerIcon name="folder" size={15}/>{item.projectTitle}</span>
     <span className="inline-flex items-center gap-2"><TaskAvatar name={owner} src={avatar} size={24}/>{owner}</span>
     <span className="inline-flex items-center gap-2"><RotevoTablerIcon name="calendar-week" size={15}/>{item.dueDate?item.dueDate.split("-").reverse().join("/"):"Sem prazo"}</span>
     <TaskPriorityCell value={priority} compact/>
     {isClientActionOverdue(current.status,item.dueDate,day)&&<span className="inline-flex items-center gap-1 font-semibold text-[#9C3340]"><RotevoTablerIcon name="alert-circle" size={15}/> Prazo vencido</span>}
     <ClientActionStatusControl item={current} userId={userId} onDone={openDelivery} onStatus={onStatus} compact/>
    </div>
   </header>
   <ClientActionJourney projectId={item.projectId} assignmentId={item.id} status={current.status} activity={details?.history} error={error} mobileTab={mobileTab} onMobileTabChange={setMobileTab}>
    <ClientActionInstructions value={item.instructions}/>
    {details?.subtask&&<SubtaskDetailFields subtask={details.subtask} projectId={item.projectId} assignmentId={item.id} userId={userId} editable={canDeliverClientAction(current.status)} onSaved={refresh}/>}
    {sharedChecklist}
    <div ref={delivery}>
     <ClientActionDeliveryPanel item={current} userId={userId} onSubmitted={onStatus} deliveries={details?.deliveries??[]} focusDelivery={focusDelivery}/>
     {error&&<p role="alert" className="mt-2 text-sm text-[#9C3340]">{error}</p>}
    </div>
   </ClientActionJourney>
  </section>
 </div>;
}
