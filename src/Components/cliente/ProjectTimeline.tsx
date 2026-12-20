"use client";
import {UnreadConversationBadge} from "@/Components/shared/UnreadConversations";

import {operationalOrange} from "@/lib/operations/taskPriority";
import {Fragment,useEffect,useMemo,useRef,useState} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {TaskAvatar,TaskOwnerAvatar} from "@/Components/admin/TaskGridCells";
import ProjectConversation from "@/Components/shared/ProjectConversation";
import {assignmentLabels,ClientActionStatusControl,useClientAssignments,type ClientAssignment} from "@/Components/cliente/ClientActionDeliveryPanel";
import type {EditorialItem} from "@/Components/cliente/EditorialCalendar";
import DialogFocus from "@/Components/ui/DialogFocus";
import {approvalPhaseLabels,type ApprovalCenterRow} from "@/lib/overview/model";
import {TaskPriorityCell,TaskStatusCell} from "@/Components/shared/TaskCenterCells";
import {OperationalMetric} from "@/Components/shared/OperationalMetric";
import SharedTaskChecklist from "./SharedTaskChecklist";
import ClientResponsibilityDialog from "./ClientResponsibilityDialog";
import {canDeliverClientAction,clientActionColor,clientJourneyLabels,isClientActionOverdue,splitClientActionInstructions,type PreparedClientAction} from "@/lib/workflow/clientActionsContract";
import {OperationalRecordLayout,OperationalBoardColumn,OperationalViewSwitcher} from "@/Components/shared/OperationalWorkspace";
import type {OperationalParent} from "@/lib/security/operationalParent";
export type ExecutionChecklistItem={id:string;text:string;done:boolean;visibleToClient?:boolean;owner?:string;dueDate?:string};
export type ExecutionItem = {
  origin?:"client";
  explicitShare?:boolean;
  clientVisibility?:"project"|"confidential"|"internal";
  clientConfidentialReason?:string;
  clientSummary?:string;
  clientProjectionVersion?:1;
  clientDescriptionApproved?:boolean;
  clientVisibilityAudit?:{at:string;by:string;visibility:string;reason:string}[];
  progress?:{completed:number;total:number};
  preparedClientAction?:PreparedClientAction;
  operationalParent?:OperationalParent;
  id:string;
  title:string;
  description?:string;
  projectTitle?:string;
  projectKey?:string;
  projectAvatarUrl?:string;
  documentCode?:string;
  priority?:"low"|"normal"|"high"|"urgent";
  phase?:string;
  owner?:string;
  ownerAvatarUrl?:string;
  ownerUserId?:string;
  startDate?:string;
  dueDate?:string;
  launchDate?:string;
  completedAt?:string;
  archivedAt?:string;
  deletedAt?:string;
  status?:"planned"|"in_progress"|"blocked"|"completed"|"cancelled";
  kind?:"deliverable"|"milestone"|"task";
  dependencies?:string[];
  driveUrl?:string;
  referenceUrl?:string;
  checklist?:ExecutionChecklistItem[];
  activityLog?:{at:string;summary:string}[];
  visibleToClient?:boolean;
  sharedResponsibilityOrigin?:boolean;
};

type Project={id:string;title:string;status?:string;clientAvatarUrl?:string|null;data:{executionTimeline?:ExecutionItem[];editorialCalendar?:EditorialItem[];deliverySchedule?:Record<string,string>|null}|null};
type Row=ExecutionItem&{approval?:ApprovalCenterRow;projectKey:string;projectTitle:string;projectAvatarUrl?:string;assignments?:ClientAssignment[];virtualAssignment?:boolean;sharedOrigin?:ExecutionItem};
type Status="planned"|"in_progress"|"blocked"|"completed"|"cancelled";
type Priority="low"|"normal"|"high"|"urgent";
const statuses:{id:Status;name:string;color:string}[]=[
{id:"planned",name:"Pendente",color:clientActionColor("pending")},
{id:"in_progress",name:"Em andamento",color:clientActionColor("in_progress")},
{id:"blocked",name:"Aguardando",color:clientActionColor("correction_requested",true)},
{id:"completed",name:"Concluída",color:clientActionColor("validated")},
{id:"cancelled",name:"Cancelada",color:"#A6ADBA"}];
const priorities:{id:Priority;name:string;color:string}[]=[
{id:"urgent",name:"Urgente",color:"#D83A52"},{id:"high",name:"Alta",color:operationalOrange},
{id:"normal",name:"Normal",color:"#0073EA"},{id:"low",name:"Baixa",color:"#676879"}];
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const prettyDate=(v?:string)=>v&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.slice(8,10)+"/"+v.slice(5,7)+"/"+v.slice(0,4):"Sem prazo";
const relativeDate=(v?:string)=>{if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v))return "Sem prazo";
const ms=(x:string)=>Date.UTC(+x.slice(0,4),+x.slice(5,7)-1,+x.slice(8,10));
const n=Math.round((ms(v)-ms(today()))/86400000);
return n===0?"Hoje":n===-1?"Ontem":n===1?"Amanhã":n<0&&n>=-6?"Há "+(-n)+" dias":n>1&&n<=6?"Em "+n+" dias":prettyDate(v);};
const isOpen=(v:Row)=>v.status!=="completed"&&v.status!=="cancelled";
const safeLink=(v?:string)=>{if(!v)return null;try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null;}catch{return null;}};
const label=(status?:string)=>statuses.find(s=>s.id===status)?.name??"Pendente";
const statusColor=(status?:string)=>statuses.find(s=>s.id===status)?.color??statuses[0].color;
const assignmentStatus:Record<string,Status>={
 pending:"planned",in_progress:"in_progress",submitted:"blocked",in_review:"blocked",
 correction_requested:"in_progress",validated:"completed",cancelled:"cancelled"
};
const rowStatus=(item:Row)=>item.approval?approvalPhaseLabels[item.approval.phase]:clientJourneyLabels[item.assignments?.[0]?.status??""]??label(item.status);
const priorityInfo=(priority?:string)=>priorities.find(p=>p.id===priority)??priorities[2];
const isRow=(v:unknown):v is ExecutionItem=>!!v&&typeof v==="object"&&typeof (v as ExecutionItem).id==="string"&&typeof (v as ExecutionItem).title==="string";

