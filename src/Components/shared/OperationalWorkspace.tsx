"use client";
import {UnreadConversationBadge} from "@/Components/shared/UnreadConversations";

import {useId,useRef,useState,type DragEvent,type FormEvent,type ReactNode} from "react";
import {RotevoTablerIcon,type RotevoIconName} from "@/Components/RotevoTablerIcon";
import type {ExecutionItem} from "@/Components/cliente/ProjectTimeline";
import type {OperationalParent} from "@/lib/security/operationalParent";
import {validOperationalDate} from "@/lib/security/executionDependencyValidation";
import {SubtaskDraftProvider,useSubtaskDraft,emptySubtask,SubtaskCommonFields} from "./SubtaskCommonFields";
import {request} from "@/lib/operations/api";
import {TaskPriorityCell} from "./TaskCenterCells";
import {useStrategistAssignments, StrategistAssignmentDetails, type ProjectAssignment} from "@/Components/admin/StrategistAssignments";
import {assignmentLabels,assignmentStatusLabels} from "@/Components/cliente/ClientActionDeliveryPanel";

export function OperationalSection({title,children,expanded=false,step,hint}:{
 title:string;children:ReactNode;expanded?:boolean;step?:number;hint?:string;
}){
 return <details className="rv-work-section" data-step={step} open={expanded||undefined}>
  <summary>{step!==undefined&&<span aria-hidden="true" className="rv-work-section-step">{step}</span>}<span className="rv-work-section-title">{title}{hint&&<small>{hint}</small>}</span><RotevoTablerIcon name="chevron-down" size={16}/></summary>
  <div className="rv-work-section-body">{children}</div>
 </details>;
}

export function OperationalRecordLayout({children,conversation,activity}:{
 children:ReactNode;
 conversation?:ReactNode;
 activity?:{label:string;content:ReactNode};
}){
 const id=useId();
 const [primary,setPrimary]=useState(true);
 const [showActivity,setShowActivity]=useState(false);
 if(!conversation&&!activity)return <div className="rv-record-primary rv-record-single">{children}</div>;

 return <div className="rv-record-layout" data-primary={primary}>
  <nav className="rv-record-mobile-navigation" aria-label="Navegação do registro">
   <button type="button" aria-controls={id+"-details"} aria-pressed={primary} onClick={()=>setPrimary(true)}>Detalhes</button>
   <button type="button" aria-controls={id+"-collaboration"} aria-pressed={!primary} onClick={()=>setPrimary(false)}>{conversation?"Colaboração":activity?.label}</button>
  </nav>
  <div id={id+"-details"} className="rv-record-primary">{children}</div>
  <aside id={id+"-collaboration"} className="rv-record-collaboration" aria-label="Colaboração do registro">
   <div className="rv-record-collaboration-header" role="group" aria-label="Visualização da colaboração">
    {conversation&&(activity?<button type="button" aria-controls={id+"-conversation"} aria-pressed={!showActivity} onClick={()=>setShowActivity(false)}><RotevoTablerIcon name="message-circle" size={17}/> Conversa</button>:<h3><RotevoTablerIcon name="message-circle" size={17}/> Conversa</h3>)}
    {activity&&(conversation?<button type="button" aria-controls={id+"-activity"} aria-pressed={showActivity} onClick={()=>setShowActivity(true)}>{activity.label}</button>:<h3>{activity.label}</h3>)}
   </div>
   <div className="rv-record-collaboration-content">
    {conversation&&<div className="rv-record-conversation" id={id+"-conversation"} hidden={!!activity&&showActivity}>{conversation}</div>}
    {activity&&<div id={id+"-activity"} hidden={!!conversation&&!showActivity}>{activity.content}</div>}
   </div>
  </aside>
 </div>;
}

type Member={user_id:string;display_name:string};
type Project={id:string;updated_at:string;data:{executionTimeline?:ExecutionItem[]}|null};
const stage={planned:"Pendente",in_progress:"Em andamento",blocked:"Aguardando",completed:"Concluída",cancelled:"Cancelada"};
const coordinator="Atividade interna vinculada ao registro de origem.";

