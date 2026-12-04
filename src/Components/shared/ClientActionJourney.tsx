"use client";

import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import {request} from "@/lib/operations/api";
import {supabase} from "@/lib/supabase";
import {usePortalRefresh} from "@/hooks/usePortalRefresh";
import {safeClientActionSupportUrl,type ClientActionDetails} from "@/lib/workflow/clientActionsContract";
import {taskPriorityFlag} from "@/lib/operations/taskPriority";
import ProjectConversation from "./ProjectConversation";

export const actionDateTime=(at:string)=>new Intl.DateTimeFormat("pt-BR",{
 dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"
}).format(new Date(at));

export async function moveClientAction(item:{id:string;status:string},status:"in_progress"|"in_review"|"cancelled",userId:string){
 const {data,error}=await supabase.auth.getUser();
 if(error||data.user?.id!==userId)throw Error("A conta mudou. Reabra a responsabilidade.");
 const result=await request<{assignment:{id:string;status:string;updatedAt?:string}}>("/api/workflow/client-actions","PATCH",{
  assignmentId:item.id,expectedStatus:item.status,status,expectedAuthorUserId:userId
 });
 return result.assignment;
}

export function useClientActionDetails(projectId:string,assignmentId:string,userId?:string){
 const key=[projectId,assignmentId,userId].join(":");
 const [snapshot,setSnapshot]=useState<{key:string;details?:ClientActionDetails;error?:string}>();
 const generation=useRef(0);
 const refresh=useCallback(async()=>{
  const current=++generation.current;
  try{
   const {data,error}=await supabase.auth.getUser();
   if(error||!data.user||(userId&&data.user.id!==userId))throw Error("Sessão expirada.");
   const author=data.user.id;
   const query=new URLSearchParams({projectId,assignmentId,expectedAuthorUserId:author});
   const result=await request<{details:ClientActionDetails}>("/api/workflow/client-actions?"+query);
   if(current===generation.current)setSnapshot({key,details:result.details});
  }catch(error){
   if(current===generation.current)setSnapshot({key,error:error instanceof Error?error.message:"Não foi possível consultar a responsabilidade."});
  }
 },[key,projectId,assignmentId,userId]);
 const clearReads=useCallback(()=>{generation.current++;},[]);
 useEffect(()=>{
  const timer=window.setTimeout(()=>void refresh(),0);
  const auth=supabase.auth.onAuthStateChange((event)=>{
   if(event==="SIGNED_OUT"){generation.current++;setSnapshot(undefined);}
  });
  return()=>{window.clearTimeout(timer);clearReads();auth.data.subscription.unsubscribe();};
 },[clearReads,refresh]);
 usePortalRefresh(refresh);
 return {details:snapshot?.key===key?snapshot.details:undefined,error:snapshot?.key===key?snapshot.error:undefined};
}

const eventLabels:Record<string,string>={
 created:"Responsabilidade criada",assigned:"Responsabilidade atribuída",started:"Execução iniciada",
 submitted:"Entrega registrada",resubmitted:"Nova entrega registrada",in_review:"Revisão iniciada",
 correction_requested:"Ajustes solicitados",validated:"Entrega validada",due_changed:"Prazo alterado",cancelled:"Responsabilidade cancelada"
};