type Props={projects:Project[];clientName?:string;assignmentUserId?:string;assigneeName?:string;assigneeAvatarUrl?:string;initialStatus?:Status|"overdue";focusTask?:{projectId:string;taskId:string;nonce:number}|null};
type Scope={title:string;deadline:"today"|"overdue";day:string;anchor:string;onOpenAll?:()=>void};
const clientDeadline=(item:ClientAssignment,deadline:Scope["deadline"],day:string)=>deadline==="today"?canDeliverClientAction(item.status)&&item.dueDate===day:isClientActionOverdue(item.status,item.dueDate,day);

export default function ProjectTimeline(props:Props){
 const sources=useClientAssignments(props.projects,props.assignmentUserId);
 return <TaskTimeline {...props} sources={sources}/>;
}

export function DailyClientTaskCenters({day,openModule,openFilter,showTasks,approvals,approvalsUnknown,approvalsLoading,...props}:Props&{
 day:string;openModule:()=>void;openFilter?:(status:Status|"overdue")=>void;showTasks:boolean;approvals?:ApprovalCenterRow[];approvalsUnknown:boolean;approvalsLoading?:boolean;
}){
 const sources=useClientAssignments(props.projects,showTasks?props.assignmentUserId:undefined);
 const activeProjects=new Map(props.projects.filter(p=>!["archived","closed","cancelled"].includes(p.status??"")).map(p=>[p.id,p]));
 const rows=sources.items.filter(item=>eligibleAssignment(activeProjects.get(item.projectId),item));
 const count=(match:(item:ClientAssignment)=>boolean)=>sources.loading||sources.error?"—":rows.filter(match).length;
 const periods=[{id:"today",title:"Para hoje",icon:"calendar-due",color:"#2458C6"},{id:"overdue",title:"Atrasadas",icon:"alert-circle",color:"#C91C29"}] as const;
 const states=[
  {id:"planned",title:"Pendentes",icon:"clock",color:"#676879"},
  {id:"in_progress",title:"Em andamento",icon:"hourglass",color:"#916100"},
  {id:"blocked",title:"Feitas",icon:"list-check",color:"#0060B9"},
  {id:"completed",title:"Validadas",icon:"circle-check",color:"#00854D"}
 ] as const;
 return <>
  <section aria-label="Indicadores operacionais" tabIndex={0} className="rv-aj-metrics">
   {showTasks&&periods.map(metric=><OperationalMetric key={metric.id} {...metric} value={count(item=>clientDeadline(item,metric.id,day))} href={"#client-"+metric.id} emphasized={metric.id==="overdue"}/>)}
   {approvals&&<OperationalMetric title="Aprovações" icon="checklist" color="#885A07" value={approvalsUnknown?"—":approvals.length} href="#client-approvals"/>}
  </section>
  {showTasks&&<section aria-label="Situação das responsabilidades" className="rv-aj-metrics">
   {states.map(metric=><OperationalMetric key={metric.id} {...metric} compact value={count(item=>assignmentStatus[item.status]===metric.id)}
    onClick={()=>openFilter?openFilter(metric.id):openModule()}/>)}
  </section>}
  {showTasks&&periods.map(({id,title})=><TaskTimeline key={id} {...props} sources={sources} scope={{title,deadline:id,day,anchor:"client-"+id,onOpenAll:id==="overdue"&&openFilter?()=>openFilter("overdue"):undefined}}/>)}
  {approvals&&<TaskTimeline {...props} approvals={approvals} approvalsUnknown={approvalsUnknown} approvalsLoading={approvalsLoading}/>}
 </>;
}

function eligibleAssignment(project:Project|undefined,item:ClientAssignment){
 if(!project||item.status==="cancelled")return false;
 const task=item.resourceType==="task"?project.data?.executionTimeline?.find(t=>t.id===item.resourceId):undefined;
 const content=item.resourceType==="content"?project.data?.editorialCalendar?.find(t=>t.id===item.resourceId):undefined;
 return !task?.deletedAt&&!task?.archivedAt&&task?.status!=="cancelled"&&!content?.deletedAt&&!content?.archivedAt;
}