export function OperationalActivities<T extends Project>({project,parent,members,busy,onChanged,onOpen,origin,inline=false,creationMode,onCloseCreation,hideList=false}:{
 project:T;parent:OperationalParent;members:Member[];busy?:boolean;
 onChanged:(id:string,data:T["data"],updatedAt:string)=>void;
 onOpen?:(taskId:string)=>void;
 origin?:{label:string;open?:()=>void};
 inline?:boolean;hideList?:boolean;
 creationMode?:boolean;onCloseCreation?:()=>void;
}){
 const [editing,setEditing]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const [owner,setOwner]=useState("");
 const common=useSubtaskDraft(emptySubtask());
 const {title,dueDate:deadline,priority="normal",instructions:description,reference:material,startDate,checklist}=common.value;
 const pending=useRef(false);
 const tasks=project.data?.executionTimeline??[];
 const children=tasks.filter(task=>task.operationalParent?.type===parent.type&&task.operationalParent.id===parent.id&&!task.archivedAt&&!task.deletedAt);
 async function save(event:FormEvent){
  event.preventDefault();
  if(busy||pending.current)return;
  const member=members.find(candidate=>candidate.user_id===owner);
  const label=title.trim();
  if(label.length<3||label.length>140||owner&&!member||deadline&&!validOperationalDate(deadline)||startDate&&(!validOperationalDate(startDate)||!!deadline&&startDate>deadline)||checklist.some(step=>!step.text.trim())){
   setError("Confira título, responsável e prazo.");return;
  }
  const link=material.trim();
  if(link){
   try{const target=new URL(link);if(target.protocol!=="https:"||target.username||target.password)throw Error();}
   catch{setError("Informe uma referência HTTPS válida.");return;}
  }
  pending.current=true;setSaving(true);setError("");
  try{
   const task:ExecutionItem={
    id:crypto.randomUUID(),kind:"task",title:label,owner:member?.display_name??"",ownerUserId:member?.user_id??"",
    status:"planned",priority,dueDate:deadline,startDate:startDate||undefined,checklist:checklist.map(step=>({...step,text:step.text.trim()})),description:description.trim(),referenceUrl:link,
    operationalParent:parent,visibleToClient:false,clientVisibility:"confidential",clientConfidentialReason:coordinator,
    activityLog:[{at:new Date().toISOString(),summary:"Atividade interna vinculada ao registro de origem."}]
   };
   const result=await request<{project:{data:T["data"];updated_at:string}}>("/api/admin/project/update","PATCH",{
    projectId:project.id,expectedUpdatedAt:project.updated_at,data:{...(project.data??{}),executionTimeline:[...tasks,task]}
   });
   if(typeof result?.project?.updated_at!=="string"||!result.project.data?.executionTimeline?.some(row=>row.id===task.id))throw Error("A gravação da atividade não foi confirmada.");
   onChanged(project.id,result.project.data,result.project.updated_at);
   setEditing(false);common.patch(emptySubtask());setOwner("");onCloseCreation?.();
  }catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível salvar a atividade.");}
  finally{pending.current=false;setSaving(false);}
 }
 const formOpen=creationMode??editing;
 const closeCreation=()=>{setEditing(false);onCloseCreation?.();};
 const body=<>
  {origin&&<p className="rv-work-origin">Origem · {origin.open?<button type="button" onClick={origin.open}>{origin.label}</button>:origin.label}</p>}
  {!hideList&&!!children.length&&<><p className="rv-work-muted">{children.filter(row=>row.status==="completed").length} de {children.length} concluídas</p>
   <ul className="rv-work-related">{children.map(row=><li key={row.id}>
    {onOpen?<button type="button" onClick={()=>onOpen(row.id)}>{row.title}</button>:<strong>{row.title}</strong>}
    <span>{stage[row.status??"planned"]} · {row.owner||"Sem responsável"}{row.dueDate?" · "+row.dueDate.split("-").reverse().join("/"):""}</span>
    <div className="flex flex-wrap items-center gap-2"><TaskPriorityCell value={row.priority} compact/>{!!row.checklist?.length&&<span>{row.checklist.filter(step=>step.done).length}/{row.checklist.length} etapas concluídas</span>}{row.referenceUrl&&/^https:\/\//i.test(row.referenceUrl)&&<a href={row.referenceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-[#0060B9] underline underline-offset-2 hover:text-[#0073EA] focus-visible:outline-2 focus-visible:outline-[#0060B9] focus-visible:outline-offset-2 dark:text-[#93C5FD]">Abrir referência</a>}</div>
   </li>)}</ul></>}
  {creationMode===undefined&&!editing&&<button type="button" className="rv-work-button" disabled={busy} onClick={()=>setEditing(true)}><RotevoTablerIcon name="square-rounded-plus" size={16}/> Adicionar subtarefa</button>}
  {formOpen&&<form className="rv-work-related-form" onSubmit={save}>
   <label>Responsável<select required value={owner} onChange={event=>setOwner(event.target.value)}><option value="">Selecione o responsável</option>{members.map(person=><option key={person.user_id} value={person.user_id}>{person.display_name}</option>)}</select></label>
   <SubtaskCommonFields draft={common}/>
   {error&&<p className="rv-work-wide" role="alert">{error}</p>}
   <div className="rv-work-wide rv-work-actions"><button type="button" className="rv-work-button" disabled={saving} onClick={closeCreation}>Cancelar</button><button type="submit" className="rv-work-button rv-work-primary" disabled={saving||busy}>{saving?"Salvando…":"Salvar subtarefa"}</button></div>
  </form>}
 </>;
 return inline?<div className="space-y-2">{!hideList&&<h4 className="text-sm font-semibold">Atividades da equipe</h4>}{body}</div>:<OperationalSection title={parent.type==="task"?"Subtarefas internas":"Atividades de produção"} expanded={children.length>0||!!origin}>{body}</OperationalSection>;
}

/**
 * Arrastar e soltar reutilizável para quadros Kanban (Tarefas hoje; Conteúdo e Campanhas depois).
 * O hook NÃO altera dados: pergunta ao consumidor se a transição é permitida (canMove devolve a mensagem de recusa)
 * e delega a gravação a onMove, que reutiliza as regras e os endpoints existentes. Enquanto onMove não confirma,
 * o cartão permanece na coluna de origem; em falha ele continua lá e o usuário é avisado.
 */
export function useBoardDrag({canMove,onMove,onMessage}:{
 canMove:(cardId:string,toColumn:string)=>string|null;
 onMove:(cardId:string,toColumn:string)=>Promise<boolean>;
 onMessage:(message:string,tone:"error"|"info")=>void;
}){
 const [dragId,setDragId]=useState<string|null>(null);
 const [overColumn,setOverColumn]=useState<string|null>(null);
 const [busyId,setBusyId]=useState<string|null>(null);
 const reset=()=>{setDragId(null);setOverColumn(null);};
 return {
  dragId,busyId,
  cardProps:(cardId:string,enabled:boolean)=>({
   draggable:enabled&&!busyId,
   "data-board-card":cardId,
   "data-dragging":dragId===cardId||undefined,
   "data-busy":busyId===cardId||undefined,
   onDragStart:(event:DragEvent)=>{if(!enabled||busyId){event.preventDefault();return;}event.dataTransfer.setData("text/plain",cardId);event.dataTransfer.effectAllowed="move";setDragId(cardId);},
   onDragEnd:reset
  }),
  columnProps:(columnId:string)=>{
   const refusal=dragId?canMove(dragId,columnId):null;
   return {
    "data-drop-state":dragId&&overColumn===columnId?(refusal?"blocked":"ok"):undefined,
    onDragOver:(event:DragEvent)=>{if(!dragId)return;event.preventDefault();event.dataTransfer.dropEffect=refusal?"none":"move";if(overColumn!==columnId)setOverColumn(columnId);},
    onDragLeave:(event:DragEvent)=>{if(!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node|null))setOverColumn(current=>current===columnId?null:current);},
    onDrop:async(event:DragEvent)=>{
     event.preventDefault();const id=dragId;reset();if(!id)return;
     const message=canMove(id,columnId);if(message){onMessage(message,"error");return;}
     setBusyId(id);
     try{const ok=await onMove(id,columnId);if(!ok)onMessage("Não foi possível mover o cartão. Ele voltou para a coluna anterior.","error");}
     catch{onMessage("Não foi possível mover o cartão. Ele voltou para a coluna anterior.","error");}
     finally{setBusyId(null);}
    }
   };
  }
 };
}