export function ClientActionDeliveries({deliveries}:{deliveries:ClientActionDetails["deliveries"]}){
 return <ul className="space-y-2">{deliveries.map(delivery=><li key={delivery.id} className="space-y-2 rounded-lg border border-[#E3E7F0] p-3 text-sm">
  <p className="font-medium">Entrega {delivery.attempt} · <time dateTime={delivery.createdAt}>{actionDateTime(delivery.createdAt)}</time></p>
  {delivery.note&&<p className="whitespace-pre-wrap break-words">{delivery.note}</p>}
  {delivery.url&&safeClientActionSupportUrl(delivery.url)&&<a href={delivery.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0060B9] underline">Abrir material enviado</a>}
  {delivery.feedback&&<div className="space-y-1"><p className="font-semibold">Orientações da equipe</p><p className="whitespace-pre-wrap break-words">{delivery.feedback}</p></div>}
 </li>)}</ul>;
}

export type JourneyTab="details"|"conversation"|"activity";
export function ClientActionJourney({projectId,assignmentId,status,children,activity,error,mobileTab,onMobileTabChange}:{
 projectId:string;assignmentId:string;status:string;children:ReactNode;activity?:ClientActionDetails["history"];error?:string;
 mobileTab?:JourneyTab;onMobileTabChange?:(tab:JourneyTab)=>void;
}){
 const [mobileFallback,setMobileFallback]=useState<JourneyTab>("details");
 const mobile=mobileTab??mobileFallback;
 const [side,setSide]=useState<"conversation"|"activity">("conversation");
 const open=(tab:JourneyTab)=>{(onMobileTabChange??setMobileFallback)(tab);if(tab!=="details")setSide(tab);};
 const btn=(active:boolean)=>"inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-semibold "+(active?"bg-[#CCE5FF] text-[#0060B9]":"text-[#525B70]");
 return <div className="rv-ds-journey flex min-h-0 flex-1 flex-col">
  <nav aria-label="Seções da responsabilidade" className="flex flex-wrap gap-1 border-b border-[#E3E7F0] px-3 py-2 lg:hidden">
   <button type="button" className={btn(mobile==="details")} aria-pressed={mobile==="details"} onClick={()=>open("details")}>Detalhes</button>
   <button type="button" className={btn(mobile==="conversation")} aria-pressed={mobile==="conversation"} onClick={()=>open("conversation")}><RotevoTablerIcon name="messages" size={16}/>Conversa</button>
   <button type="button" className={btn(mobile==="activity")} aria-pressed={mobile==="activity"} onClick={()=>open("activity")}><RotevoTablerIcon name="history" size={16}/>Atividade</button>
  </nav>
  <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
   <div className={(mobile==="details"?"block":"hidden")+" rv-journey-details min-h-0 min-w-0 space-y-5 overflow-y-auto p-4 sm:p-5 lg:block"}>{children}</div>
   <aside className={(mobile==="details"?"hidden":"block")+" rv-journey-collaboration min-h-0 min-w-0 overflow-y-auto p-4 lg:block lg:border-l lg:border-[#E3E7F0]"}>
    <nav aria-label="Conversa e histórico" className="rv-journey-views mb-3 hidden gap-1 lg:flex">
     <button type="button" className={btn(side==="conversation")} aria-pressed={side==="conversation"} onClick={()=>setSide("conversation")}><RotevoTablerIcon name="messages" size={16}/>Conversa</button>
     <button type="button" className={btn(side==="activity")} aria-pressed={side==="activity"} onClick={()=>setSide("activity")}><RotevoTablerIcon name="history" size={16}/>Atividade</button>
    </nav>
    <div className={(mobile==="conversation"?"block":"hidden")+" "+(side==="conversation"?"lg:block":"lg:hidden")}>
     {process.env.NEXT_PUBLIC_ROTEVO_COLLABORATION_ENABLED==="true"?
      <ProjectConversation projectId={projectId} resourceType="assignment" resourceId={assignmentId} readOnly={status==="cancelled"} contentDetails/>:
      <p className="text-sm text-[#697386]">Conversa indisponível.</p>}
    </div>
    <div className={(mobile==="activity"?"block":"hidden")+" "+(side==="activity"?"lg:block":"lg:hidden")}>
     {error?<p role="alert" className="text-sm">{error}</p>:!activity?<p role="status" className="text-sm">Carregando atividade.</p>:
      <ol aria-label="Histórico de atividades" className="divide-y divide-[#E3E7F0]">{activity.map((event,index)=><li key={event.kind+":"+event.at+":"+index} className="py-3">
       <p className="text-sm font-semibold">{event.kind==="priority_changed"?"Prioridade alterada":eventLabels[event.kind]??event.kind}</p>
       {event.kind==="priority_changed"&&<p className="text-xs text-[#525B70]">{taskPriorityFlag(event.previousPriority)?.name??"Sem prioridade registrada"} → {taskPriorityFlag(event.priority)?.name}</p>}
       <p className="mt-1 break-words text-xs text-[#697386]">{event.author} · <time dateTime={event.at}>{actionDateTime(event.at)}</time></p>
      </li>)}</ol>}
    </div>
   </aside>
  </div>
 </div>;
}
