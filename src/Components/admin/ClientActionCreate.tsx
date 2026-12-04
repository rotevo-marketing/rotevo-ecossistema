"use client";

import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {taskPriorityFlags,type TaskPriority} from "@/lib/operations/taskPriority";
import {request} from "@/lib/operations/api";
import {supabase} from "@/lib/supabase";
import {announceOperationalChange} from "@/hooks/usePortalRefresh";
import {assignmentLabels,assignmentStatusLabels} from "@/Components/cliente/ClientActionDeliveryPanel";
import {
 clientActionIdentity,formatClientActionInstructions,matchingClientAction,safeClientActionSupportUrl,
 splitClientActionInstructions,validClientActionDate,type ClientActionType,type ClientResourceType,type PreparedClientAction,type SubtaskMetadata,
} from "@/lib/workflow/clientActionsContract";

type Recipient={id:string;full_name:string|null;email:string|null};
type SavedResource={id:string;version?:string};
type Receipt={id:string;status:string};
type Resource={
 clientId?:string;
 projectId:string;
 resourceId?:string;
 prepared?:PreparedClientAction;
 onPrepare?:(draft:PreparedClientAction|undefined)=>void;
 onSaveDraft?:(draft:PreparedClientAction,operation:"draft"|"assign")=>Promise<SavedResource|undefined>;
 sharingControl?:ReactNode;
 eligibilityReason?:string;
 sourceNeedsSave?:boolean;
 resourceType:ClientResourceType;
 resourceVersion?:string;
 eligible?:boolean;
 busy?:boolean;
 onBusyChange?:(busy:boolean)=>void;
 creationMode?:boolean;onCloseCreation?:()=>void;
};
const field="mt-1 block w-full rounded-lg border border-[#E3E7F0] px-3 py-2 text-sm";