export function OperationalBoardColumn({name,count,color,children,dropProps}:{name:string;count:number;color:string;children:ReactNode;dropProps?:Record<string,unknown>}){
 return <section {...dropProps} className="rv-work-board-column" aria-label={name+" · "+count} style={{"--work-lane":color} as React.CSSProperties}>
  <header><h3>{name}</h3><span>{count}</span></header>
  <div className="rv-work-board-items">{children}</div>
 </section>;
}

/** Shared view control; consumers retain their own view and pagination contracts. */
export function OperationalViewSwitcher<T extends string>({value,onChange,options}:{
 value:T;onChange:(next:T)=>void;options:readonly {value:T;label:string;icon:RotevoIconName;disabled?:boolean}[];
}){
 return <nav className="rv-work-views" aria-label="Visualização do quadro">
  {options.map((option,index)=><button key={option.value} type="button" aria-label={option.label} aria-pressed={value===option.value} disabled={option.disabled} onClick={()=>onChange(option.value)} className={`inline-flex items-center gap-1 px-2.5 py-2 text-xs disabled:opacity-40 ${index?"border-l ":""}${value===option.value?"bg-[#E5F1FF] font-semibold text-[#0060B9]":"text-[#525B70]"}`}><RotevoTablerIcon name={option.icon} size={16}/> {option.label}</button>)}
 </nav>;
}