function TaskTimeline({projects,clientName,focusTask,initialStatus,assignmentUserId,assigneeName,assigneeAvatarUrl,sources,scope,approvals,approvalsUnknown,approvalsLoading}:Props&{sources?:ReturnType<typeof useClientAssignments>;scope?:Scope;approvals?:ApprovalCenterRow[];approvalsUnknown?:boolean;approvalsLoading?:boolean}){
 const [view,setView]=useState<"list"|"board">("list");
 const [section,setSection]=useState<"active"|"completed">(initialStatus==="completed"?"completed":"active");
 const [search,setSearch]=useState(""),[searchOpen,setSearchOpen]=useState(false);
 const [owner,setOwner]=useState("all"),[peopleOpen,setPeopleOpen]=useState(false);
 const [status,setStatus]=useState(initialStatus==="overdue"?"all":initialStatus??"all"),[priority,setPriority]=useState("all"),[deadline,setDeadline]=useState(initialStatus==="overdue"?"overdue":"all");
 const [projectFilter,setProjectFilter]=useState("all"),[filterOpen,setFilterOpen]=useState(false);
 const [sort,setSort]=useState<"due"|"priority"|"title">("due");
 const embedded=!!scope||!!approvals;
 const [group,setGroup]=useState<"project"|"flat">(projects.length>1?"project":"flat");
 const [columns,setColumns]=useState({owner:true,status:true,priority:true,due:true}),[columnsOpen,setColumnsOpen]=useState(false);
 const [moreOpen,setMoreOpen]=useState(false),[collapsed,setCollapsed]=useState<Record<string,boolean>>({});
 const [selection,setSelected]=useState<Row|null>(null),[page,setPage]=useState(1);
 const [completedMonth,setCompletedMonth]=useState("");
 const [focusDelivery,setFocusDelivery]=useState(false);
 const visibleStatuses=approvals?statuses:statuses.filter(s=>s.id!=="cancelled").map(s=>({...s,name:s.id==="blocked"?"Feito":s.id==="completed"?"Validado":s.name}));
 const compactOverdue=scope?.deadline==="overdue"&&!!scope.onOpenAll;
 const pageSize=compactOverdue?5:30;
 const assignments=sources?.items;
 const assignmentsLoading=sources?.loading,assignmentsError=sources?.error,markStatus=sources?.markStatus;
 const items=useMemo<Row[]>(()=>projects.flatMap(project=>{
  const metadata={projectKey:project.id,projectTitle:project.title,projectAvatarUrl:project.clientAvatarUrl??undefined};
  if(scope&&["archived","closed","cancelled"].includes(project.status??""))return [];
  if(approvals)return approvals.filter(row=>row.projectId===project.id).map(approval=>({
   ...metadata,id:approval.phase+":"+approval.id,title:approval.title,status:"blocked",priority:approval.priority,dueDate:approval.dueDate,approval,owner:assigneeName||clientName||"Você",ownerAvatarUrl:assigneeAvatarUrl
  }));
  const tasks=new Map((project.data?.executionTimeline??[]).filter(isRow).map(task=>[task.id,task]));
  const content=new Map((Array.isArray(project.data?.editorialCalendar)?project.data.editorialCalendar:[]).filter(isRow).map(item=>[item.id,item]));
  // The Client Task Center is a responsibility inbox, not a mirror of Rotevo's
  // operational plan. Sharing a task for progress tracking never creates an assignment.
  const rows=new Map<string,Row>();
  for(const assignment of assignments??[]){
   if(assignment.projectId!==project.id||!assignment.id||!eligibleAssignment(project,assignment))continue;
   const task=assignment.resourceType==="task"?tasks.get(assignment.resourceId):undefined;
   const editorial=assignment.resourceType==="content"?content.get(assignment.resourceId):undefined;
   if(task?.deletedAt||task?.archivedAt||task?.status==="cancelled"||editorial?.deletedAt||editorial?.archivedAt)continue;
   if(assignment.status==="cancelled")continue;
   const action=assignment.subtask?.title??assignmentLabels[assignment.actionType]??assignmentLabels.custom;
   // Origins come from the authorized client projection. The responsibility keeps its own identity, deadline and status.
   const sharedOrigin=task&&task.visibleToClient===true&&task.sharedResponsibilityOrigin===true?task:undefined;
   const id="client-action:"+assignment.id;
   rows.set(id,{
    ...metadata,id,sharedOrigin,assignments:[{...assignment,relatedContentTitle:editorial?.visibleToClient===true&&editorial.version===assignment.resourceVersion?editorial.title:sharedOrigin?.title}],virtualAssignment:true,title:action,
    description:splitClientActionInstructions(assignment.instructions).instructions,owner:assigneeName||clientName||"Você",
    ownerAvatarUrl:assigneeAvatarUrl||undefined,
    priority:assignment.priority??undefined,
    dueDate:assignment.dueDate??undefined,
    status:assignmentStatus[assignment.status]??"planned",
    completedAt:assignment.status==="validated"?assignment.completedAt??assignment.updatedAt:undefined,
   });
  }
  // Acompanhamento: solicitações abertas pelo cliente e tarefas explicitamente compartilhadas (o legado implícito não vira linha).
  for(const task of tasks.values()){
   if(task.deletedAt||task.archivedAt||task.status==="cancelled"||!(task.origin==="client"||task.explicitShare===true))continue;
   const id=task.id;
   rows.set(id,{...task,...metadata,id,title:task.title,description:task.description,owner:task.owner?.trim()||(task.origin==="client"?"Em triagem pela equipe":"Equipe Rotevo"),status:task.status??"planned"});
  }
  return [...rows.values()];
 }),[projects,assignments,assigneeName,assigneeAvatarUrl,clientName,scope,approvals]);
 const selected=selection?items.find(item=>item.projectKey===selection.projectKey&&item.id===selection.id):undefined;
 const focusedTaskNonce=useRef<number|null>(null);
 useEffect(()=>{
  if(!focusTask||focusedTaskNonce.current===focusTask.nonce)return;
  const target=items.find(item=>item.projectKey===focusTask.projectId&&item.id===focusTask.taskId);
  if(target){
   const timer=window.setTimeout(()=>{focusedTaskNonce.current=focusTask.nonce;setFocusDelivery(false);setSelected(target);},0);
   return()=>window.clearTimeout(timer);
  }
 },[focusTask,items]);
 const people=useMemo(()=>[...new Set(items.map(i=>i.owner?.trim()).filter((v):v is string=>!!v))].sort((a,b)=>a.localeCompare(b,"pt-BR")),[items]);
 const filtered=useMemo(()=>items.filter(i=>{
  const responsibility=i.assignments?.[0];
  if(scope&&(!responsibility||!clientDeadline(responsibility,scope.deadline,scope.day)))return false;
  if(section==="completed"?(i.status!=="completed"||(completedMonth&&!i.completedAt?.startsWith(completedMonth))):(view==="list"&&(i.status==="completed"||i.status==="cancelled")))return false;
  if(projectFilter!=="all"&&i.projectKey!==projectFilter)return false;
  if(owner!=="all"&&(owner==="unassigned"?!!i.owner?.trim():i.owner!==owner))return false;
  if(status!=="all"&&(i.status??"planned")!==status)return false;
  if(priority!=="all"&&(i.priority??"none")!==priority)return false;
  if(deadline!=="all"){const d=i.dueDate??"";if(deadline==="today"&&(d!==today()||(responsibility&&!canDeliverClientAction(responsibility.status))))return false;if(deadline==="overdue"&&!(d&&d<today()&&(responsibility?isClientActionOverdue(responsibility.status,d,today()):isOpen(i))))return false;if(deadline==="upcoming"&&!(d&&d>today()))return false;}
  const q=search.trim().toLocaleLowerCase("pt-BR");return !q||[i.title,i.projectTitle,i.owner,i.description,responsibility?.relatedContentTitle].some(v=>v?.toLocaleLowerCase("pt-BR").includes(q));
 }).sort((a,b)=>sort==="title"?a.title.localeCompare(b.title,"pt-BR"):sort==="priority"?(a.priority?priorities.findIndex(p=>p.id===a.priority):priorities.length)-(b.priority?priorities.findIndex(p=>p.id===b.priority):priorities.length):(a.dueDate??"9999").localeCompare(b.dueDate??"9999")),[items,section,completedMonth,projectFilter,owner,status,priority,deadline,search,sort,view,scope]);
 const currentPage=Math.min(page,Math.max(1,Math.ceil(filtered.length/pageSize)));
 const paged=filtered.slice((currentPage-1)*pageSize,currentPage*pageSize);
 const groupRows=useMemo(()=>{
  const m=new Map<string,{name:string;items:Row[];avatar?:string}>();
  for(const item of paged){const key=group==="flat"?"all":item.projectKey;
  const name=group==="flat"?"Todas as tarefas":item.projectTitle;
  if(!m.has(key))m.set(key,{name,items:[],avatar:item.projectAvatarUrl});m.get(key)!.items.push(item);}
  return [...m.entries()];
 },[paged,group]);
 const reset=()=>{setSearch("");setOwner("all");setStatus("all");setPriority("all");setDeadline("all");setProjectFilter("all");setCompletedMonth("");setSort("due");setPage(1);};
 const tableColumns=2+Object.values(columns).filter(Boolean).length;
 const tabler=(name:Parameters<typeof RotevoTablerIcon>[0]["name"],size=16)=><RotevoTablerIcon name={name} size={size} stroke={1.7}/>;
 const openRow=(row:Row,delivery=false)=>{
  if(row.approval){row.approval.open();return;}
  setFocusDelivery(delivery);setSelected(row);
 };
 const statusControl=(item:Row,compact=false)=>{
  const assignment=item.assignments?.[0];
  return assignment&&assignmentUserId&&markStatus?<ClientActionStatusControl item={assignment} userId={assignmentUserId} onDone={()=>openRow(item,true)} onStatus={markStatus} compact={compact}/>:<TaskStatusCell label="Situação" value={rowStatus(item)} color={statusColor(item.status)} compact={compact}/>;
 };
 const action="rv-ds-control inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-[#323647] hover:bg-[#F3F4F8] focus-visible:outline-2 focus-visible:outline-[#0073EA]";
 const conversationEnabled=process.env.NEXT_PUBLIC_ROTEVO_COLLABORATION_ENABLED==="true";
 return <div className={"rv-ds-module rv-ui2-module rv-ui2-client-execution rv-ui3-client-task-center space-y-4 text-[#323647]"+(embedded?"":" rv-workspace")}>
  <section data-aj-heading={scope?.deadline==="overdue"?"late":approvals?"approval":scope?"today":"general"} id={scope?.anchor??(approvals?"client-approvals":undefined)} tabIndex={embedded?-1:undefined} data-overview-panel={embedded||undefined} aria-label={scope?.title??(approvals?"Aprovações":"Central de tarefas")} className={"relative min-w-0 scroll-mt-4 rounded-xl border border-[#E3E7F0] bg-white p-3 sm:p-4"+(embedded?"":" rv-work-sheet")}>
   <header className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">{scope?.title??(approvals?"Aprovações":"Central de tarefas")}</h2><p className="mt-1 text-xs text-[#697386]">{approvalsUnknown||assignmentsLoading||assignmentsError?"—":filtered.length} {approvals?(filtered.length===1?"aprovação pendente":"aprovações pendentes"):(filtered.length===1?"tarefa":"tarefas")}</p>{assignmentsLoading&&<p role="status" className="mt-1 text-xs">Consultando atribuições…</p>}{assignmentsError&&<p role="alert" className="mt-1 text-xs">{assignmentsError}</p>}</div>{scope?.onOpenAll&&<button className="rv-overview-action" type="button" onClick={scope.onOpenAll}>Ver todas as atrasadas</button>}</header>
   {!embedded&&<div className="rv-work-command-bar">
    <OperationalViewSwitcher value={view} onChange={next=>{setView(next);setPage(1);}} options={[{value:"list",label:"Lista",icon:"list"},{value:"board",label:"Kanban",icon:"layout-kanban"}]}/>
    <div className="rv-work-toolbar mt-3 flex flex-wrap items-center gap-1 border-b border-[#E3E7F0] pb-3">
    <div className="flex items-center gap-1"><button type="button" className={action} aria-label="Pesquisar tarefas" aria-expanded={searchOpen} onClick={()=>setSearchOpen(x=>!x)}>{tabler("search",17)} Pesquisar</button>{searchOpen&&<input autoFocus aria-label="Buscar tarefa, projeto ou responsável" type="search" placeholder="Pesquisar..." className="h-9 w-40 rounded-md border border-[#D9DEEB] px-2 text-xs focus:border-[#0073EA] sm:w-56" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>}</div>
    <div className="relative"><button type="button" className={action} aria-label="Filtrar por pessoa" aria-expanded={peopleOpen} onClick={()=>{setPeopleOpen(x=>!x);setFilterOpen(false);setColumnsOpen(false);setMoreOpen(false);}}>{tabler("user-check",17)} Pessoa</button>{peopleOpen&&<div className="absolute left-0 top-full z-30 mt-1 w-52 rounded-lg border border-[#DDE2EC] bg-white p-2 shadow-xl">{[{value:"all",name:"Todas as pessoas"},{value:"unassigned",name:"Não atribuído"},...people.map(name=>({value:name,name}))].map(person=><button type="button" key={person.value} aria-pressed={owner===person.value} onClick={()=>{setOwner(person.value);setPeopleOpen(false);setPage(1);}} className="block w-full rounded-md px-2 py-2 text-left text-xs hover:bg-[#E5F1FF]">{person.name}</button>)}</div>}</div>
    <button type="button" aria-label="Filtros avançados" aria-expanded={filterOpen} onClick={()=>{setFilterOpen(x=>!x);setPeopleOpen(false);setColumnsOpen(false);setMoreOpen(false);}} className={action}>{tabler("filter",17)} Filtro {tabler("chevron-down",13)}</button>
    <label className={action}>{tabler("arrows-sort",17)} <select aria-label="Ordenar tarefas" value={sort} onChange={e=>{setSort(e.target.value as typeof sort);setPage(1);}} className="max-w-[145px] cursor-pointer bg-transparent outline-none"><option value="due">Por prazo</option><option value="priority">Por prioridade</option><option value="title">Por título</option></select></label>
    {view==="list"&&<div className="relative"><button type="button" className={action} aria-label="Ocultar colunas" aria-expanded={columnsOpen} onClick={()=>{setColumnsOpen(x=>!x);setPeopleOpen(false);setFilterOpen(false);setMoreOpen(false);}}>{tabler("eye",17)} Ocultar</button>{columnsOpen&&<div className="absolute left-0 top-full z-30 mt-1 w-48 rounded-lg border border-[#DDE2EC] bg-white p-3 shadow-xl"><p className="mb-2 text-xs font-semibold">Colunas visíveis</p>{([["owner","Responsável"],["status","Situação"],["priority","Prioridade"],["due","Prazo"]] as const).map(([key,name])=><label key={key} className="flex cursor-pointer items-center gap-2 py-1.5 text-xs"><input type="checkbox" className="accent-[#0073EA]" checked={columns[key]} onChange={e=>setColumns(x=>({...x,[key]:e.target.checked}))}/>{name}</label>)}</div>}</div>}
    {view==="list"&&<label className={action}>{tabler("folder",16)} <select aria-label="Agrupar tarefas" value={group} onChange={e=>{setGroup(e.target.value as typeof group);setCollapsed({});}} className="max-w-[130px] cursor-pointer bg-transparent outline-none"><option value="flat">Lista única</option><option value="project">Por projeto</option></select></label>}
    <div className="relative"><button type="button" className={action} aria-label="Mais opções" aria-expanded={moreOpen} onClick={()=>{setMoreOpen(x=>!x);setPeopleOpen(false);setFilterOpen(false);setColumnsOpen(false);}}>{tabler("dots")}</button>{moreOpen&&<div className="absolute right-0 top-full z-30 mt-1 w-40 rounded-lg border bg-white p-2 shadow-xl"><button type="button" className="w-full p-2 text-left text-xs hover:bg-[#E5F1FF]" onClick={()=>{reset();setMoreOpen(false);}}>Limpar filtros</button></div>}</div>
   </div>
  </div>}
   {!embedded&&<nav aria-label="Organização das tarefas" className="mt-4 flex flex-wrap gap-2">{([{id:"active",label:"Ativas"},{id:"completed",label:"Concluídas"}] as const).map(t=><button type="button" key={t.id} aria-pressed={section===t.id} onClick={()=>{setSection(t.id);setPage(1);setStatus("all");}} className={"cursor-pointer rounded-lg border px-4 py-2 text-xs font-semibold "+(section===t.id?"border-[#0073EA] bg-[#CCE5FF] text-[#0060B9]":"border-[#DCE2EC] text-[#525B70]")}>{t.label}</button>)}</nav>}
   {filterOpen&&<div role="group" aria-label="Filtros avançados das tarefas" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-[#E3E7F0] bg-[#FBFCFE] p-3">{[
    {label:"Cliente",value:projectFilter,set:setProjectFilter,choices:[{id:"all",name:"Todos os clientes"},...projects.map(p=>({id:p.id,name:p.title}))]},
    {label:"Situação",value:status,set:setStatus,choices:[{id:"all",name:"Todas as situações"},...visibleStatuses.map(s=>({id:s.id,name:s.name}))]},
    {label:"Prioridade",value:priority,set:setPriority,choices:[{id:"all",name:"Todas as prioridades"},{id:"none",name:"Sem prioridade"},...priorities.map(p=>({id:p.id,name:p.name}))]},
    {label:"Prazo",value:deadline,set:setDeadline,choices:[{id:"all",name:"Todos os prazos"},{id:"today",name:"Hoje"},{id:"overdue",name:"Atrasadas"},{id:"upcoming",name:"Futuras"}]}
   ].map(f=><label key={f.label} className="text-xs font-semibold text-[#525B70]">{f.label}<select aria-label={f.label} value={f.value} onChange={e=>{f.set(e.target.value);setPage(1);}} className="mt-1 block h-9 max-w-[220px] rounded-lg border border-[#DDE2EC] bg-white px-2 text-xs" style={f.set===setStatus&&f.value!=="all"?{borderColor:statusColor(f.value)}:undefined}>{f.choices.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>)}<button type="button" onClick={reset} className="mt-4 rounded-lg border px-3 py-2 text-xs">Limpar filtros</button></div>}
   {section==="completed"&&<label className="mt-3 flex items-center gap-2 text-xs text-[#525B70]">Mês de conclusão<input type="month" value={completedMonth} onChange={e=>{setCompletedMonth(e.target.value);setPage(1);}} className="rounded-lg border border-[#DDE2EC] p-2 text-xs"/></label>}
   {filtered.length===0?<div className={embedded?"rv-overview-empty":"mt-4 rounded-lg bg-[#F6F7FB] p-5"}><p role={approvalsLoading||assignmentsLoading?"status":approvalsUnknown||assignmentsError?"alert":undefined}>{approvalsLoading?"Consultando aprovações.":approvalsUnknown?"Não foi possível confirmar a fila de aprovações.":assignmentsLoading?"Carregando tarefas…":assignmentsError?"Não foi possível confirmar a lista.":approvals?"Nenhuma aprovação pendente.":scope?.deadline==="overdue"?"Nenhuma atividade atrasada.":scope?"Nenhuma atividade para hoje.":"Nenhuma tarefa corresponde aos filtros."}</p></div>:view==="list"?
   <div data-aj-area={scope?.deadline==="overdue"?"late":approvals?"approval":"today"} className="rv-work-grid rv-p03-dense rv41-client-table overflow-x-auto mt-4 rounded-lg border border-[#E3E7F0]"><table className="w-full min-w-[750px] table-fixed border-collapse text-left text-sm">
    <thead className="rv41-head bg-[#F7F8FC] text-xs font-semibold text-[#525B70]"><tr>{([["Tarefa","list-details","title"],["Responsável","user-check","owner"],["Situação","filter","status"],["Prioridade","flag","priority"],["Prazo","calendar-week","due"]] as const).filter(([, ,key])=>key==="title"||columns[key as keyof typeof columns]).map(([title,ico,key])=><Fragment key={title}><th scope="col" data-task-column={key} className="border-b border-[#E3E7F0] px-3 py-2.5"><span className="inline-flex items-center gap-2">{title}</span></th>{key==="title"&&<th scope="col" aria-label="Comentários" style={{width:48}}>{tabler("message-circle",17)}</th>}</Fragment>)}</tr></thead>
    <tbody className="divide-y divide-[#EDF0F6]">{groupRows.map(([groupKey,g])=><Fragment key={groupKey}>{group!=="flat"&&<tr key={"header-"+groupKey} className="rv41-group bg-white"><td colSpan={tableColumns} className="border-b border-[#F3F6FB] p-0"><button type="button" aria-expanded={!collapsed[groupKey]} onClick={()=>setCollapsed(v=>({...v,[groupKey]:!v[groupKey]}))} className="flex min-h-11 w-full items-center gap-2 border-l-[4px] border-[var(--rv-aj-area,#0073EA)] px-3 text-left text-xs font-semibold">{tabler(collapsed[groupKey]?"chevron-right":"chevron-down")}<TaskAvatar name={g.name} src={g.avatar} size={24}/><span>{g.name}</span><span className="ml-auto text-xs font-normal text-[#697386]">{g.items.length} tarefa(s)</span></button></td></tr>}{!collapsed[groupKey]&&g.items.map(item=><tr key={item.projectKey+":"+item.id} className="hover:bg-[#F8F9FC]">
     <td data-task-column="title" className="min-w-0 px-3 py-2"><button type="button" onClick={()=>openRow(item)} className="cursor-pointer rounded-md px-1 py-1 text-left text-[13px] font-medium leading-5 text-[#323B4D] no-underline transition-colors hover:bg-[#F7F7FB] hover:text-[#0060B9] focus-visible:outline-2 focus-visible:outline-[#0073EA]">{item.title}</button>{item.assignments?.[0]?.relatedContentTitle&&<p className="mt-1 break-words px-1 text-xs text-[#525B70]">{item.assignments[0].relatedContentTitle}</p>}{!item.assignments&&item.description&&<p className="mt-1 flex items-center gap-1 text-[11px] text-[#697386]">{tabler("align-left",13)} Descrição disponível</p>}</td><td data-task-column="comments" className="text-center">{item.approval?(item.approval.phase!=="document"?<UnreadConversationBadge projectId={item.projectKey} resourceType="content" resourceId={item.approval.id} onOpen={()=>openRow(item)}/>:null):(item.assignments?item.assignments.map(a=><UnreadConversationBadge key={a.id} projectId={item.projectKey} resourceType="assignment" resourceId={a.id} onOpen={()=>openRow({...item,assignments:[a,...item.assignments!.filter(other=>other.id!==a.id)]})}/>):<UnreadConversationBadge projectId={item.projectKey} resourceType="task" resourceId={item.id} onOpen={()=>openRow(item)}/>)}</td>
     {columns.owner&&<td data-task-column="owner" className="px-3 py-2"><TaskOwnerAvatar name={item.owner??"Não atribuído"} src={item.ownerAvatarUrl}/></td>}
     {columns.status&&<td data-task-column="status" className="p-0">{statusControl(item)}</td>}
     {columns.priority&&<td data-task-column="priority" className="p-0"><TaskPriorityCell value={item.priority}/></td>}
     {columns.due&&<td data-task-column="due" className="px-3 py-2 text-xs text-[#525B70]"><span className="inline-flex items-center gap-1.5">{tabler("calendar-week",15)}{relativeDate(item.dueDate)}</span>{item.assignments?.some(a=>isClientActionOverdue(a.status,a.dueDate,today()))&&<span className="mt-0.5 flex items-center gap-1 whitespace-nowrap font-semibold text-[#A91F2B]">{tabler("alert-circle",13)} Prazo vencido</span>}</td>}
    </tr>)}</Fragment>)}</tbody>
   </table></div>:
   <div className="rv-work-board" aria-label="Quadro Kanban">{visibleStatuses.map(col=><OperationalBoardColumn key={col.id} name={col.name} color={col.color} count={filtered.filter(x=>(x.status??"planned")===col.id).length}>{paged.filter(x=>(x.status??"planned")===col.id).map(item=><article key={item.projectKey+":"+item.id} className="rounded-xl border border-[#E2E6ED] bg-white p-3"><button type="button" onClick={()=>openRow(item)} className="w-full cursor-pointer text-left text-[13px] font-medium leading-5 text-[#283247] hover:text-[#0060B9]">{item.title}</button>{!item.approval&&(item.assignments?item.assignments.map(a=><UnreadConversationBadge key={a.id} projectId={item.projectKey} resourceType="assignment" resourceId={a.id} onOpen={()=>openRow({...item,assignments:[a,...item.assignments!.filter(other=>other.id!==a.id)]})}/>):<UnreadConversationBadge projectId={item.projectKey} resourceType="task" resourceId={item.id} onOpen={()=>openRow(item)}/>)}{item.assignments?.[0]?.relatedContentTitle&&<p className="mt-1 break-words text-xs text-[#525B70]">{item.assignments[0].relatedContentTitle}</p>}{(item.assignments||item.approval)&&<p className="mt-1 text-xs text-[#697386]">{item.projectTitle}</p>}{item.description?.trim()&&<span aria-label="Descrição preenchida" title="Descrição preenchida" className="mt-2 inline-flex text-[#8B95A5]">{tabler("align-left")}</span>}<div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#EFF0F4] pt-2"><span title={item.owner||"Não atribuído"} className="inline-flex h-7 w-7 items-center justify-center">{item.owner?<TaskAvatar name={item.owner} src={item.ownerAvatarUrl} size={25}/>:tabler("user")}</span><span className="inline-flex min-h-7 items-center gap-1 rounded-md border border-[#E8EAF0] px-1.5 text-[11px] text-[#596579]">{tabler("calendar-week",14)}{relativeDate(item.dueDate)}{item.assignments?.some(a=>isClientActionOverdue(a.status,a.dueDate,today()))&&<span className="ml-1 font-semibold text-[#9C3340]">{tabler("alert-circle",14)} Prazo vencido</span>}</span><TaskPriorityCell value={item.priority} compact/></div></article>)}</OperationalBoardColumn>)}</div>}
   {compactOverdue&&filtered.length>pageSize&&<p className="mt-2 text-xs">Exibindo {pageSize} de {filtered.length} atividades atrasadas.</p>}
   {!compactOverdue&&filtered.length>pageSize&&<nav aria-label="Paginação das tarefas" className="mt-4 flex justify-end gap-2"><button type="button" disabled={currentPage<=1} onClick={()=>setPage(v=>Math.max(1,v-1))} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Anterior</button><span className="py-2 text-xs">Página {currentPage} de {Math.ceil(filtered.length/pageSize)}</span><button type="button" disabled={currentPage>=Math.ceil(filtered.length/pageSize)} onClick={()=>setPage(v=>v+1)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Próxima</button></nav>}
  </section>
  {selected?.assignments?.[0]&&assignmentUserId&&markStatus&&<ClientResponsibilityDialog
   key={selected.assignments[0].id} item={selected.assignments[0]} title={selected.title} owner={selected.owner??"Cliente"}
   avatar={selected.ownerAvatarUrl} userId={assignmentUserId} focusDelivery={focusDelivery} onClose={()=>setSelected(null)} onStatus={markStatus}
   sharedChecklist={selected.sharedOrigin?.checklist?.length?<SharedTaskChecklist task={{...selected.sharedOrigin,progress:undefined}}/>:undefined}/>}
  {selected&&!selected.virtualAssignment&&<div className="fixed inset-0 z-[130] flex items-center justify-center p-2 sm:p-5"><button type="button" aria-label="Fechar detalhes" className="absolute inset-0 bg-[#090D1C]/60" onClick={()=>setSelected(null)}/><section role="dialog" aria-modal="true" aria-label={"Detalhes da tarefa "+selected.title} className="rv-ds-dialog rv-work-dialog relative z-10 flex h-[min(94dvh,940px)] w-full max-w-[1340px] flex-col overflow-hidden rounded-2xl border border-[#E3E6ED] bg-white text-[#293144] shadow-2xl"><DialogFocus onClose={()=>setSelected(null)}/><header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E5E9F1] px-5 py-3"><div><p className="inline-flex items-center gap-2 text-xs font-medium text-[#697386]">{tabler("list-check",15)} Detalhes da tarefa</p></div><button type="button" aria-label="Fechar" onClick={()=>setSelected(null)} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E3E7F0]">{tabler("x",18)}</button></header><OperationalRecordLayout key={selected.projectKey+":"+selected.id} conversation={conversationEnabled?<ProjectConversation key={selected.projectKey+":"+selected.id} projectId={selected.projectKey} resourceType="task" resourceId={selected.id}/>:undefined}><div className="space-y-5"><div><h2 className="text-[21px] font-semibold leading-snug tracking-tight text-[#252B3A] sm:text-[23px]">{selected.title}</h2><p className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-[#687487]">{tabler("folder",15)} {selected.projectTitle}</p></div><div className="grid grid-cols-1 gap-x-6 gap-y-3 py-2 text-xs sm:grid-cols-2"><div className="flex min-w-0 items-center gap-3"><span className="w-20 shrink-0 text-[#697386]">Situação</span><span className="inline-flex items-center gap-2 font-semibold text-[#323647]"><span className="h-2 w-2 rounded-full" style={{backgroundColor:statusColor(selected.status)}}/>{rowStatus(selected)}</span></div><div className="flex min-w-0 items-center gap-3"><span className="w-20 shrink-0 text-[#697386]">Responsável</span><span className="inline-flex min-w-0 items-center gap-2 font-semibold text-[#323647]"><TaskAvatar name={selected.owner||"Não atribuído"} src={selected.ownerAvatarUrl} size={26}/><span className="truncate">{selected.owner||"Não atribuído"}</span></span></div><div className="flex min-w-0 items-center gap-3"><span className="w-20 shrink-0 text-[#697386]">Prioridade</span><span className="inline-flex items-center gap-2 font-semibold text-[#323647]"><span style={{color:priorityInfo(selected.priority).color}}>{tabler("flag",16)}</span>{priorityInfo(selected.priority).name}</span></div><div className="flex min-w-0 items-center gap-3"><span className="w-20 shrink-0 text-[#697386]">Prazo</span><span className="inline-flex items-center gap-2 rounded-md border border-[#E3E7F0] bg-white px-3 py-2 font-medium text-[#323647]">{prettyDate(selected.dueDate)}{tabler("calendar-week",16)}</span></div>{selected.launchDate&&<div className="flex items-center gap-3"><span className="w-20 shrink-0 text-[#697386]">Lançamento</span><span className="inline-flex items-center gap-2 rounded-md border border-[#E3E7F0] bg-white px-3 py-2 font-medium text-[#323647]">{prettyDate(selected.launchDate)}{tabler("calendar-week",16)}</span></div>}</div>{!selected.virtualAssignment&&<><section><h3 className="text-sm font-semibold">Descrição da tarefa</h3><p className="rv-ui3-task-description mt-3 whitespace-pre-wrap break-words rounded-xl border p-4 text-sm leading-7">{selected.description||"Sem descrição compartilhada."}</p></section><section className="space-y-2"><h3 className="text-sm font-semibold">Materiais</h3>{safeLink(selected.driveUrl)&&<a href={safeLink(selected.driveUrl)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-[#E3E7F0] px-3 py-2 text-xs font-medium text-[#0060B9] underline underline-offset-2 hover:text-[#0060B9] focus-visible:outline-2 focus-visible:outline-[#0060B9] focus-visible:outline-offset-2 dark:text-[#93C5FD] hover:bg-[#E5F1FF]">{tabler("external-link",15)} Abrir material</a>}{safeLink(selected.referenceUrl)&&<a href={safeLink(selected.referenceUrl)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-[#E3E7F0] px-3 py-2 text-xs font-medium text-[#0060B9] underline underline-offset-2 hover:text-[#0073EA] focus-visible:outline-2 focus-visible:outline-[#0060B9] focus-visible:outline-offset-2 dark:text-[#93C5FD]">{tabler("external-link",15)} Abrir referência</a>}</section><SharedTaskChecklist task={selected}/></>}</div></OperationalRecordLayout></section></div>}
 </div>;
}
