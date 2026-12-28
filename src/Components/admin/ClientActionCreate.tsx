"use client";

import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {useSubtaskDraft,SubtaskCommonFields,emptySubtask} from "@/Components/shared/SubtaskCommonFields";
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
 const initialNote=splitClientActionInstructions(initial?.instructions??"");
 const common=useSubtaskDraft({...emptySubtask(),title:initial?.subtask?.title??(initial?assignmentLabels[initial.actionType]??"Subtarefa":""),startDate:initial?.subtask?.startDate??"",dueDate:initial?.dueDate??"",priority:initial?initial.priority:"normal",instructions:initialNote.instructions,reference:initialNote.reference,checklist:initial?.subtask?.checklist??[]});
 const {title,startDate,dueDate:date,priority,instructions,reference,checklist}=common.value;
 const [script,setScript]=useState(initialNote.script);
 const subtask:SubtaskMetadata={title:title.trim(),startDate:startDate||null,checklist};
 const [loading,setLoading]=useState(false);
 const [phase,setPhase]=useState<"draft"|"source"|"assign"|null>(null);
 const saving=phase!==null;
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [existing,setExisting]=useState<{resource:string;items:unknown;verified:boolean}>();
 const [receipt,setReceipt]=useState<{identity:string;assignment:Receipt}>();
 const [registered,setRegistered]=useState<number|null>(null);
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
    const {users,registered:total}=await request<{users:Recipient[];registered?:number}>(
     "/api/admin/client-users?"+new URLSearchParams({clientId:selectedClientId,linkedOnly:"true"})
    );
    if(current){setAccounts(users);setRegistered(total??users.length);setActor(data.user.id);if(users.length===1)setRecipient(old=>old||users[0].id);}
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
   setError("Informe endereços HTTPS válidos para a pasta/documento do Drive e para o link de referência.");return;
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
   setReceipt({identity,assignment});setNotice("Subtarefa salva para o cliente.");common.patch(emptySubtask());setScript("");onCloseCreation?.();
   announceOperationalChange();
  }catch(cause){
   const message=cause instanceof Error?cause.message:"Não foi possível registrar a responsabilidade.";
   setError(savedSource?"Conteúdo salvo. A atribuição ainda precisa ser confirmada. "+message:message);
  }finally{inFlight.current=false;setPhase(null);onBusyChange?.(false);}
 }

 const released=assigned??(!opened?savedAssignment:undefined);
 const unverified=initial&&resourceId&&existing?.resource===resourceKey&&existing.verified===false;
 return <section className="mt-4 rounded-xl border border-[#E3E7F0] p-4" aria-label="Subtarefas do cliente">
  {creationMode===undefined&&<h4 className="mb-2 text-sm font-semibold">Subtarefas do cliente</h4>}
  {sharingControl}
  {!clientId?<p className="text-sm">Selecione um projeto com cliente vinculado para preparar a subtarefa do cliente.</p>:creationMode===undefined?<button type="button" aria-expanded={opened} disabled={saving||busy}
   className="rounded-lg border border-[#E3E7F0] px-3 py-2 text-sm font-semibold"
   onClick={()=>{setOpened(value=>!value);setError("");}}>
   {opened?"Recolher formulário":initial?"Editar rascunho de subtarefa":"Adicionar subtarefa"}
  </button>:null}
  {creationMode===undefined&&<>{released?<p className="mt-2 text-sm">Subtarefa atribuída · {assignmentStatusLabels[released.status]??released.status}</p>:
   initial?<p className="mt-2 text-sm">{onPrepare?"Rascunho de subtarefa. Salve a tarefa para guardar os dados.":unverified?"Rascunho salvo. Situação da subtarefa indisponível.":resourceId&&existing?.resource!==resourceKey?"Rascunho salvo. Consultando subtarefa.":"Rascunho salvo."}</p>:
   <p className="mt-2 text-sm">Nenhuma subtarefa em rascunho.</p>}</>}
  {onPrepare&&initial&&<button type="button" className="mt-2 text-xs underline" disabled={busy||saving} onClick={()=>{
   onPrepare(undefined);setRecipient("");common.patch(emptySubtask());setScript("");setNotice("");
  }}>Remover rascunho de subtarefa</button>}
  {notice&&<p role="status" className="mt-2 text-sm">{notice}</p>}
  {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  {opened&&(loading?<p role="status" className="mt-2 text-sm">Carregando contas vinculadas...</p>:
   <form className="mt-3 space-y-3" onSubmit={submit}>
    {actor&&!loading&&!error&&accounts.length===0&&<p className="text-sm">{!clientId?"Este conteúdo não está vinculado a um cliente cadastrado. Revise o cliente do projeto antes de atribuir subtarefas.":registered&&registered>0?"Há contas cadastradas para este cliente, mas nenhuma está habilitada no Portal. Habilite o acesso de uma delas no ambiente do cliente para atribuir subtarefas.":"Este cliente ainda não tem conta de acesso ao Portal. Convide ou habilite uma conta no ambiente do cliente para atribuir subtarefas."}</p>}
    {accounts.length>0&&<fieldset disabled={saving||busy} className="space-y-3">
     {accounts.length===1?<p className="rounded-lg bg-[#F4F8FF] px-3 py-2 text-xs"><span className="font-medium">Destinatário:</span> {[accounts[0].full_name,accounts[0].email].filter(Boolean).join(" · ")||"Conta vinculada"}</p>:<label className="block text-xs font-medium">Conta do cliente<select aria-label="Conta do cliente" required className={field}
      value={recipient} onChange={e=>setRecipient(e.target.value)}>
      <option value="">Selecione a conta</option>
      {accounts.map(account=><option key={account.id} value={account.id}>
       {[account.full_name,account.email].filter(Boolean).join(" · ")||"Conta vinculada"}
      </option>)}
     </select></label>}
     <SubtaskCommonFields draft={common} client extra={<label className="block text-xs font-medium">Link de referência adicional (opcional)<input aria-label="Link de referência adicional" type="url" maxLength={2048} placeholder="https://..." className={field} value={script} onChange={e=>setScript(e.target.value)}/></label>}/>
     <details className="rounded-lg border border-[#E3E7F0] px-3 py-2 text-xs"><summary className="cursor-pointer font-medium">Opções avançadas · forma de entrega no Portal</summary>
      <label className="mt-2 block font-medium">Forma de entrega<select aria-label="Forma de entrega" className={field} value={action} onChange={e=>setAction(e.target.value as ClientActionType)}>
       {Object.entries(assignmentLabels).map(([value,label])=><option key={value} value={value}>{value==="custom"?"Outra atividade":label}</option>)}
      </select></label>
      <p className="mt-1 text-[11px] text-[#5B6578]">Define o formulário que o cliente vê no Portal (link do Drive, material, resposta ou confirmação).</p>
     </details>
     {!eligible&&eligibilityReason&&<p className="text-xs">{eligibilityReason}</p>}
     {!onPrepare&&eligible&&sourceNeedsSave&&<p className="text-xs">O conteúdo será salvo antes de registrar a atribuição.</p>}
     <div className="flex flex-wrap gap-2">
      {onCloseCreation&&<button type="button" disabled={saving||busy} className="rounded-lg border px-4 py-2 text-sm" onClick={onCloseCreation}>Cancelar</button>}
      {(onSaveDraft||onPrepare)&&<button type="submit" value="draft" className="rounded-lg border border-[#E3E7F0] px-4 py-2 text-sm font-semibold">
        {onPrepare?"Salvar subtarefa no rascunho":phase==="draft"?"Salvando rascunho…":"Salvar rascunho"}
      </button>}
      {!onPrepare&&<button type="submit" value="assign" disabled={!eligible||!!assigned} className="rounded-lg bg-[#0073EA] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
       {phase==="source"?"Salvando conteúdo…":phase==="assign"?"Atribuindo ao cliente…":"Salvar subtarefa"}
      </button>}
     </div>
    </fieldset>}
   </form>)}
 </section>;
}
