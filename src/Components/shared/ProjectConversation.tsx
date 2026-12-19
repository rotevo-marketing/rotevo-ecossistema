"use client";
import {consumeConversationFocus} from "./UnreadConversations";
import {announceOperationalChange,usePortalRefresh} from "@/hooks/usePortalRefresh";


import {useCallback,useEffect,useId,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {RequestError,request} from "@/lib/operations/api";
import {TaskAvatar} from "@/Components/admin/TaskGridCells";

type Message={id:string;author_role:"client"|"staff"|"strategist";author_name:string;author_avatar_url:string|null;content_version?:string|null;body:string;created_at:string};
type Response={messages:Message[];nextCursor:string|null};
export type SharedDecisionComposer={body:string;disabled:boolean;onBusy:(busy:boolean)=>void;clear:()=>void};
type Approval={phase:"idea"|"final";version:string;onDecision:(decision:"approved"|"changes_requested",comment:string|null)=>void};

const messageDay=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",day:"numeric",month:"long",year:"numeric"});
const messageTime=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"});

function ConversationPanel({projectId,resourceType,resourceId,readOnly=false,approval,contentDetails=false,renderLegacyActions}:{
 projectId:string;resourceType:"task"|"content"|"assignment";resourceId:string;readOnly?:boolean;approval?:Approval;contentDetails?:boolean;renderLegacyActions?:(composer:SharedDecisionComposer)=>React.ReactNode;
}){
 const messageId=useId();
 const feedRef=useRef<HTMLElement>(null);
 const acknowledged=useRef(new Set<string>());
 useEffect(()=>{if(!consumeConversationFocus(projectId,resourceType,resourceId))return;const root=feedRef.current;const layout=root?.closest(".rv-record-layout,.rv-ds-journey");if(!layout)return;const buttons=Array.from(layout.querySelectorAll<HTMLButtonElement>("nav button"));const target=buttons.find(button=>["Colaboração","Conversa"].includes(button.textContent?.trim()??"")&&button.getClientRects().length>0);target?.click();const side=Array.from(layout.querySelectorAll<HTMLButtonElement>(".rv-record-collaboration-header button,.rv-journey-views button")).find(button=>button.textContent?.trim()==="Conversa"&&button.getClientRects().length>0);side?.click();},[projectId,resourceType,resourceId]);
 const [messages,setMessages]=useState<Message[]>([]);
 const [body,setBody]=useState("");
 const [selectedMentions,setSelectedMentions]=useState<{user_id:string;display_name:string}[]>([]);
 const [mentionOpen,setMentionOpen]=useState(false);
 const [mentionError,setMentionError]=useState("");
 const [candidates,setCandidates]=useState<{user_id:string;display_name:string}[]>([]);
 const [mentionBusy,setMentionBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [olderLoading,setOlderLoading]=useState(false);
 const [nextCursor,setNextCursor]=useState<string|null>(null);
 const [error,setError]=useState("");
 const [approvalDone,setApprovalDone]=useState<"approved"|"changes_requested"|null>(null);
 const [adjustCategory,setAdjustCategory]=useState("");
 const pendingDecision=useRef(false);
 const [conflict,setConflict]=useState<{version:string;message:string}|null>(null);
 const decisionConflict=conflict&&conflict.version===approval?.version?conflict.message:null;
 const [legacyBusy,setLegacyBusy]=useState(false);
 const pendingSend=useRef(false);
 const messageRequest=useRef<{body:string;key:string}|null>(null);
 const readRevision=useRef(0);
 const mountedAuthor=useRef<string|null>(null);
 useEffect(()=>{let active=true;mountedAuthor.current=null;void supabase.auth.getUser().then(({data})=>{if(active)mountedAuthor.current=data.user?.id??null;}).catch(()=>{if(active)mountedAuthor.current=null;});return()=>{active=false;mountedAuthor.current=null;};},[projectId,resourceId,resourceType]);
 const path="/api/collaboration/messages?"+new URLSearchParams({projectId,resourceType,resourceId});
 const reload=useCallback(async()=>{
  const revision=++readRevision.current;
  try{const response=await request<Response>(path);if(revision!==readRevision.current)return;setMessages(current=>{const latest=new Set(response.messages.map(m=>m.id));const older=response.nextCursor?current.filter(m=>!latest.has(m.id)&&m.created_at<(response.messages[0]?.created_at??"")):[];return [...older,...response.messages];});setNextCursor(current=>current??response.nextCursor);setError("");}
  catch(e){if(revision===readRevision.current)setError(e instanceof Error?e.message:"Não foi possível carregar a conversa.");}
  finally{if(revision===readRevision.current)setLoading(false);}
 },[path]);
 const acknowledgementRetry=useRef({failures:0,nextAt:0,terminal:false});
 useEffect(()=>{
  if(process.env.NEXT_PUBLIC_ROTEVO_NOTIFICATIONS_ENABLED!=="true"||!messages.length)return;
  let active=true,busy=false;
  const visible=new Set<string>();
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    const id=(entry.target as HTMLElement).dataset.messageId;
    if(!id)continue;
    if(entry.isIntersecting&&entry.intersectionRatio>=0.5)visible.add(id);
    else visible.delete(id);
   }
  },{threshold:0.5});
  feedRef.current?.querySelectorAll("[data-message-id]").forEach(node=>observer.observe(node));
  const timer=window.setInterval(async()=>{
   const retry=acknowledgementRetry.current;
   if(!active||busy||retry.terminal||Date.now()<retry.nextAt||document.visibilityState!=="visible")return;
   const ids=[...visible].filter(id=>!acknowledged.current.has(id)).slice(0,100);
   if(!ids.length)return;
   busy=true;
   try{
    const {data,error}=await supabase.auth.getUser();
    if(!active)return;
    if(error)throw error;
    if(!mountedAuthor.current||data.user?.id!==mountedAuthor.current){retry.terminal=true;return;}
    await request("/api/workflow/notifications","PATCH",{kind:"conversation",projectId,resourceType,resourceId,messageIds:ids,expectedAuthorUserId:mountedAuthor.current});
    if(active)ids.forEach(id=>acknowledged.current.add(id));
    retry.failures=0;
    retry.nextAt=0;
   }catch(error){
    const status=error instanceof RequestError?error.status:null;
    if(status!==null&&[400,401,403,404,409].includes(status))retry.terminal=true;
    else{
     retry.failures=Math.min(retry.failures+1,6);
     retry.nextAt=Date.now()+Math.min(60000,1500*2**retry.failures);
    }
   }finally{busy=false;}
  },1500);
  return()=>{active=false;observer.disconnect();window.clearInterval(timer);};
 },[messages,projectId,resourceType,resourceId]);
 const invalidateReads=useCallback(()=>{readRevision.current++;},[]);
 useEffect(()=>{const timer=window.setTimeout(()=>void reload(),0);return()=>{window.clearTimeout(timer);invalidateReads();};},[reload,invalidateReads]);
 usePortalRefresh(reload);
 async function loadMentions(){
  if(mentionBusy)return;setMentionOpen(true);setMentionBusy(true);setMentionError("");setCandidates([]);
  try{const expected=mountedAuthor.current;const result=await request<{candidates:{user_id:string;display_name:string}[];userId:string}>(path+"&mentions=true");const {data}=await supabase.auth.getUser();if(!expected||data.user?.id!==expected||result.userId!==expected)throw Error("Sessão alterada.");setCandidates(result.candidates);}catch{setMentionError("Não foi possível consultar participantes.");}finally{setMentionBusy(false);}
 }
 async function loadOlder(){
  if(!nextCursor||olderLoading)return;
  setOlderLoading(true);setError("");
  try{
   const response=await request<Response>(path+"&cursor="+encodeURIComponent(nextCursor));
   setMessages(current=>{
    const known=new Set(current.map(message=>message.id));
    return [...response.messages.filter(message=>!known.has(message.id)),...current];
   });
   setNextCursor(response.nextCursor);
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível carregar mensagens anteriores.");}
  finally{setOlderLoading(false);}
 }
 async function send(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(!body.trim()||loading||saving||legacyBusy||pendingSend.current||pendingDecision.current||readOnly)return;
  pendingSend.current=true;
  setSaving(true);setError("");
  try{
   const {data:actor,error:identityError}=await supabase.auth.getUser();
   const expectedAuthorUserId=mountedAuthor.current;
   if(identityError||!expectedAuthorUserId||actor.user?.id!==expectedAuthorUserId)throw Error("A conta mudou. Reabra o painel antes de enviar.");
   const message=(body.trim()+" "+selectedMentions.map(p=>"@"+p.display_name+"@{"+p.user_id+"}").join(" ")).trim();
   if(message.length>3000)throw Error("Mensagem e menções excedem o limite.");
   const previous=messageRequest.current;
   const key=previous?.body===message?previous.key:crypto.randomUUID();
   if(resourceType==="assignment")messageRequest.current={body:message,key};
   await request("/api/collaboration/messages","POST",{projectId,resourceType,resourceId,body:message,expectedAuthorUserId,
    ...(resourceType==="assignment"?{requestKey:key}:{})});
   messageRequest.current=null;
   setBody("");setSelectedMentions([]);await reload();
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível enviar a mensagem. Seu texto foi preservado.");}
  finally{pendingSend.current=false;setSaving(false);}
 }
 async function decide(decision:"approved"|"changes_requested"){
  if(!approval||!!decisionConflict||loading||saving||pendingSend.current||pendingDecision.current||approvalDone||readOnly)return;
  if(decision==="changes_requested"&&body.trim().length<3){setError("Descreva o ajuste na conversa com pelo menos 3 caracteres.");return;}
  const comment=decision==="changes_requested"?(adjustCategory?"["+adjustCategory+"] ":"")+body.trim():null;
  pendingDecision.current=true;
  setSaving(true);setError("");
  try{
   const {data:actor,error:authError}=await supabase.auth.getUser();
   if(authError||!mountedAuthor.current||actor.user?.id!==mountedAuthor.current)throw Error("A conta ativa mudou. Reabra a conversa para continuar.");
   await request("/api/workflow/editorial/decision","POST",{
    projectId,contentId:resourceId,contentVersion:approval.version,phase:approval.phase,
    decision,adjustmentBody:comment,
    expectedAuthorUserId:mountedAuthor.current
   });
   setApprovalDone(decision);
   if(decision==="changes_requested"){setBody("");setSelectedMentions([]);}
   approval.onDecision(decision,comment);
   void reload();
  }catch(e){
   if(e instanceof RequestError&&e.status===409){
    setConflict({version:approval.version,message:e.message});
    announceOperationalChange();
   }
   else setError(e instanceof Error?e.message:"Não foi possível registrar a decisão.");
  }
  finally{pendingDecision.current=false;setSaving(false);}
 }
 return <section ref={feedRef} aria-label="Conversa sobre este item" className="rv-ds-conversation rv-work-conversation rounded-xl border border-[#E3E7F0] p-4">
  {!contentDetails&&<><h3 className="text-sm font-bold">Conversa sobre este item</h3>
  <p className="mt-1 text-xs text-[#697386]">Mensagens separadas das decisões de aprovação.</p></>}
  {loading?<p role="status" className="mt-3 text-sm">Carregando mensagens...</p>:
   <div className="rv-work-message-feed mt-3">{messages.length>0&&<p className="rv-work-muted mb-1">{messages.length} {messages.length===1?"mensagem exibida":"mensagens exibidas"}</p>}{nextCursor&&<button type="button" disabled={olderLoading} onClick={()=>void loadOlder()} className="mb-3 rounded-lg border border-[#CFD4DF] px-3 py-2 text-xs font-semibold disabled:opacity-50">{olderLoading?"Carregando...":"Carregar mensagens anteriores"}</button>}<ol aria-live="polite" className="max-h-64 space-y-3 overflow-y-auto">
    {messages.map((message,index)=>{
     const day=messageDay.format(new Date(message.created_at));
     const previous=messages[index-1];
     return <li key={message.id} data-message-id={message.id} className="rv-work-message">
     {(!previous||messageDay.format(new Date(previous.created_at))!==day)&&<p className="rv-work-message-day"><time dateTime={message.created_at}>{day}</time></p>}
     <div className="flex items-start gap-2.5 py-2">
     <TaskAvatar name={message.author_name} src={message.author_avatar_url} size={30}/>
     <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
       <span className="text-xs font-semibold text-[#293144]">{message.author_name}</span>
       <time dateTime={message.created_at} className="text-[11px] font-normal text-[#606D82]">{messageTime.format(new Date(message.created_at))}</time>
       {message.content_version&&<span className="text-[11px] font-normal text-[#606D82]">Versão {message.content_version}</span>}
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#344056]">{message.body.replace(/@\{[0-9a-f-]{36}\}/gi,"")}</p>
     </div>
    </div></li>;})}
    {!messages.length&&<li className="text-xs text-[#697386]">Nenhuma mensagem registrada.</li>}
   </ol></div>}
  {error&&<div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p role="alert" className="text-xs text-red-700">{error}</p><button type="button" onClick={()=>{setLoading(true);void reload();}} className="rounded-lg border border-[#CFD4DF] px-3 py-2 text-xs font-semibold">Tentar novamente</button></div>}
  {!readOnly&&<form className="rv-work-message-composer mt-4 space-y-2" onSubmit={send}>
   <div className="flex items-center gap-2"><button type="button" disabled={saving||legacyBusy} aria-expanded={mentionOpen} onClick={()=>mentionOpen?setMentionOpen(false):void loadMentions()} className="rounded border px-2 py-1 text-xs font-medium">@ Mencionar</button></div>
   {mentionOpen&&<div className="max-h-40 overflow-y-auto rounded border p-2">{mentionBusy?<p role="status" className="text-xs">Consultando participantes...</p>:mentionError?<p role="alert" className="text-xs">{mentionError}</p>:candidates.length?candidates.map(person=><button key={person.user_id} type="button" className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-[#E6F0FC]" onClick={()=>{setSelectedMentions(current=>current.some(p=>p.user_id===person.user_id)||current.length>=10?current:[...current,person]);setMentionOpen(false);}}>{person.display_name}</button>):<p className="text-xs">Nenhum destinatário autorizado para esta conversa.</p>}</div>}
   {selectedMentions.length>0&&<div className="flex flex-wrap gap-1">{selectedMentions.map(person=><button key={person.user_id} type="button" disabled={saving} onClick={()=>setSelectedMentions(current=>current.filter(p=>p.user_id!==person.user_id))} className="rounded bg-[#E6F0FC] px-2 py-1 text-xs text-[#0058B5]" aria-label={"Remover menção a "+person.display_name}>@{person.display_name} ×</button>)}</div>}
   <label htmlFor={messageId} className="block text-xs font-semibold">Nova mensagem</label>
   <textarea id={messageId} value={body} maxLength={3000} rows={3} disabled={saving||legacyBusy} onChange={event=>setBody(event.target.value)}
    className="w-full rounded-lg border border-[#CFD4DF] p-3 text-sm focus-visible:outline-2 focus-visible:outline-[#0073EA]" />
   <div className="flex flex-wrap justify-end gap-2">
    <button type="submit" disabled={saving||legacyBusy||!body.trim()||loading}
     className="rounded-lg border border-[#D8DCE5] bg-white px-4 py-2 text-xs font-semibold text-[#344056] disabled:opacity-50">Enviar mensagem</button>

   </div>
  </form>}
  {!readOnly&&((approval&&!approvalDone)||renderLegacyActions)&&<section className="rv-work-decision" aria-label="Decisão editorial">
   <h4>Decisão editorial</h4>
   {decisionConflict&&<p role="status">{decisionConflict} Reabra o conteúdo para conferir o estado atual.</p>}
   <div className="flex flex-wrap gap-2">
    {!contentDetails&&approval&&!approvalDone&&<label className="w-full text-[11px] font-medium text-[#425066]">Tipo de ajuste (opcional)<select value={adjustCategory} onChange={e=>setAdjustCategory(e.target.value)} className="mt-1 block w-full rounded-lg border border-[#D8DCE5] bg-white px-2 py-2 text-xs"><option value="">Não classificado</option><option value="Estratégia/conteúdo">Estratégia/conteúdo</option><option value="Criação/mídia">Criação/mídia</option><option value="Data/horário">Data/horário</option><option value="Outro">Outro</option></select></label>}
    {!contentDetails&&approval&&!approvalDone&&<button type="button" disabled={saving||loading||!!decisionConflict||body.trim().length<3} onClick={()=>void decide("changes_requested")}
     className="rounded-lg border border-[#D8DCE5] bg-white px-3 py-2 text-xs font-semibold text-[#344056] disabled:opacity-50">Solicitar ajuste</button>}
    {approval&&!approvalDone&&<button type="button" disabled={saving||loading||!!decisionConflict} onClick={()=>void decide("approved")}
     className="rv-ds-action inline-flex items-center gap-1 rounded-lg bg-[#0073EA] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
     <RotevoTablerIcon name="check" size={16} stroke={1.7}/> {approval.phase==="idea"?"Aprovar ideia":"Aprovar conteúdo"}
    </button>}
    {renderLegacyActions?.({body,disabled:saving||loading,onBusy:setLegacyBusy,clear:()=>{setBody("");setSelectedMentions([]);}})}
   </div>
  </section>}
  {approvalDone&&<p role="status" className="text-xs text-[#126837]">{approvalDone==="changes_requested"?"Solicitação de ajustes registrada.":"Aprovação registrada."}</p>}
 </section>;
}

export default function ProjectConversation(props:Parameters<typeof ConversationPanel>[0]){return <ConversationPanel key={props.projectId+":"+props.resourceType+":"+props.resourceId} {...props}/>;}