export default function ClientActionCreate({clientId,projectId,resourceId,resourceType,resourceVersion,prepared,onPrepare,onSaveDraft,eligible=true,busy=false,onBusyChange,sharingControl,eligibilityReason,sourceNeedsSave,creationMode,onCloseCreation}:Resource){
 const initial=prepared?.projectId===projectId?prepared:undefined;
 const [localOpened,setOpened]=useState(false);
 const opened=creationMode??localOpened;
 const [accounts,setAccounts]=useState<Recipient[]>([]);
 const [actor,setActor]=useState("");
 const [recipient,setRecipient]=useState(initial?.clientUserId??"");
 const [action,setAction]=useState<ClientActionType>(initial?.actionType??"send_material");
 const [priority,setPriority]=useState<TaskPriority|undefined>(initial?initial.priority:"normal");
 const initialNote=splitClientActionInstructions(initial?.instructions??"");
 const [instructions,setInstructions]=useState(initialNote.instructions);
 const [reference,setReference]=useState(initialNote.reference);
 const [script,setScript]=useState(initialNote.script);
 const [date,setDate]=useState(initial?.dueDate??"");
 const [title,setTitle]=useState(initial?.subtask?.title??"");
 const [startDate,setStartDate]=useState(initial?.subtask?.startDate??"");
 const [checklist,setChecklist]=useState<SubtaskMetadata["checklist"]>(initial?.subtask?.checklist??[]);
 const subtask:SubtaskMetadata={title:title.trim(),startDate:startDate||null,checklist};
 const [loading,setLoading]=useState(false);
 const [phase,setPhase]=useState<"draft"|"source"|"assign"|null>(null);
 const saving=phase!==null;
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [existing,setExisting]=useState<{resource:string;items:unknown;verified:boolean}>();
 const [receipt,setReceipt]=useState<{identity:string;assignment:Receipt}>();
 const inFlight=useRef(false);
 const resourceKey=JSON.stringify([projectId,resourceId,resourceVersion??null]);

 useEffect(()=>{
  if(!opened||!clientId)return;
  const selectedClientId=clientId;
  let current=true;
  async function load(){
   setLoading(true);setError("");
   try{
    const {data}=await supabase.auth.getUser();
    if(!data.user)throw Error("Entre novamente para selecionar o destinatário.");
    const {users}=await request<{users:Recipient[]}>(
     "/api/admin/client-users?"+new URLSearchParams({clientId:selectedClientId,linkedOnly:"true"})
    );
    if(current){setAccounts(users);setActor(data.user.id);}
   }catch(cause){
    if(current)setError(cause instanceof Error?cause.message:"Não foi possível carregar as contas.");
   }finally{
    if(current)setLoading(false);
   }
  }
  void load();
  return()=>{current=false;};
 },[clientId,opened]);

 useEffect(()=>{
  if(!resourceId)return;
  let current=true;
  async function load(){
   try{
    const {data}=await supabase.auth.getUser();
    if(!data.user)return;
    const {assignments}=await request<{assignments:unknown}>("/api/workflow/client-actions/project?"+new URLSearchParams({
     projectId,expectedAuthorUserId:data.user.id,
    }));
    if(current)setExisting({resource:resourceKey,items:assignments,verified:true});
   }catch{
    if(current)setExisting({resource:resourceKey,items:[],verified:false});
   }
  }
  void load();
  return()=>{current=false;};
 },[projectId,resourceId,resourceKey,initial]);

 const isValid=!!actor&&accounts.some(account=>account.id===recipient)&&!!date&&instructions.trim().length>=3&&title.trim().length>=3;
 const note=formatClientActionInstructions({instructions,reference:reference.trim(),script:script.trim()});
 const target=(resource:SavedResource,note:string,userId=recipient,actionType=action,dueDate=date,metadata:SubtaskMetadata|undefined=subtask)=>({
  projectId,resourceType,resourceId:resource.id,resourceVersion:resource.version??null,
  clientUserId:userId,actionType,instructions:note,dueDate,subtask:metadata,
 });
 const currentTarget=resourceId?target({id:resourceId,version:resourceVersion},note):undefined;
 const existingItems=existing?.resource===resourceKey?existing.items:undefined;
 const assigned=currentTarget?(receipt?.identity===clientActionIdentity(currentTarget)?receipt.assignment:matchingClientAction(existingItems,currentTarget)):undefined;
 const savedTarget=resourceId&&initial?target({id:resourceId,version:resourceVersion},initial.instructions,initial.clientUserId,initial.actionType,initial.dueDate,initial.subtask??undefined):undefined;
 const savedAssignment=savedTarget?(receipt?.identity===clientActionIdentity(savedTarget)?receipt.assignment:matchingClientAction(existingItems,savedTarget)):undefined;

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const submitter=(event.nativeEvent as SubmitEvent).submitter;
  const draftOnly=onPrepare!==undefined||submitter?.getAttribute("value")==="draft";
  if(inFlight.current||busy||!isValid||(!draftOnly&&(!eligible||assigned)))return;
  if([reference.trim(),script.trim()].some(url=>url&&!safeClientActionSupportUrl(url))){
   setError("Informe endereços HTTPS válidos para a referência e o roteiro.");return;
  }
  if(startDate&&(!validClientActionDate(startDate)||startDate>date)){setError("A data de início deve ser anterior ou igual ao prazo.");return;}
  if(checklist.some(step=>!step.text.trim())){setError("Preencha todas as etapas do checklist.");return;}
  if(!validClientActionDate(date)){setError("Informe um prazo válido.");return;}
  if(note.length>4000){setError("Use até 4.000 caracteres somando instruções e links.");return;}
  const draft:PreparedClientAction={projectId,clientUserId:recipient,actionType:action,instructions:note,dueDate:date,requestKey:initial?.requestKey??crypto.randomUUID(),subtask,...(priority?{priority}:{})};
  setError("");setNotice("");
  if(onPrepare){onPrepare(draft);setOpened(false);onCloseCreation?.();return;}
  inFlight.current=true;setPhase(draftOnly?"draft":onSaveDraft&&sourceNeedsSave?"source":"assign");onBusyChange?.(true);
  let savedSource=false;
  try{
   let resource:SavedResource|undefined=resourceId?{id:resourceId,version:resourceVersion}:undefined;
   if(onSaveDraft){
    resource=await onSaveDraft(draft,draftOnly?"draft":"assign");
    if(!resource)return;
    if(draftOnly)setNotice("Rascunho salvo.");
    savedSource=!draftOnly&&sourceNeedsSave===true;
   }
   if(draftOnly||!resource)return;
   setPhase("assign");
   const payload={...target(resource,note),priority:priority??"normal"};
   const identity=clientActionIdentity(payload);
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identity));
   const key=Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,"0")).join("");
   const {assignment}=await request<{assignment:Receipt}>("/api/workflow/client-actions","POST",{
    ...payload,expectedAuthorUserId:actor,requestKey:"client-action:"+key,
   });
   if(assignment?.status==="cancelled")throw Error("Esta responsabilidade foi cancelada. Revise os dados antes de criar uma nova atribuição.");
   if(!assignment?.id||!assignment.status)throw Error("A atribuição não foi confirmada. Tente novamente.");
   setReceipt({identity,assignment});setNotice("Subtarefa salva para o cliente.");onCloseCreation?.();
   announceOperationalChange();
  }catch(cause){
   const message=cause instanceof Error?cause.message:"Não foi possível registrar a responsabilidade.";
   setError(savedSource?"Conteúdo salvo. A atribuição ainda precisa ser confirmada. "+message:message);
  }finally{inFlight.current=false;setPhase(null);onBusyChange?.(false);}
 }

 const released=assigned??(!opened?savedAssignment:undefined);
 const unverified=initial&&resourceId&&existing?.resource===resourceKey&&existing.verified===false;
 return <section className="mt-4 rounded-xl border border-[#E3E7F0] p-4" aria-label="Responsabilidade do cliente">
  {creationMode===undefined&&<h4 className="mb-2 text-sm font-semibold">Subtarefas do cliente</h4>}
  {sharingControl}
  {!clientId?<p className="text-sm">Selecione um projeto com cliente vinculado para preparar a subtarefa do cliente.</p>:creationMode===undefined?<button type="button" aria-expanded={opened} disabled={saving||busy}
   className="rounded-lg border border-[#E3E7F0] px-3 py-2 text-sm font-semibold"
   onClick={()=>{setOpened(value=>!value);setError("");}}>
   {opened?"Recolher atribuição":initial?"Abrir responsabilidade do cliente":"Adicionar subtarefa"}
  </button>:null}
  {creationMode===undefined&&<>{released?<p className="mt-2 text-sm">Responsabilidade atribuída · {assignmentStatusLabels[released.status]??released.status}</p>:
   initial?<p className="mt-2 text-sm">{onPrepare?"Preparação no formulário. Salve a tarefa para guardar os dados.":unverified?"Preparação salva. Situação da atribuição indisponível.":resourceId&&existing?.resource!==resourceKey?"Preparação salva. Consultando atribuição.":"Rascunho salvo."}</p>:
   <p className="mt-2 text-sm">Nenhuma responsabilidade preparada.</p>}</>}
  {onPrepare&&initial&&<button type="button" className="mt-2 text-xs underline" disabled={busy||saving} onClick={()=>{
   onPrepare(undefined);setRecipient("");setInstructions("");setReference("");setScript("");setDate("");setNotice("");
  }}>Remover preparação</button>}
  {notice&&<p role="status" className="mt-2 text-sm">{notice}</p>}
  {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  {opened&&(loading?<p role="status" className="mt-2 text-sm">Carregando contas vinculadas...</p>:
   <form className="mt-3 space-y-3" onSubmit={submit}>
    {actor&&accounts.length===0&&<p className="text-sm">Nenhuma conta de cliente elegível para este projeto.</p>}
    {accounts.length>0&&<fieldset disabled={saving||busy} className="space-y-3">
     <label className="block text-xs font-medium">Nome da subtarefa<input required minLength={3} maxLength={140} className={field} value={title} onChange={e=>setTitle(e.target.value)}/></label>
     <label className="block text-xs font-medium">Data de início<input type="date" className={field} value={startDate} onChange={e=>setStartDate(e.target.value)}/></label>
     <label className="block text-xs font-medium">Conta do cliente<select aria-label="Conta do cliente" required className={field}
      value={recipient} onChange={e=>setRecipient(e.target.value)}>
      <option value="">Selecione a conta</option>
      {accounts.map(account=><option key={account.id} value={account.id}>
       {[account.full_name,account.email].filter(Boolean).join(" · ")||"Conta vinculada"}
      </option>)}
     </select></label>
     <label className="block text-xs font-medium">Responsabilidade<select aria-label="Tipo de responsabilidade" className={field}
      value={action} onChange={e=>setAction(e.target.value as ClientActionType)}>
      {Object.entries(assignmentLabels).map(([value,label])=><option key={value} value={value}>{value==="custom"?"Outra responsabilidade":label}</option>)}
     </select></label>
     <label className="block text-xs font-medium">Instruções<textarea aria-label="Instruções" className={field} required minLength={3}
      maxLength={4000} rows={3} value={instructions} onChange={e=>setInstructions(e.target.value)}/></label>
     <label className="block text-xs font-medium">Referência<input aria-label="Referência" type="url" maxLength={2048} className={field} value={reference} onChange={e=>setReference(e.target.value)}/></label>
     <label className="block text-xs font-medium">Roteiro<input aria-label="Roteiro" type="url" maxLength={2048} className={field} value={script} onChange={e=>setScript(e.target.value)}/></label>
     <label className="block text-xs font-medium">Prazo<input aria-label="Prazo" className={field} required type="date"
      value={date} onChange={e=>setDate(e.target.value)}/></label>
     <label className="block text-xs font-medium">Prioridade da responsabilidade
      <select className={field} value={priority??""} onChange={e=>setPriority(e.target.value as TaskPriority)}>
       {!priority&&<option disabled value="">Sem prioridade registrada</option>}
       {Object.entries(taskPriorityFlags).map(([value,flag])=><option key={value} value={value}>{flag.name}</option>)}
      </select>
     </label>
     <div className="space-y-2"><p className="text-xs font-medium">Checklist</p>{checklist.map(step=><div key={step.id} className="flex gap-2"><input aria-label="Etapa do checklist" className={field} maxLength={240} required value={step.text} onChange={e=>setChecklist(old=>old.map(x=>x.id===step.id?{...x,text:e.target.value}:x))}/><button type="button" onClick={()=>setChecklist(old=>old.filter(x=>x.id!==step.id))}>Remover</button></div>)}<button type="button" disabled={checklist.length>=50} onClick={()=>setChecklist(old=>[...old,{id:crypto.randomUUID(),text:"",done:false}])}>Adicionar etapa</button></div>
     {!eligible&&eligibilityReason&&<p className="text-xs">{eligibilityReason}</p>}
     {!onPrepare&&eligible&&sourceNeedsSave&&<p className="text-xs">O conteúdo será salvo antes de registrar a atribuição.</p>}
     <div className="flex flex-wrap gap-2">
      {onCloseCreation&&<button type="button" disabled={saving||busy} className="rounded-lg border px-4 py-2 text-sm" onClick={onCloseCreation}>Cancelar</button>}
      {(onSaveDraft||onPrepare)&&<button type="submit" value="draft" className="rounded-lg border border-[#E3E7F0] px-4 py-2 text-sm font-semibold">
        {onPrepare?"Preparar no formulário":phase==="draft"?"Salvando rascunho…":"Salvar rascunho"}
      </button>}
      {!onPrepare&&<button type="submit" value="assign" disabled={!eligible||!!assigned} className="rounded-lg bg-[#6C5CE7] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
       {phase==="source"?"Salvando conteúdo…":phase==="assign"?"Atribuindo ao cliente…":"Salvar subtarefa"}
      </button>}
     </div>
    </fieldset>}
   </form>)}
 </section>;
}