/** Single entry point; children retain their existing authorized persistence paths. */
export function SubtaskCreation({team,client,teamAllowed=true,clientAllowed=true}:{team:(open:boolean,close:()=>void)=>ReactNode;client:(open:boolean,close:()=>void)=>ReactNode;teamAllowed?:boolean;clientAllowed?:boolean}){
 const [mode,setMode]=useState<"team"|"client"|null>(null);
 const close=()=>setMode(null);
 return <div className="space-y-3">
  {!mode&&(teamAllowed||clientAllowed)&&<button type="button" className="rv-work-button" onClick={()=>setMode(teamAllowed?"team":"client")}><RotevoTablerIcon name="square-rounded-plus" size={16}/> Adicionar subtarefa</button>}
  {mode&&<div className="flex items-end gap-2"><label className="block flex-1 text-xs font-medium">Responsável pela execução<select className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm" value={mode} onChange={e=>setMode(e.target.value==="client"?"client":"team")}>
   {teamAllowed&&<option value="team">Equipe Rotevo</option>}{clientAllowed&&<option value="client">Cliente</option>}
  </select></label><button type="button" className="rv-work-button" onClick={close}>Recolher formulário</button></div>}
  <SubtaskDraftProvider>{team(mode==="team",close)}{client(mode==="client",close)}</SubtaskDraftProvider>
 </div>;
}

export function UnifiedSubtaskList({project,parent,version,onOpen,clientEnabled}:{project:Project;parent:OperationalParent;version?:string;onOpen?:(id:string)=>void;clientEnabled:boolean}){
 const source=useStrategistAssignments([{id:project.id,title:""}],clientEnabled);
 const [activeAssignment,setActiveAssignment]=useState<string|null>(null);
 const internal=(project.data?.executionTimeline??[]).filter(row=>row.operationalParent?.type===parent.type&&row.operationalParent.id===parent.id&&!row.archivedAt&&!row.deletedAt&&row.status!=="cancelled");
 const external=source.rows.filter(row=>row.projectId===project.id&&row.resourceType===parent.type&&row.resourceId===parent.id&&row.status!=="cancelled"&&(parent.type!=="content"||row.resourceVersion===version));
 const rows=[...internal.map(row=>({key:"task:"+row.id,title:row.title,owner:row.owner||"Sem responsável",status:stage[row.status??"planned"],due:row.dueDate,priority:row.priority,done:row.status==="completed",open:onOpen?()=>onOpen(row.id):undefined})),...external.map((row:ProjectAssignment)=>({key:"client:"+row.id,title:row.subtask?.title??assignmentLabels[row.actionType]??"Subtarefa do cliente",owner:row.responsible||"Cliente",status:assignmentStatusLabels[row.status]??row.status,due:row.dueDate,priority:row.priority??undefined,done:row.status==="validated",open:()=>setActiveAssignment(row.id)}))];
 const incomplete=clientEnabled&&(source.loading||!!source.error);
 return <div className="space-y-2">{incomplete?<p role="status" className="rv-work-muted">Progresso parcial: atribuições do cliente ainda não confirmadas.</p>:<p className="rv-work-muted">{rows.filter(row=>row.done).length} de {rows.length} subtarefas concluídas</p>}
 {!!rows.length&&<ul className="rv-work-related">{rows.map(row=><li key={row.key}>{row.open?<button type="button" onClick={row.open}>{row.title}</button>:<strong>{row.title}</strong>}<UnreadConversationBadge projectId={project.id} resourceType={row.key.startsWith("client:")?"assignment":"task"} resourceId={row.key.slice(row.key.indexOf(":")+1)} onOpen={row.open}/><span>{row.owner} · {row.status}{row.due?" · "+row.due.split("-").reverse().join("/"):""}</span><TaskPriorityCell value={row.priority} compact/></li>)}</ul>}
 {activeAssignment&&external.some(row=>row.id===activeAssignment)&&<StrategistAssignmentDetails items={external.filter(row=>row.id===activeAssignment)} project={{id:project.id,title:"Registro de origem"}} title="" initialId={activeAssignment} onClose={()=>setActiveAssignment(null)} onReviewed={source.refresh}/>}
 </div>;
}
