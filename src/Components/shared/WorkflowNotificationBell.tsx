"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {usePortalRefresh} from "@/hooks/usePortalRefresh";
import {RequestError,request} from "@/lib/operations/api";
import {supabase} from "@/lib/supabase";
import {requestConversationFocus} from "./UnreadConversations";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";

type Notice={
 author_name?:string|null;author_avatar_url?:string|null;
 notification_id:string;event_id:string;project_id:string;project_title:string;
 resource_id:string;resource_version:string|null;event_type:string;
 event_phase:string|null;is_mention?:boolean;is_assigned_to_me?:boolean;action_id?:string|null;occurred_at:string;read_at:string|null;
};
type Result={notifications:Notice[];unreadCount:number};
const label=(n:Notice)=>{
 if(n.is_mention||n.event_type==="mention")return "Você foi mencionado";
 if(n.event_type==="approval_requested")return n.event_phase==="idea"?"Ideia aguardando sua aprovação":"Conteúdo aguardando sua aprovação";
 if(n.event_type==="approval_approved")return "Versão aprovada pelo cliente";
 if(n.event_type==="adjustments_requested")return "Cliente solicitou ajustes";
 if(n.event_type==="message_sent")return n.event_phase==="task"?"Nova mensagem em uma tarefa":"Nova mensagem na conversa";
 if(n.event_type==="assignment_changed")return "Atualização de atividade atribuída";
 if(n.event_type==="item_ready"&&n.resource_id.startsWith("cr-"))return "Cliente enviou uma nova solicitação";
 if(n.event_type==="item_ready")return "Cliente enviou uma entrega para revisão";
 if(n.event_type==="task_delivery_accepted")return "Entrega validada pela equipe";
 return "Atualização do projeto";
};

/** O planejamento só aparece quando ajuda a entender o aviso: prefixos genéricos ("Plano estratégico 2027 ·", "Estratégia 2026/2027") são removidos. */
const planningLabel=(title:string)=>{
 const rest=title.trim().replace(/^(plano estrat[eé]gico|estrat[eé]gia|planejamento)\b[^·\-–]*?\d{4}(\/\d{2,4})?\s*(?:[·\-–]\s*)?/i,"").trim();
 return rest;
};
const showProject=(title:string)=>planningLabel(title).length>0;
/** Foto do autor com iniciais enquanto a imagem carrega ou quando ela não está disponível. */
function NoticeAvatar({name,src}:{name:string;src?:string|null}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[src]);
 const initials=name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
 return <span aria-hidden="true" className="relative row-span-1 flex h-10 w-10 shrink-0 items-center justify-center self-center overflow-hidden rounded-full bg-[#D0E4FA] text-sm font-medium text-[#0058B5]">{!(src&&!failed)&&initials}{src&&!failed&&<img alt="" src={src} referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" onError={()=>setFailed(true)}/>}</span>;
}

/** Feature-gated workflow inbox; navigations are resolved by the authenticated parent. */
function NotificationInbox({userId,onOpenContent,onOpenTask,onOpenAssignedAction}:{userId:string;onOpenContent?:(projectId:string,resourceId:string)=>void;onOpenTask?:(projectId:string,taskId:string)=>void;onOpenAssignedAction?:(projectId:string,actionId:string)=>void}){
 const [open,setOpen]=useState(false);
 const [tab,setTab]=useState<"all"|"mentions"|"assigned">("all");
 const [search,setSearch]=useState("");
 const [onlyUnread,setOnlyUnread]=useState(false);
 const [more,setMore]=useState(false);
 const [pageBusy,setPageBusy]=useState(false);
 const query=useCallback(()=>new URLSearchParams({limit:"30",classification:"p04",search:search.trim().slice(0,200),filter:tab,unread:String(onlyUnread)}),[search,tab,onlyUnread]);
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{const node=dialog.current;if(!node)return;if(open&&!node.open)node.showModal();else if(!open&&node.open)node.close();},[open]);
 const [loading,setLoading]=useState(false);
 const [notices,setNotices]=useState<Notice[]>([]);
 const [unread,setUnread]=useState(0);
 const [availability,setAvailability]=useState<"loading"|"ready"|"forbidden"|"error">("loading");
 const [error,setError]=useState("");
 const identity=useRef(userId);
 const revision=useRef(0);
 const refresh=useCallback(async()=>{
  const expected=identity.current;
  const currentRevision=++revision.current;
  const isCurrent=()=>identity.current===expected&&revision.current===currentRevision;
  try{
  const {data:actor,error:authError}=await supabase.auth.getUser();
  if(!isCurrent())return;
  if(authError||!actor.user||actor.user.id!==expected){
   setNotices([]);setUnread(0);setOpen(false);setAvailability("forbidden");setError("Sessão expirada. Entre novamente.");return;
  }
   const list=await request<Result>("/api/workflow/notifications?"+query());
   if(!isCurrent())return;
   setNotices(list.notifications);setMore(list.notifications.length===30);setUnread(list.unreadCount);setAvailability("ready");
   setError("");
  }catch(cause){if(isCurrent()){const denied=cause instanceof RequestError&&cause.status===403;setAvailability(denied?"forbidden":"error");setNotices([]);setUnread(0);setError(denied?"Notificações não habilitadas para esta conta.":"Não foi possível atualizar as notificações. Tente novamente.");}}
 },[query]);
 async function loadMore(){const last=notices[notices.length-1];if(!last||pageBusy)return;const seq=revision.current;setPageBusy(true);try{const {data:actor,error:authError}=await supabase.auth.getUser();if(authError||actor.user?.id!==identity.current||seq!==revision.current)return;const q=query();q.set("includeCount","false");q.set("beforeAt",last.occurred_at);q.set("beforeId",last.event_id);const result=await request<Result>("/api/workflow/notifications?"+q);if(seq===revision.current){setNotices(prev=>[...prev,...result.notifications.filter(n=>!prev.some(p=>p.notification_id===n.notification_id))]);setMore(result.notifications.length===30);}}catch{setError("Não foi possível carregar mais notificações.");}finally{setPageBusy(false);}}
 useEffect(()=>{
  const timer=window.setTimeout(()=>void refresh(),0);
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||(session?.user&&session.user.id!==identity.current)){revision.current+=1;setNotices([]);setUnread(0);setOpen(false);setAvailability("forbidden");setError("Sessão alterada. Entre novamente.");}
  });
  return()=>{window.clearTimeout(timer);revision.current++;subscription.unsubscribe();};
 },[refresh]);
 async function read(n:Notice){
  if(n.read_at||loading)return;
  const expected=identity.current;
  const atStart=revision.current;
  setLoading(true);setError("");
  try{
   const {data:actor,error:authError}=await supabase.auth.getUser();
   if(authError||!actor.user||actor.user.id!==expected||revision.current!==atStart)throw Error("Sessão alterada.");
   await request("/api/workflow/notifications","PATCH",{notificationId:n.notification_id,expectedAuthorUserId:expected});
   if(identity.current===expected&&revision.current===atStart)await refresh();
  }catch(e){if(identity.current===expected)setError(e instanceof Error?e.message:"Não foi possível marcar como lida.");}
  finally{setLoading(false);}
 }
 usePortalRefresh(refresh,!!userId,60000);
 const filtered=notices;
 return <div className="relative">
  <button ref={trigger} type="button" title={error||"Notificações"} aria-label={availability==="error"?"Notificações indisponíveis":availability==="forbidden"?"Notificações não habilitadas":unread>0?"Notificações: "+unread+" não lidas":"Notificações"} aria-haspopup="dialog" aria-expanded={open}
   onClick={()=>{setOpen(v=>!v);if(!open)void refresh();}}
   className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#525B70] hover:bg-[#EDF5FF] focus-visible:outline-2 focus-visible:outline-[#0073EA]">
   <RotevoTablerIcon name="bell" size={19} stroke={1.65}/>
   {(availability==="error"||availability==="forbidden")&&<span aria-hidden="true" className="absolute -right-1 -top-1 rounded-full bg-[#A83E3E] px-1 text-[10px] text-white">!</span>}
   {unread>0&&<span aria-hidden="true" className="absolute -right-1 -top-1 rounded-full bg-[#D83A52] px-1 text-[10px] font-semibold leading-4 text-white">{unread>9?"9+":unread}</span>}
  </button>
  <dialog ref={dialog} aria-label="Central de notificações" onCancel={()=>setOpen(false)} onClose={()=>{setOpen(false);trigger.current?.focus();}} className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-[min(600px,100vw)] max-w-none border-l border-[#E3E7F0] bg-white p-4 shadow-xl backdrop:bg-[#090D1C]/25">
   <div className="flex items-center justify-between border-b border-[#EFF1F5] pb-2">
    <div><h3 className="text-2xl font-medium text-[#30394A]">Notificações</h3><p className="mt-1 text-xs text-[#5B6578]">Histórico de eventos. Para o que ainda exige ação, veja Aprovações na Visão geral.</p></div>
    <button type="button" onClick={()=>setOpen(false)} aria-label="Fechar" className="cursor-pointer px-2 py-1 text-xs text-[#697386]"><RotevoTablerIcon name="x" size={20}/></button>
   </div>
   <div role="group" aria-label="Tipos de notificações" className="my-3 flex flex-wrap gap-1">{([["all","Todas"],["mentions","Com menção"],["assigned","Atribuídas a mim"]] as const).map(([id,title])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} className={"border-b-2 px-3 py-2 text-sm "+(tab===id?"border-[#0073EA] text-[#0058B5] font-medium":"border-transparent text-[#525B70]")}>{title}</button>)}</div>
   <div className="flex flex-wrap items-center gap-2"><input type="search" aria-label="Pesquisar notificações" placeholder="Pesquisar..." value={search} onChange={e=>setSearch(e.target.value)} className="min-w-0 flex-1 rounded border px-2 py-2 text-sm"/><label className="flex items-center gap-1 text-xs"><input type="checkbox" role="switch" className="rv-aj-switch" checked={onlyUnread} onChange={e=>setOnlyUnread(e.target.checked)}/>Apenas não lidas</label></div>

   {error&&<p role="alert" className="mt-2 text-xs text-[#A83E3E]">{error}</p>}
   {availability==="loading"&&<p role="status" className="py-3 text-xs">Carregando notificações...</p>}
   {availability==="error"&&<button type="button" className="my-2 rounded border px-3 py-2 text-xs" onClick={()=>void refresh()}>Tentar novamente</button>}
   <ol className="max-h-[calc(100dvh-240px)] overflow-y-auto">
    {filtered.map(n=>{const destination=n.action_id?onOpenAssignedAction:n.event_phase==="task"?onOpenTask:onOpenContent;const canOpen=!!destination&&!!n.project_id&&!!(n.action_id||n.resource_id);
     const navigate=()=>{if(!canOpen)return;if(n.event_type==="message_sent"||n.is_mention)requestConversationFocus(n.project_id,n.action_id?"assignment":n.event_phase==="task"?"task":"content",n.action_id||n.resource_id);setOpen(false);if(n.action_id)onOpenAssignedAction?.(n.project_id,n.action_id);else if(n.event_phase==="task")onOpenTask?.(n.project_id,n.resource_id);else onOpenContent?.(n.project_id,n.resource_id);};
     return <li key={n.notification_id} className={"group relative mb-1 flex items-start gap-2 rounded "+(n.read_at?"bg-white":"bg-[#D7E9FC]")}>
      <button type="button" disabled={!canOpen} onClick={navigate} className="min-w-0 flex-1 p-3 text-left disabled:cursor-default focus-visible:outline-2 focus-visible:outline-[#0073EA]">
       <span className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
        {n.author_name?<><NoticeAvatar name={n.author_name} src={n.author_avatar_url}/><strong className="min-w-0 truncate text-sm font-semibold leading-5 text-[#323338]">{n.author_name}</strong></>:null}
        <span className={"min-w-0 text-sm leading-5 text-[#323338] "+(n.author_name?"col-start-2":"col-span-2")}>{label(n)}</span>
        {showProject(n.project_title)&&<span className={"min-w-0 truncate text-xs leading-4 text-[#676879] "+(n.author_name?"col-start-2":"col-span-2")}>{planningLabel(n.project_title)}</span>}
        <time dateTime={n.occurred_at} className={"text-xs leading-4 text-[#676879] "+(n.author_name?"col-start-2":"col-span-2")}>{new Date(n.occurred_at).toLocaleString("pt-BR")}</time>
       </span>
      </button>
      {!n.read_at&&<button type="button" disabled={loading} title="Marcar como lida" aria-label="Marcar como lida" onClick={()=>void read(n)} className="m-2 rounded p-2 text-[#0058B5] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#0073EA]"><RotevoTablerIcon name="check" size={17}/></button>}
     </li>;})}
   </ol>
   {more&&<button type="button" disabled={pageBusy} onClick={()=>void loadMore()} className="my-2 rounded border px-3 py-2 text-xs">{pageBusy?"Carregando...":"Carregar mais"}</button>}
   {!filtered.length&&!error&&availability==="ready"&&<p className="py-6 text-center text-xs text-[#697386]">Nenhuma notificação nesta seleção.</p>}

  </dialog>
 </div>;
}

/** A new authenticated identity gets a new inbox before any old response can render. */
export default function WorkflowNotificationBell(props:Parameters<typeof NotificationInbox>[0]){return <NotificationInbox key={props.userId} {...props}/>;}
