"use client";
import {Fragment} from "react";
import {moveClientAction} from "@/Components/shared/ClientActionJourney";
import ChecklistEditor from "@/Components/shared/ChecklistEditor";
import {UnreadConversationBadge} from "@/Components/shared/UnreadConversations";

import {announceOperationalChange} from "@/hooks/usePortalRefresh";
import {clientTaskVisible,projectClientTask} from "@/lib/security/clientTaskPolicy";
import TaskClientSharingFields from "./TaskClientSharingFields";
import {taskPriorityFlags} from "@/lib/operations/taskPriority";

import {OperationalMetric} from "@/Components/shared/OperationalMetric";
import {TaskPriorityCell,TaskStatusCell} from "@/Components/shared/TaskCenterCells";
import {useEffect,useId,useMemo,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import type {ExecutionItem,ExecutionChecklistItem} from "@/Components/cliente/ProjectTimeline";
import type {AgendaItem} from "@/Components/admin/OperationalAgenda";
import type {EditorialItem} from "@/Components/cliente/EditorialCalendar";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {TaskAvatar,TaskDropdown,TaskDueDateCell,TaskOwnerAvatar} from "@/Components/admin/TaskGridCells";
import {taskPrerequisites} from "@/lib/operations/taskPrerequisites";
import {approvalPhaseLabels,matchesOverviewDeadline,type ApprovalCenterRow} from "@/lib/overview/model";
import {groupTaskRows} from "@/lib/operations/taskGrouping";
import {validateTaskDates} from "@/lib/workflow/ui3OperationalContracts";
import DialogFocus from "@/Components/ui/DialogFocus";
import {request} from "@/lib/operations/api";
import {OperationalRecordLayout,OperationalActivities,OperationalBoardColumn,useBoardDrag,OperationalSection,OperationalViewSwitcher,SubtaskCreation,UnifiedSubtaskList} from "@/Components/shared/OperationalWorkspace";
import ProjectConversation from "@/Components/shared/ProjectConversation";
import type {PreparedClientAction} from "@/lib/workflow/clientActionsContract";
import {clientActionColor,isClientActionOverdue,teamJourneyLabels} from "@/lib/workflow/clientActionsContract";
import {clientEnvironmentHref} from "@/Components/admin/ClientEnvironmentShell";
import ClientActionCreate from "@/Components/admin/ClientActionCreate";
import {StrategistAssignmentDetails,StrategistStatusCell,setAssignmentPriority,useStrategistAssignments,type AssignmentIntent,type ProjectAssignment} from "./StrategistAssignments";
import {assignmentLabels} from "@/Components/cliente/ClientActionDeliveryPanel";
import ClientActionReviewPanel from "@/Components/admin/ClientActionReviewPanel";
type Client={id:string;name:string;slug:string;cover_image_url?:string|null};
export type TaskProject={id:string;title:string;status?:string;updated_at:string;data:{executionTimeline?:ExecutionItem[];operationalAgenda?:AgendaItem[];editorialCalendar?:EditorialItem[]}|null;clients:Client|Client[]|null};
type Status="planned"|"in_progress"|"blocked"|"completed"|"cancelled";
type Priority="low"|"normal"|"high"|"urgent";
const flagColors:Record<Priority,string>={urgent:taskPriorityFlags.urgent.color,high:taskPriorityFlags.high.color,normal:taskPriorityFlags.normal.color,low:taskPriorityFlags.low.color};
const validHttps=(value:string)=>{if(!value.trim())return true;try{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&value.length<=2048;}catch{return false;}};

const statuses:{id:Status;name:string;chip:string;bar:string}[]=[
 {id:"planned",name:"Pendente",chip:"bg-[#EDF0F6] text-[#4A5368]",bar:"bg-[#C4C4C4]"},
 {id:"in_progress",name:"Em andamento",chip:"bg-[#FFF1D4] text-[#875400]",bar:"bg-[#FDAB3D]"},
 {id:"blocked",name:"Aguardando",chip:"bg-[#E3EEFF] text-[#1D4F9C]",bar:"bg-[#579BFC]"},
 {id:"completed",name:"Concluída",chip:"bg-[#DFF6E7] text-[#176F40]",bar:"bg-[#00C875]"},
 {id:"cancelled",name:"Cancelada",chip:"bg-[#F3E8EA] text-[#995666]",bar:"bg-[#838B98]"}
];
const priorities:{id:Priority;name:string;chip:string}[]=[
 {id:"urgent",name:"Urgente",chip:"bg-[#FFE4E6] text-[#AE183D]"},
 {id:"high",name:"Alta",chip:"bg-[#FFEBD7] text-[#A54B07]"},
 {id:"normal",name:"Normal",chip:"bg-[#E5F1FF] text-[#0060B9]"},
 {id:"low",name:"Baixa",chip:"bg-[#E7F1FF] text-[#356DAA]"}
];
const getClient=(p:TaskProject)=>Array.isArray(p.clients)?p.clients[0]:p.clients;
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const formatted=(s?:string)=>s&&/^\d{4}-\d{2}-\d{2}$/.test(s)?`${s.slice(8,10)}/${s.slice(5,7)}`:"Sem prazo";
const relativeDue=(due?:string)=>{if(!due||!/^\d{4}-\d{2}-\d{2}$/.test(due))return "Sem prazo";const parse=(v:string)=>Date.UTC(Number(v.slice(0,4)),Number(v.slice(5,7))-1,Number(v.slice(8,10)));const delta=Math.round((parse(due)-parse(today()))/86400000);return delta===0?"Hoje":delta===-1?"Ontem":delta===1?"Amanhã":delta<0&&delta>=-6?"Há "+Math.abs(delta)+" dias":delta>1&&delta<=6?"Em "+delta+" dias":formatted(due);};
const isOpen=(t:ExecutionItem)=>t.status!=="completed"&&t.status!=="cancelled";
const buttonClass="rv-ds-control inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E3E6ED] bg-white px-3 py-2 text-xs font-semibold text-[#485368] transition-colors hover:border-[#B9D8F9] hover:bg-[#EAF3FF]";
type Item={task:ExecutionItem;project:TaskProject;client:Client|null;assignments?:ProjectAssignment[];originalTask?:ExecutionItem;approval?:ApprovalCenterRow};
function ProjectPicker({projects,value,onChange,allowAll=false,photos={}}:{projects:TaskProject[];value:string;onChange:(v:string)=>void;allowAll?:boolean;photos?:Record<string,string>}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState("");
 const pickerRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const close=(event:PointerEvent)=>{if(!pickerRef.current?.contains(event.target as Node))setOpen(false);};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){setOpen(false);pickerRef.current?.querySelector<HTMLButtonElement>("button")?.focus();}};document.addEventListener("pointerdown",close);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape);};},[open]);
 const current=projects.find(p=>p.id===value);
 const selectedName=current?(getClient(current)?.name??"Cliente"):(allowAll?"Todos os clientes":"Selecione o cliente");

 const sharesClient=(p:TaskProject)=>projects.filter(x=>getClient(x)?.id===getClient(p)?.id).length>1;
 const options=projects.filter(p=>((getClient(p)?.name??"Cliente")+" "+p.title).toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")));
 return <div ref={pickerRef} className="relative min-w-0">
  <button type="button" aria-label={allowAll?"Filtrar projeto":"Cliente da tarefa"} aria-expanded={open} aria-haspopup="listbox" className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg border border-[#DDE2ED] bg-white px-2.5 py-2 text-left hover:border-[#B8D7F8]" onClick={()=>{setOpen(v=>!v);setQuery("");}}>
   <TaskAvatar name={selectedName} src={current?photos[getClient(current)?.id??""]:null} size={32}/>
   <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{selectedName}</span>{current&&sharesClient(current)&&<span className="block truncate text-[11px] text-[#718096]">{current.title}</span>}</span><RotevoTablerIcon name={open?"chevron-up":"chevron-down"} size={17}/>
  </button>
  {open&&<div className="absolute left-0 top-full z-50 mt-1 w-full min-w-[245px] max-w-[440px] rounded-xl border border-[#DCE2EB] bg-white p-2 shadow-xl">
   <input autoFocus type="search" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setOpen(false);pickerRef.current?.querySelector<HTMLButtonElement>("button")?.focus();}else if(e.key==="ArrowDown"){e.preventDefault();pickerRef.current?.querySelector<HTMLElement>('[role="option"]')?.focus();}}} aria-label="Buscar cliente" placeholder="Buscar cliente..." className="mb-2 w-full rounded-lg border border-[#E0E4EC] p-2 text-sm"/>
   <div role="listbox" aria-label="Selecionar projeto" onKeyDown={event=>{
    const options=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'));
    const index=options.indexOf(document.activeElement as HTMLElement);
    const next=event.key==="ArrowDown"?(index+1)%options.length:event.key==="ArrowUp"?(index-1+options.length)%options.length:event.key==="Home"?0:event.key==="End"?options.length-1:null;
    if(next!==null&&options.length){event.preventDefault();options[next]?.focus();}
   }} className="max-h-56 overflow-y-auto">
    {allowAll&&<button type="button" role="option" aria-selected={value==="all"} onClick={()=>{onChange("all");setOpen(false);}} className="w-full cursor-pointer rounded-lg p-2 text-left text-xs hover:bg-[#EAF3FF]">Todos os projetos</button>}
    {options.map(p=>{const name=getClient(p)?.name??"Cliente";return <button type="button" role="option" aria-selected={value===p.id} key={p.id} onClick={()=>{onChange(p.id);setOpen(false);}} className={"flex w-full cursor-pointer items-center gap-2 rounded-lg p-2 text-left hover:bg-[#EAF3FF] "+(value===p.id?"bg-[#EAF3FF]":"")}><TaskAvatar name={name} src={photos[getClient(p)?.id??""]} size={32}/><span className="min-w-0"><span className="block truncate text-xs font-semibold">{name}</span>{sharesClient(p)&&<span className="block truncate text-[11px] text-[#718096]">{p.title}</span>}</span></button>;})}
    {!options.length&&<p className="p-2 text-xs text-[#718096]">Nenhum projeto encontrado.</p>}
   </div>
  </div>}
 </div>;
}
const keyOf=(item:Item)=>item.project.id+":"+item.task.id;
const primaryAssignment=(assignments?:ProjectAssignment[])=>assignments?.find(item=>item.status==="submitted")??assignments?.find(item=>item.status!=="validated")??assignments?.[0];
const activeProject=(project:TaskProject)=>!["archived","closed","cancelled"].includes(project.status??"");
const ownDeadline=(project:TaskProject,task:ExecutionItem,scope:Scope)=>activeProject(project)&&!!scope.userId&&task.ownerUserId===scope.userId&&matchesOverviewDeadline(task,scope.deadline,scope.day);


type Props = {projects:TaskProject[];onChanged:(id:string,data:TaskProject["data"],updatedAt:string)=>void;onOpenContent?:()=>void;onOpenAssignedContent?:(projectId:string,contentId:string)=>void;notificationTask?:{projectId:string;taskId:string;nonce:number;fromCampaign?:boolean;assignment?:boolean}|null;createRequest?:{nonce:number}|null;onCreateHandled?:()=>void};
type Scope = {title:string;deadline:"today"|"overdue";day:string;userId?:string|null;anchor:string;onOpenTasks?:()=>void};

function useTaskCenterSources(projects: TaskProject[], knownUserId?: string|null) {
 const [currentUserId,setCurrentUserId]=useState<string|null>(null);
 useEffect(()=>{if(knownUserId!==undefined)return;let active=true;void supabase.auth.getUser().then(({data})=>{if(active)setCurrentUserId(data.user?.id??null);});return()=>{active=false};},[knownUserId]);
 const [members,setMembers]=useState<{user_id:string;display_name:string;avatar_url?:string|null}[]>([]);
 const [clientPhotos,setClientPhotos]=useState<Record<string,string>>({});
 const [teamReady,setTeamReady]=useState(false);
 useEffect(()=>{let active=true;void (async()=>{
  const {data,error}=await supabase.from("team_members").select("user_id,display_name").eq("active",true).order("display_name");
  if(!active)return;
  setTeamReady(!error);setMembers(error?[]:(data??[]));
  try{
   const response=await request<{members:{user_id:string;display_name:string;avatar_url:string|null}[]}>("/api/team/directory");
   if(active&&response.members?.length){const photos=new Map(response.members.map(m=>[m.user_id,m.avatar_url]));setMembers(prev=>prev.map(m=>({...m,avatar_url:photos.get(m.user_id)??null}))); }
  }catch{/* A equipe continua utilizável sem a consulta opcional de avatares. */}
  try{
   const response=await request<{clients:{id:string;cover_image_url:string|null}[]}>("/api/admin/clients");
   if(!active)return;
   const direct=Object.fromEntries(response.clients.filter(x=>x.cover_image_url?.startsWith("https://")).map(x=>[x.id,x.cover_image_url!]));
   const refs=response.clients.filter(x=>x.cover_image_url?.startsWith("asset://")).map(x=>({id:x.id,asset:x.cover_image_url!.slice(8)}));
   if(refs.length){const resolved=await request<{links:Record<string,string>}>("/api/assets/resolve","POST",{ids:[...new Set(refs.map(x=>x.asset))]});refs.forEach(x=>{if(resolved.links[x.asset])direct[x.id]=resolved.links[x.asset];});}
   if(active)setClientPhotos(direct);
  }catch{/* Permissões limitadas mantêm iniciais como alternativa segura. */}
 })();return()=>{active=false};},[]);

 const assignments=useStrategistAssignments(projects,process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"&&process.env.NEXT_PUBLIC_ROTEVO_STRATEGIST_ASSIGNMENTS_ENABLED==="true");
 return {members,clientPhotos,teamReady,currentUserId:knownUserId===undefined?currentUserId:knownUserId,assignmentSource:assignments};
}

export default function CentralTarefas(props: Props) {
 const sources=useTaskCenterSources(props.projects);
 return <TaskCenter {...props} sources={sources}/>;
}

export function DailyTaskCenters({day,userId,onOpenTasks,approvals,onOpenApprovals,approvalsSource,executionUnavailable=false,...props}:Props&{day:string;userId:string|null;onOpenTasks?:()=>void;approvals:ApprovalCenterRow[];onOpenApprovals?:()=>void;executionUnavailable?:boolean;approvalsSource:"loading"|"ready"|"unavailable"|"forbidden"}) {
 const sources=useTaskCenterSources(props.projects,userId);
 const assignmentRows=sources.assignmentSource.rows.filter(row=>props.projects.some(project=>project.id===row.projectId&&activeProject(project)));
 const overviewStates=["pending","in_progress","submitted","in_review","correction_requested","validated"] as const;
 const dueCount=(deadline:Scope["deadline"])=>props.projects.reduce((count,project)=>count+(project.data?.executionTimeline??[]).filter(task=>ownDeadline(project,task,{title:"",day,deadline,userId,anchor:""})).length,0);
 const teamDueCount=(deadline:Scope["deadline"])=>props.projects.reduce((count,project)=>count+(activeProject(project)?(project.data?.executionTimeline??[]).filter(task=>!task.archivedAt&&!task.deletedAt&&matchesOverviewDeadline(task,deadline,day)).length:0),0);
 const [reviewCount,setReviewCount]=useState<number|"—">("—");
 const [reviewOpen,setReviewOpen]=useState(false);
 const unknown=sources.assignmentSource.loading||!!sources.assignmentSource.error;
 return <>
  <section aria-label="Indicadores operacionais" tabIndex={0} className="rv-aj-metrics">
   <OperationalMetric title="Para hoje (minhas)" icon="calendar-due" color="#2458C6" value={executionUnavailable?"-":dueCount("today")} href="#team-today"/>
   <OperationalMetric title="Atrasadas (minhas)" icon="alert-circle" color="#C91C29" value={executionUnavailable?"-":dueCount("overdue")} href="#team-overdue" emphasized/>
   <OperationalMetric title="Atrasadas (equipe)" icon="alert-circle" color="#C91C29" value={executionUnavailable?"-":teamDueCount("overdue")} href="/admin?section=tasks"/>
   <OperationalMetric title="Aprovações" icon="checklist" color="#885A07" value={typeof reviewCount==="number"&&approvalsSource==="ready"?reviewCount+approvals.length:"—"} href="#team-approvals"/>
  </section>
  <section aria-label="Responsabilidades dos clientes" tabIndex={0} className="rv-aj-metrics">
   {overviewStates.map(status=><OperationalMetric key={status} title={teamJourneyLabels[status]} icon={status==="validated"?"circle-check":"list-check"}
    color={({pending:"#676879",in_progress:"#916100",submitted:"#0060B9",in_review:"#7540A9",correction_requested:"#9B5008",validated:"#00854D"})[status]}
    value={unknown?"—":assignmentRows.filter(row=>row.status===status).length} compact/>)}
  </section>
  <TaskCenter {...props} sources={sources} scope={{title:"Para hoje",deadline:"today",day,userId,onOpenTasks,anchor:"team-today"}}/>
  <TaskCenter {...props} sources={sources} scope={{title:"Atrasadas",deadline:"overdue",day,userId,onOpenTasks,anchor:"team-overdue"}}/>
  <div id="team-approvals" tabIndex={-1} className="scroll-mt-4"><TaskCenter {...props} sources={sources} approvals={approvals} onOpenApprovals={onOpenApprovals} approvalsSource={approvalsSource}/><button type="button" className="rv-overview-action mt-2" aria-expanded={reviewOpen} onClick={()=>setReviewOpen(v=>!v)}>Revisar entregas dos clientes{typeof reviewCount==="number"?" ("+reviewCount+")":""}</button><div hidden={!reviewOpen}><ClientActionReviewPanel projects={props.projects.filter(activeProject)} onReviewed={sources.assignmentSource.refresh} onCount={setReviewCount}/></div></div>
 </>;
}


function TaskCenter({projects,onChanged,onOpenContent,onOpenAssignedContent,notificationTask,createRequest,onCreateHandled,scope,sources,approvals,onOpenApprovals,approvalsSource}:Props&{approvals?:ApprovalCenterRow[];onOpenApprovals?:()=>void;approvalsSource?:"loading"|"ready"|"unavailable"|"forbidden";scope?:Scope;sources:ReturnType<typeof useTaskCenterSources>}) {
 const id=useId();
 const [internalReviewCount,setInternalReviewCount]=useState<number|"—">("—");
 const embedded=!!scope||!!approvals;
 const title=scope?.title??(approvals?"Aprovações":"Central de tarefas");
 const {members,clientPhotos,teamReady,currentUserId,assignmentSource}=sources;
 const [projectId,setProjectId]=useState("all"),[owner,setOwner]=useState("all"),[status,setStatus]=useState("all"),[priority,setPriority]=useState("all");
 const [selectedSection,setSection]=useState<"active"|"completed"|"archived"|"trash">("active");
 const section=embedded?"active":selectedSection;
 const [completedWindow,setCompletedWindow]=useState<"7"|"30"|"90"|"all">("30");
 const [completionNow,setCompletionNow]=useState(()=>Date.now());
 useEffect(()=>{
  const refresh=()=>setCompletionNow(Date.now());
  window.addEventListener("focus",refresh);
  const timer=window.setInterval(refresh,60000);
  return()=>{window.removeEventListener("focus",refresh);window.clearInterval(timer);};
 },[]);
 const [page,setPage]=useState(1);
 const pageSize=20;
 const [mineOnly,setMineOnly]=useState(false);
 const [deadline,setDeadline]=useState<"all"|"today"|"overdue"|"upcoming">("all");
 const [periodMode,setPeriodMode]=useState<"due"|"completed">("due");
 const [periodMonth,setPeriodMonth]=useState("");
 const [query,setQuery]=useState(""),[showSearch,setShowSearch]=useState(false),[showFilters,setShowFilters]=useState(false);
 const [peopleOpen,setPeopleOpen]=useState(false),[columnsOpen,setColumnsOpen]=useState(false),[moreOpen,setMoreOpen]=useState(false);
 const anyMenuOpen=peopleOpen||columnsOpen||moreOpen||showFilters||showSearch;
 /* Menus flutuantes da barra: fecham ao clicar fora ou com Esc; filtros e buscas aplicados são preservados. */
 useEffect(()=>{
  if(!anyMenuOpen)return;
  const closeAll=()=>{setPeopleOpen(false);setColumnsOpen(false);setMoreOpen(false);setShowFilters(false);setShowSearch(false);};
  const outside=(event:PointerEvent)=>{const target=event.target as Element|null;if(target?.closest("[data-toolbar-root]"))return;closeAll();};
  const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")closeAll();};
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
 },[anyMenuOpen]);
 const [visibleColumns,setVisibleColumns]=useState({project:true,owner:true,status:true,priority:true,due:true,launch:true});
 const columnLabels={project:"Cliente",owner:"Responsável",status:"Situação",priority:"Prioridade",due:"Prazo",launch:"Lançamento"} as const;
 const columnKeys=Object.keys(columnLabels) as (keyof typeof columnLabels)[];
  const [view,setView]=useState<"list"|"board">("list"),[order,setOrder]=useState<"urgency"|"due"|"priority">("urgency");
 const [groupMode,setGroupMode]=useState<"client"|"project"|"flat">("client");
 /* Agrupado por cliente, o cabeçalho do grupo já identifica o cliente: a coluna Cliente some e as demais ocupam o espaço. */
 const showClientColumn=visibleColumns.project&&groupMode!=="client";
 const columnSpan=4+columnKeys.filter(key=>key==="project"?showClientColumn:visibleColumns[key]).length;
 const [collapsedGroups,setCollapsedGroups]=useState<Record<string,boolean>>({});
 const [selectedKeys,setSelectedKeys]=useState<string[]>([]);
 const [rowMenuKey,setRowMenuKey]=useState<string|null>(null);
 useEffect(()=>{const timer=window.setTimeout(()=>{setSelectedKeys([]);setRowMenuKey(null);},0);return()=>window.clearTimeout(timer);},[projectId,owner,status,priority,deadline,query,order,periodMonth,periodMode,mineOnly,view,groupMode]);
 useEffect(()=>{if(!rowMenuKey)return;const close=(e:PointerEvent)=>{if(!(e.target as HTMLElement).closest?.("[data-task-actions]"))setRowMenuKey(null);};const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setRowMenuKey(null);};document.addEventListener("pointerdown",close);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",escape);};},[rowMenuKey]);
 const [working,setWorking]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const blankDraft=()=>({preparedClientAction:undefined as PreparedClientAction|undefined,title:"",projectId:"",ownerUserId:"",priority:"normal" as Priority,dueDate:"",launchDate:"",description:"",status:"planned" as Status,driveUrl:"",referenceUrl:"",checklist:[] as ExecutionChecklistItem[],dependencies:[] as string[]});
 const [creating,setCreating]=useState(false),[draft,setDraft]=useState(blankDraft);
 const [quickOpen,setQuickOpen]=useState(false),[quickTitle,setQuickTitle]=useState(""),[quickProjectId,setQuickProjectId]=useState("");
 const [newChecklistText,setNewChecklistText]=useState("");
 const [advanced,setAdvanced]=useState(false);
 const [approvalRows,setApprovalRows]=useState<{project_id:string;content_id:string;content_version:string;decision:string;comment:string|null;decided_at:string}[]>([]);
 const [approvalUnavailable,setApprovalUnavailable]=useState(false);
 const [detailKey,setDetailKey]=useState<string|null>(null);
 const [detailDraft,setDetailDraft]=useState<{title:string;description:string;driveUrl:string;referenceUrl:string;dueDate:string;launchDate:string;visibleToClient:boolean;clientVisibility:"project"|"confidential"|"internal";clientConfidentialReason:string;clientSummary:string;clientDescriptionApproved:boolean;checklist:ExecutionChecklistItem[];dependencies:string[]}|null>(null);
 const [detailChecklistText,setDetailChecklistText]=useState("");
 const tasks=useMemo<Item[]>(()=>projects.flatMap(project=>(Array.isArray(project.data?.executionTimeline)?project.data.executionTimeline:[])
  .filter(task=>task&&typeof task.id==="string"&&typeof task.title==="string")
  .map(task=>({task,project,client:getClient(project)??null}))),[projects]);
 const [assignmentKey,setAssignmentKey]=useState<string|null>(null);
 const displayTasks=useMemo(()=>{
  if(scope)return tasks;
  if(approvals)return approvals.flatMap(approval=>{
   const project=projects.find(project=>project.id===approval.projectId);
   if(!project)return [];
   return [{approval,project,client:getClient(project)??null,task:{id:approval.phase+":"+approval.id,title:approval.title,status:"blocked" as const,priority:approval.priority,dueDate:approval.dueDate}}] as Item[];
  });
  const rows=new Map(tasks.map(item=>[keyOf(item),item]));
  const byProject=new Map(projects.map(project=>[project.id,project]));
  for(const assignment of assignmentSource.rows){
   const project=byProject.get(assignment.projectId);
   if(!project)continue;
   const native=assignment.resourceType==="task"?tasks.find(item=>item.project.id===project.id&&item.task.id===assignment.resourceId):undefined;
   const content=assignment.resourceType==="content"?project.data?.editorialCalendar?.find(item=>item.id===assignment.resourceId):undefined;
   if(native?.task.deletedAt||native?.task.archivedAt||native?.task.status==="cancelled"||content?.deletedAt||content?.archivedAt)continue;
   const id=assignment.status==="cancelled"?"client-assignment:"+assignment.id:native?.task.id??"client-assignment:"+assignment.id;
   const key=project.id+":"+id;
   const items=[...(rows.get(key)?.assignments??[]),assignment];
   const primary=primaryAssignment(items)!;
   const stage:Record<string,Status>={pending:"planned",in_progress:"in_progress",correction_requested:"in_progress",submitted:"blocked",in_review:"blocked",validated:"completed",cancelled:"cancelled"};
   const client=getClient(project)??null;
   rows.set(key,{project,client,assignments:items,originalTask:native?.task,task:{
    ...native?.task,id,title:native?.task.title??[assignmentLabels[assignment.actionType]??"Atribuição",content?.title].filter(Boolean).join(" · "),
    owner:primary.responsible??client?.name??"Cliente",ownerUserId:primary.clientUserId,
    priority:primary.priority??undefined,dueDate:primary.dueDate??native?.task.dueDate,
    completedAt:primary.completedAt??undefined,status:stage[primary.status]??"planned",
   }});
  }
  return [...rows.values()];
 },[tasks,projects,assignmentSource.rows,approvals,scope]);
 const [inlineAssignment,setInlineAssignment]=useState<{id:string;intent?:AssignmentIntent}>();
 const assignmentDetail=displayTasks.find(item=>keyOf(item)===assignmentKey);
 const selected=tasks.find(x=>x.project.id+":"+x.task.id===detailKey);
 const detailBaseline=useRef("");
 const openDetails=(x:Item)=>{
  const sharedDescription=x.task.clientDescriptionApproved===true?undefined:projectClientTask(x.task)?.description;
  setDetailKey(x.project.id+":"+x.task.id);const snapshot={title:x.task.title,description:x.task.description??"",driveUrl:x.task.driveUrl??"",referenceUrl:x.task.referenceUrl??"",dueDate:x.task.dueDate??"",launchDate:x.task.launchDate??"",visibleToClient:clientTaskVisible(x.task),clientVisibility:x.task.clientVisibility??"project",clientConfidentialReason:x.task.clientConfidentialReason??"",clientDescriptionApproved:x.task.clientDescriptionApproved===true,clientSummary:x.task.clientSummary??(typeof sharedDescription==="string"?sharedDescription:""),checklist:x.task.checklist??[],dependencies:x.task.dependencies??[]};detailBaseline.current=JSON.stringify(snapshot);setDetailDraft(snapshot);setError("");};
 const canLeaveDetails=()=>JSON.stringify(detailDraft)===detailBaseline.current||window.confirm("Descartar as alterações não salvas da tarefa?");
 const parent=selected?.task.operationalParent;
 const parentTask=parent?.type==="task"?tasks.find(row=>row.project.id===selected?.project.id&&row.task.id===parent.id&&!row.task.archivedAt&&!row.task.deletedAt):undefined;
 const parentContent=parent?.type==="content"?selected?.project.data?.editorialCalendar?.find(row=>row.id===parent.id&&!row.archivedAt&&!row.deletedAt):undefined;
 const origin=parentTask?{label:parentTask.task.title,open:()=>{if(canLeaveDetails())openDetails(parentTask);}}:parentContent&&selected?{
  label:parentContent.title,open:onOpenAssignedContent?()=>{if(canLeaveDetails())onOpenAssignedContent(selected.project.id,parentContent.id);}:undefined
 }:undefined;
 const focusedNotice=useRef<number|null>(null);
 /* Menu Criar da barra superior: abre o formulário existente de criação de tarefa. */
 useEffect(()=>{if(!createRequest||scope||approvals||!projects.length)return;const timer=window.setTimeout(()=>{setDraft({...blankDraft(),projectId:projectId!=="all"?projectId:projects.length===1?projects[0].id:""});setNewChecklistText("");setAdvanced(false);setCreating(true);setError("");onCreateHandled?.();},0);return()=>window.clearTimeout(timer);// eslint-disable-next-line react-hooks/exhaustive-deps
 },[createRequest?.nonce,projects.length]);
 useEffect(()=>{if(!notificationTask||focusedNotice.current===notificationTask.nonce)return;
  if(notificationTask.assignment){
   const assignment=displayTasks.find(x=>x.project.id===notificationTask.projectId&&x.assignments?.some(item=>item.id===notificationTask.taskId));
   if(!assignment)return;
   const timer=window.setTimeout(()=>{focusedNotice.current=notificationTask.nonce;setAssignmentKey(keyOf(assignment));},0);
   return()=>window.clearTimeout(timer);
  }
  const target=tasks.find(x=>x.project.id===notificationTask.projectId&&x.task.id===notificationTask.taskId&&(notificationTask.fromCampaign||clientTaskVisible(x.task))&&!x.task.archivedAt&&!x.task.deletedAt);if(!target)return;const timer=window.setTimeout(()=>{focusedNotice.current=notificationTask.nonce;setProjectId(target.project.id);setSection("active");openDetails(target);},0);return()=>window.clearTimeout(timer);},[notificationTask,tasks,displayTasks]);
 const deferApprovalRows=embedded&&!selected;
 const linkedContent=selected?(selected.project.data?.editorialCalendar??[]).filter(item=>item.relatedTaskId===selected.task.id&&!item.deletedAt&&!item.archivedAt):[];
 useEffect(()=>{let mounted=true;const pairs=deferApprovalRows?[]:projects.flatMap(p=>(p.data?.editorialCalendar??[]).filter(i=>i.relatedTaskId&&!i.deletedAt&&!i.archivedAt).map(()=>p.id));const ids=[...new Set(pairs)];if(!ids.length){void Promise.resolve().then(()=>{if(mounted){setApprovalRows([]);setApprovalUnavailable(false);}});return()=>{mounted=false;};}void (async()=>{const {data,error}=await supabase.from("editorial_approvals").select("project_id,content_id,content_version,decision,comment,decided_at").in("project_id",ids).order("decided_at",{ascending:false}).limit(150);if(mounted){setApprovalUnavailable(!!error);setApprovalRows(error?[]:(data??[]));}})();return()=>{mounted=false};},[projects,deferApprovalRows]);
 const owners=useMemo(()=>[...new Set(displayTasks.map(x=>x.task.owner?.trim()).filter((x):x is string=>!!x))].sort(),[displayTasks]);
 const appointments=useMemo(()=>projects.flatMap(project=>(Array.isArray(project.data?.operationalAgenda)?project.data.operationalAgenda:[])
  .filter(item=>item&&item.status==="planned"&&typeof item.date==="string"&&typeof item.title==="string")
  .map(appointment=>({appointment,project,client:getClient(project)}))),[projects]);
 const todayAppointments=appointments.filter(x=>x.appointment.date===today()).sort((a,b)=>(a.appointment.time??"23:59").localeCompare(b.appointment.time??"23:59"));
 const filtered=useMemo(()=>displayTasks.filter(({task,project,client,originalTask,assignments})=>
  (!scope||((!assignments||!!originalTask)&&ownDeadline(project,originalTask??task,scope)))&&
  (section==="trash"?!!task.deletedAt:!task.deletedAt&&(section==="archived"?!!task.archivedAt:!task.archivedAt&&(section==="active"?(view==="board"||isOpen(task)||(task.status==="cancelled"&&status==="cancelled")):task.status==="completed")))&&
  (section!=="completed"||completedWindow==="all"||!!task.completedAt&&new Date(task.completedAt).getTime()>=completionNow-Number(completedWindow)*86400000)&&
  (projectId==="all"||project.id===projectId)&&
  (!mineOnly||(!!currentUserId&&task.ownerUserId===currentUserId))&&
  (owner==="all"||(owner==="unassigned"?!task.owner?.trim():task.owner?.trim()===owner))&&
  (section!=="active"||status==="all"||(task.status??"planned")===status)&&
  (!periodMonth||(periodMode==="due"?task.dueDate?.startsWith(periodMonth):task.status==="completed"&&typeof task.completedAt==="string"&&task.completedAt.slice(0,7)===periodMonth))&&
  (priority==="all"||(assignments?task.priority??"none":task.priority??"normal")===priority)&&
  (deadline==="all"||(deadline==="today"?task.dueDate===today()&&isOpen(task):deadline==="overdue"?assignments?assignments.some(item=>isClientActionOverdue(item.status,item.dueDate,today())):!!task.dueDate&&task.dueDate<today()&&isOpen(task):!!task.dueDate&&task.dueDate>today()&&isOpen(task)))&&
  (`${task.title} ${project.title} ${client?.name??""} ${task.owner??""}`.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")))
 ).sort((a,b)=>{
  const weights:Record<Priority,number>={urgent:0,high:1,normal:2,low:3};
  const priorityScore=(t:ExecutionItem)=>t.priority?weights[t.priority]:4;
  const dateScore=(t:ExecutionItem)=>t.dueDate??"9999-99-99";
  const openScore=(t:ExecutionItem)=>isOpen(t)?0:1;
  const urgencyScore=(t:ExecutionItem)=>!isOpen(t)?4:t.dueDate&&t.dueDate<today()?0:t.status==="blocked"?1:t.dueDate===today()?2:3;
  if(section==="completed")return (b.task.completedAt??"").localeCompare(a.task.completedAt??"");
  if(section==="archived")return (b.task.archivedAt??"").localeCompare(a.task.archivedAt??"");
  return openScore(a.task)-openScore(b.task)+(order==="priority"?priorityScore(a.task)-priorityScore(b.task)||dateScore(a.task).localeCompare(dateScore(b.task)):
   order==="due"?dateScore(a.task).localeCompare(dateScore(b.task))||priorityScore(a.task)-priorityScore(b.task):
   urgencyScore(a.task)-urgencyScore(b.task)||priorityScore(a.task)-priorityScore(b.task)||dateScore(a.task).localeCompare(dateScore(b.task)));
 }),[displayTasks,projectId,owner,status,priority,deadline,query,order,periodMonth,periodMode,mineOnly,currentUserId,section,completedWindow,completionNow,view,scope]);
 const pages=view==="board"?1:Math.max(1,Math.ceil(filtered.length/pageSize));
 const paginated=view==="board"?filtered:filtered.slice((Math.min(page,pages)-1)*pageSize,Math.min(page,pages)*pageSize);
 const groupedTaskRows=groupTaskRows(paginated,collapsedGroups,groupMode);
 const selectedItems=tasks.filter(item=>selectedKeys.includes(keyOf(item)));
 const selectablePage=paginated.filter(item=>!item.assignments&&!item.approval);
 const allPageSelected=selectablePage.length>0&&selectablePage.every(item=>selectedKeys.includes(keyOf(item)));
 const groupColor=(id:string)=>{if(scope)return scope.deadline==="overdue"?"var(--rv3-orange,#FDAB3D)":"#0073EA";if(approvals)return "var(--rv3-approval,#FFCB00)";let h=0;for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))>>>0;return ["#0073EA","#3289CE","#279D81","#D58B3E","#C0658E"][h%5];};
 async function persist(project:TaskProject,nextTasks:ExecutionItem[],key:string,success:string){
  if(working)return false;
  setWorking(key);setError("");setNotice("");
  try{
   const {data:session,error:authError}=await supabase.auth.getSession();
   const token=session.session?.access_token;
   if(authError||!token)throw new Error("Sessão expirada. Entre novamente.");
   const response=await fetch("/api/admin/project/update",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({projectId:project.id,expectedUpdatedAt:project.updated_at,data:{...(project.data??{}),executionTimeline:nextTasks}}),cache:"no-store"});
   if(response.status===409)throw new Error("O projeto mudou em outra sessão. Atualize a página para evitar sobrescrever alterações.");
   if(!response.ok)throw new Error("Não foi possível salvar a tarefa. Verifique as permissões.");
   const result=await response.json();
   if(!result?.project||typeof result.project.updated_at!=="string")throw new Error("Não foi possível confirmar a gravação.");
   onChanged(project.id,result.project.data as TaskProject["data"],result.project.updated_at);announceOperationalChange();
   setNotice(success);
   return true;
  }catch(e){setError(e instanceof Error?e.message:"Falha de conexão.");return false;}
  finally{setWorking("");}
 }
 async function updateTask(project:TaskProject,task:ExecutionItem,patch:Partial<ExecutionItem>){
  if(approvals)return false;
  const timeline=project.data?.executionTimeline??[];
  if(validateTaskDates({...task,...patch}).length){setError("Prazo e lançamento precisam ser datas válidas; o prazo não pode ser posterior ao lançamento.");return false;}
  const next=patch.status??task.status??"planned";
  if(next==="completed"&&(task.dependencies??[]).some(id=>timeline.find(t=>t.id===id)?.status!=="completed")){setError("Conclua os pré-requisitos antes desta tarefa.");return false;}
  if(next!=="completed"&&task.status==="completed"&&timeline.some(t=>t.status==="completed"&&(t.dependencies??[]).includes(task.id))){setError("Reabra primeiro as tarefas que dependem desta.");return false;}
  const completionPatch=patch.status!==undefined?{completedAt:next==="completed"?(task.status==="completed"?task.completedAt:new Date().toISOString()):undefined}:{};

  const changed=Object.keys(patch).filter(k=>JSON.stringify(task[k as keyof ExecutionItem])!==JSON.stringify(patch[k as keyof ExecutionItem]));
  if(!changed.length)return false;
  const log=[...(task.activityLog??[]),{at:new Date().toISOString(),summary:"Alteração: "+changed.map(k=>({status:"situação",priority:"prioridade",owner:"responsável",dueDate:"prazo",checklist:"checklist"} as Record<string,string>)[k]??k).join(", ")}].slice(-100);
  return persist(project,timeline.map(t=>t.id===task.id?{...t,...patch,...completionPatch,activityLog:log}:t),project.id+":"+task.id,"Tarefa atualizada.");
 }
 async function bulkUpdate(action:"archive"|"trash"|"restoreArchive"|"restoreTrash"){
  const wanted=selectedItems.filter(x=>action==="archive"?!x.task.archivedAt&&!x.task.deletedAt:action==="trash"?!x.task.deletedAt:action==="restoreTrash"?!!x.task.deletedAt:!!x.task.archivedAt&&!x.task.deletedAt);
  if(!wanted.length)return;
  const labels={archive:"Arquivar",trash:"Enviar para a Lixeira",restoreArchive:"Restaurar do Arquivo",restoreTrash:"Restaurar da Lixeira"};
  if(!window.confirm(labels[action]+" "+wanted.length+" tarefa(s)?"))return;
  const group=[...new Set(wanted.map(x=>x.project.id))];
  let okCount=0;
  for(const id of group){
   const target=projects.find(p=>p.id===id);
   if(!target)continue;
   const ids=new Set(wanted.filter(x=>x.project.id===id).map(x=>x.task.id));
   const stamp=new Date().toISOString();
   const next=(target.data?.executionTimeline??[]).map(task=>!ids.has(task.id)?task:action==="archive"?{...task,archivedAt:stamp}:action==="trash"?{...task,deletedAt:stamp}:action==="restoreArchive"?{...task,archivedAt:undefined}:{...task,deletedAt:undefined});
   const ok=await persist(target,next,id+":bulk-"+action,labels[action]+": "+ids.size+" tarefa(s).");
   if(!ok)break;
   okCount+=ids.size;
   setSelectedKeys(prev=>prev.filter(key=>!key.startsWith(id+":")));
  }
  if(okCount)setNotice(labels[action]+": "+okCount+" tarefa(s) atualizada(s)."+(okCount<wanted.length?" Algumas permaneceram sem alteração; confira o erro e tente novamente.":""));
 }
 async function createQuickTask(){
  const title=quickTitle.trim();
  const targetId=projectId!=="all"?projectId:quickProjectId;
  const project=projects.find(p=>p.id===targetId);
  if(!project){setError("Selecione o projeto da nova tarefa.");return;}
  if(title.length<3||title.length>140){setError("O título precisa ter entre 3 e 140 caracteres.");return;}
  if(working)return;
  const task:ExecutionItem={id:crypto.randomUUID(),title,description:"",kind:"task",status:"planned",priority:"normal",owner:"",ownerUserId:"",dueDate:"",driveUrl:"",referenceUrl:"",checklist:[],dependencies:[],visibleToClient:true,clientVisibility:"internal",clientProjectionVersion:1,clientSummary:"",activityLog:[{at:new Date().toISOString(),summary:"Tarefa criada"}]};
  const ok=await persist(project,[...(project.data?.executionTimeline??[]),task],project.id+":quick-create","Tarefa criada no projeto selecionado.");
  if(ok){setQuickTitle("");setQuickOpen(false);reset();setSection("active");setView("list");setGroupMode("client");setCollapsedGroups({});setQuery(title);setShowSearch(true);setPage(1);setNotice("Tarefa criada e localizada. A busca mostra a nova tarefa.");}
 }
 async function createTask(){
  const project=projects.find(p=>p.id===draft.projectId);
  if(!project){setError("Selecione o cliente válido.");return;}
  if(draft.title.trim().length<3||draft.title.trim().length>140){setError("Informe um título entre 3 e 140 caracteres.");return;}
  if(draft.description.length>2000){setError("A descrição excede 2.000 caracteres.");return;}
  if(validateTaskDates({dueDate:draft.dueDate,launchDate:draft.launchDate}).length){setError("Prazo e lançamento precisam ser datas válidas; o prazo não pode ser posterior ao lançamento.");return;}
  if(!validHttps(draft.driveUrl)||!validHttps(draft.referenceUrl)){setError("Os links precisam usar HTTPS válido.");return;}
  if(draft.dependencies.some(id=>!taskPrerequisites(project.data?.executionTimeline??[]).some(t=>t.id===id))){setError("Pré-requisito inválido.");return;}
  const member=members.find(x=>x.user_id===draft.ownerUserId);
  if(draft.ownerUserId&&!member){setError("Escolha um responsável válido.");return;}
  const task:ExecutionItem={preparedClientAction:draft.preparedClientAction?.projectId===project.id?draft.preparedClientAction:undefined,id:crypto.randomUUID(),title:draft.title.trim(),description:draft.description.trim(),kind:"task",status:draft.status,priority:draft.priority,owner:member?.display_name??"",ownerUserId:member?.user_id??"",dueDate:draft.dueDate,launchDate:draft.launchDate||undefined,driveUrl:draft.driveUrl.trim(),referenceUrl:draft.referenceUrl.trim(),checklist:draft.checklist,dependencies:draft.dependencies,visibleToClient:true,clientProjectionVersion:1,clientSummary:"",activityLog:[{at:new Date().toISOString(),summary:"Tarefa criada"}]};
  const ok=await persist(project,[...(project.data?.executionTimeline??[]),task],project.id+":create","Tarefa criada no projeto selecionado.");
  if(ok){setCreating(false);setDraft(blankDraft());reset();setSection(draft.status==="completed"?"completed":"active");if(draft.status==="completed")setCompletedWindow("all");setView("list");setGroupMode("client");setCollapsedGroups({});setQuery(task.title);setShowSearch(true);setPage(1);setNotice("Tarefa criada e localizada. A busca mostra a nova tarefa.");}
 }
 async function saveDetails(){
  if(!selected||!detailDraft)return;
  const title=detailDraft.title.trim(),driveUrl=detailDraft.driveUrl.trim();
  if(title.length<3||title.length>140){setError("O título deve ter entre 3 e 140 caracteres.");return;}
  if(detailDraft.description.length>2000){setError("A descrição deve ter no máximo 2.000 caracteres.");return;}
  if(!validHttps(driveUrl)||!validHttps(detailDraft.referenceUrl)){setError("Informe links HTTPS válidos.");return;}
  if(detailDraft.dependencies.some(id=>!(selected.task.dependencies??[]).includes(id)&&!taskPrerequisites(selected.project.data?.executionTimeline??[],selected.task.id).some(t=>t.id===id))){setError("Pré-requisito inválido.");return;}
  if(selected.task.status==="completed"&&detailDraft.dependencies.some(id=>selected.project.data?.executionTimeline?.find(t=>t.id===id)?.status!=="completed")){setError("Não é possível adicionar um pré-requisito pendente a uma tarefa concluída.");return;}
  if(validateTaskDates({dueDate:detailDraft.dueDate,launchDate:detailDraft.launchDate}).length){setError("Prazo e lançamento precisam ser datas válidas; o prazo não pode ser posterior ao lançamento.");return;}
  const patch:Partial<ExecutionItem>={title,description:detailDraft.description.trim(),driveUrl,referenceUrl:detailDraft.referenceUrl.trim(),checklist:detailDraft.checklist,dependencies:detailDraft.dependencies,dueDate:detailDraft.dueDate,launchDate:detailDraft.launchDate||undefined,visibleToClient:detailDraft.clientVisibility==="project",clientProjectionVersion:1,clientVisibility:detailDraft.clientVisibility,clientConfidentialReason:detailDraft.clientConfidentialReason,clientSummary:detailDraft.clientSummary,clientDescriptionApproved:detailDraft.clientDescriptionApproved};
  const changed=Object.keys(patch).filter(k=>JSON.stringify(selected.task[k as keyof ExecutionItem])!==JSON.stringify(patch[k as keyof ExecutionItem]));
  const log=changed.length?[...(selected.task.activityLog??[]),{at:new Date().toISOString(),summary:"Detalhes atualizados: "+changed.join(", ")}].slice(-100):selected.task.activityLog;
  const previous=selected.project.data?.executionTimeline??[];
  const ok=await persist(selected.project,previous.map(x=>x.id===selected.task.id?{...x,...patch,activityLog:log}:x),selected.project.id+":"+selected.task.id,"Detalhes da tarefa atualizados.");
  if(ok){setDetailKey(null);setDetailDraft(null);}
 }
 const reset=()=>{setPage(1);setProjectId("all");setOwner("all");setStatus("all");setPriority("all");setDeadline("all");setPeriodMode("due");setPeriodMonth("");setQuery("");setMineOnly(false);};
 const overdue=displayTasks.filter(x=>!x.task.archivedAt&&!x.task.deletedAt&&x.task.dueDate&&x.task.dueDate<today()&&isOpen(x.task)).length;
 const todayCount=displayTasks.filter(x=>!x.task.archivedAt&&!x.task.deletedAt&&x.task.dueDate===today()&&isOpen(x.task)).length;
 const activeFilterCount=[projectId!=="all",owner!=="all",status!=="all",priority!=="all",deadline!=="all",!!periodMonth,mineOnly].filter(Boolean).length;
 const hiddenColumnCount=columnKeys.filter(key=>!visibleColumns[key]).length;
 const statusOptions=statuses.map(s=>({value:s.id,label:s.name,color:clientActionColor(({planned:"pending",in_progress:"in_progress",blocked:"submitted",completed:"validated",cancelled:"cancelled"} as const)[s.id],true)}));

 const inlineStatus=(item:Item,compact=false)=>{
  const {project,task,approval}=item;
  const assigned=primaryAssignment(item.assignments);
  if(assigned)return <StrategistStatusCell item={assigned} title={task.title} userId={currentUserId}
   onPatch={assignmentSource.patch} compact={compact} onOpen={intent=>{setInlineAssignment({id:assigned.id,intent});setAssignmentKey(keyOf(item));}}/>;
  const current=statusOptions.find(option=>option.value===(task.status??"planned"))??statusOptions[0];
  const editable=!approval&&!working&&!task.archivedAt&&!task.deletedAt;
  return <TaskStatusCell label={"Situação de "+task.title} value={approval?approvalPhaseLabels[approval.phase]:current.label} color={current.color}
   compact={compact} choices={editable?statusOptions.filter(option=>option.value!==current.value).map(option=>({
    id:option.value,label:option.label,color:option.color,run:()=>updateTask(project,task,{status:option.value})
   })):[]}/>;
 };
 const inlinePriority=(item:Item,compact=false)=>{
  const {project,task,approval}=item;
  const assigned=primaryAssignment(item.assignments);
  return <TaskPriorityCell label={"Prioridade de "+task.title} value={assigned?assigned.priority:task.priority??(approval?undefined:"normal")} compact={compact}
   disabled={!!working||!!task.archivedAt||!!task.deletedAt}
   onChange={assigned?(currentUserId&&assigned.status!=="cancelled"?async priority=>{
    const saved=await setAssignmentPriority(assigned,priority,currentUserId);
    assignmentSource.patch(assigned.id,{priority:saved.priority});
   }:undefined):approval?undefined:priority=>updateTask(project,task,{priority})}/>;
 };
 /* Quadro único: situações internas e atividades do cliente são mapeadas para as mesmas colunas (sem duplicidade); os estados técnicos continuam separados nos dados. */
 const boardStageMap:Record<string,string>={planned:"pending",pending:"pending",in_progress:"in_progress",blocked:"waiting",submitted:"waiting",in_review:"in_review",correction_requested:"adjust",completed:"completed",validated:"completed",cancelled:"cancelled"};
 const boardStage=(item:Item)=>boardStageMap[primaryAssignment(item.assignments)?.status??item.task.status??"planned"]??"pending";
 const boardColumnsAll=[
  {id:"pending",name:"Pendente",color:clientActionColor("pending",true)},
  {id:"in_progress",name:"Em andamento",color:clientActionColor("in_progress",true)},
  {id:"waiting",name:"Aguardando",color:clientActionColor("submitted",true)},
  {id:"in_review",name:"Em revisão",color:clientActionColor("in_review",true)},
  {id:"adjust",name:"Em ajustes",color:clientActionColor("correction_requested",true)},
  {id:"completed",name:"Concluída",color:clientActionColor("validated",true)},
  {id:"cancelled",name:"Cancelada",color:clientActionColor("cancelled",true)}
 ];

 /* Arrastar e soltar: tarefas internas usam updateTask (dependências e conclusão preservadas); atividades do cliente só seguem
    as transições da equipe já existentes (iniciar, revisar) ou abrem o diálogo obrigatório de ajustes/validação. Nada contorna aprovação. */
 const internalColumnStatus:Record<string,Status>={pending:"planned",in_progress:"in_progress",waiting:"blocked",completed:"completed"};
 const itemByKey=(key:string)=>displayTasks.find(x=>keyOf(x)===key);
 const dragRefusal=(key:string,column:string):string|null=>{
  const item=itemByKey(key);if(!item)return "Cartão indisponível.";
  if(boardStage(item)===column)return null;
  if(item.approval)return "Aprovações são tratadas pelo fluxo de validação, não pelo Kanban.";
  if(item.task.archivedAt||item.task.deletedAt)return "Itens arquivados ou na lixeira não podem ser movidos.";
  if(working)return "Aguarde a gravação em andamento.";
  const assigned=primaryAssignment(item.assignments);
  if(assigned){
   if(!currentUserId)return "Sessão indisponível para mover atividades do cliente.";
   const ok=(assigned.status==="pending"&&column==="in_progress")||(assigned.status==="submitted"&&column==="in_review")||((assigned.status==="submitted"||assigned.status==="in_review")&&(column==="adjust"||column==="completed"));
   return ok?null:"Esta atividade do cliente só avança pelo fluxo de entrega e validação.";
  }
  if(!internalColumnStatus[column])return "Esta coluna reflete etapas de atividades do cliente e não se aplica a tarefas internas.";
  return null;
 };
 const dragMove=async(key:string,column:string)=>{
  setError("");setNotice("");
  const item=itemByKey(key);if(!item||boardStage(item)===column)return true;
  const assigned=primaryAssignment(item.assignments);
  if(assigned){
   if(column==="in_progress"||column==="in_review"){const result=await moveClientAction(assigned,column,currentUserId!);assignmentSource.patch(assigned.id,{status:result.status});setNotice("Atividade movida para "+(column==="in_review"?"Em revisão":"Em andamento")+".");return true;}
   setInlineAssignment({id:assigned.id,intent:column==="adjust"?"adjust":"validate"});setAssignmentKey(keyOf(item));setNotice("Confirme a decisão no diálogo para concluir a movimentação.");return true;
  }
  const ok=await updateTask(item.project,item.task,{status:internalColumnStatus[column]});
  if(ok)setNotice("Tarefa movida para "+(statuses.find(x=>x.id===internalColumnStatus[column])?.name??"nova situação")+".");
  return ok;
 };
 const drag=useBoardDrag({canMove:dragRefusal,onMove:dragMove,onMessage:(message,tone)=>{if(tone==="error")setError(current=>current||message);else setNotice(message);}});
 const boardColumns=boardColumnsAll.filter(col=>col.id!=="cancelled"||filtered.some(item=>boardStage(item)==="cancelled"));
 const priorityOptions=priorities.map(p=>({value:p.id,label:p.name,color:flagColors[p.id]}));
 const ownerOptions=[{value:"",label:"Não atribuído",photo:null},...members.map(m=>({value:m.user_id,label:m.display_name,photo:m.avatar_url??null}))];
 const projectLink=(project:TaskProject)=>`/admin/planejamentos/${getClient(project)?.slug??""}?projectId=${encodeURIComponent(project.id)}`;
 return <div className={"rv-ds-module rv-ui2-module rv-ui2-tasks mt-5 space-y-4"+(embedded?"":" rv-workspace") }>
  {!embedded&&<>
  <section data-ui2-surface aria-label="Prioridades e reuniões do dia" className="rv-work-daybar rv-ui2-section flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3E6ED] bg-white p-3 sm:p-4">
   <div><h2 className="text-sm font-bold">Minha visão do dia</h2><p className="mt-1 text-xs text-[#5B6578]">Contagem de todos os responsáveis · {formatted(today())}</p></div>
   <div className="flex flex-wrap gap-2">
    <button type="button" data-rv-tone="blue" aria-pressed={deadline==="today"} onClick={()=>{setDeadline("today");setStatus("all");}} className={buttonClass}>Hoje <strong>{todayCount}</strong></button>
    <button type="button" data-rv-tone="red" aria-pressed={deadline==="overdue"} onClick={()=>{setDeadline("overdue");setStatus("all");}} className={"inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#F1B6BA] bg-[#FFF3F3] px-3 py-2 text-xs font-semibold text-[#A91F2B] hover:bg-[#FDE5E6] "+(deadline==="overdue"?"ring-2 ring-[#DA4C55]":"")}>Atrasadas <strong>{overdue}</strong></button>
    <button type="button" data-rv-tone="neutral" aria-pressed={deadline==="all"} onClick={()=>{setDeadline("all");setStatus("all");}} className={buttonClass}>Todas <strong>{displayTasks.filter(x=>!x.task.deletedAt).length}</strong></button>
    <span data-rv-tone="violet" className="inline-flex items-center gap-2 rounded-lg bg-[#E5F1FF] px-3 py-2 text-xs font-semibold text-[#0060B9]"><RotevoTablerIcon name="calendar-week" size={16} stroke={1.9}/> Reuniões hoje: {todayAppointments.length}</span>
   </div>
  </section>
  {process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"&&<OperationalSection title={"Entregas para validar"+(typeof internalReviewCount==="number"?" · "+internalReviewCount:"")}><ClientActionReviewPanel projects={projects.map(p=>({id:p.id,title:p.title}))} onReviewed={assignmentSource.refresh} onCount={setInternalReviewCount}/></OperationalSection>}
  {todayAppointments.length>0&&<section className="rv-work-agenda rounded-xl border bg-white p-4"><h3 className="text-sm font-semibold">Agenda de hoje</h3><div className="mt-2 flex flex-wrap gap-2">{todayAppointments.map(({appointment,project})=><Link key={project.id+":"+appointment.id} href={projectLink(project)} className="rounded-lg bg-[#F6F7FB] px-3 py-2 text-xs">{appointment.time??"Sem horário"} · {appointment.title} · {project.title}</Link>)}</div></section>}
  </>}
  <section data-ui2-surface data-aj-heading={scope?.deadline==="overdue"?"late":approvals?"approval":scope?"today":"general"} id={scope?.anchor} tabIndex={embedded?-1:undefined} data-overview-panel={embedded||undefined} aria-label={title} className={"relative min-w-0 scroll-mt-4 rounded-xl border border-[#E3E7F0] bg-white p-3 sm:p-4"+(embedded?"":" rv-work-sheet")}>
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-[#323647]">{title}</h2><p className="mt-1 text-xs text-[#5B6578]">{approvals&&approvalsSource!=="ready"?"—":filtered.length} {approvals?(filtered.length===1&&approvalsSource==="ready"?"aprovação pendente":"aprovações pendentes"):(filtered.length===1?"tarefa":"tarefas")}</p></div>{scope?.onOpenTasks&&<button type="button" className="rv-overview-action" onClick={scope.onOpenTasks}>Abrir Central de Tarefas</button>}{approvals&&onOpenApprovals&&<button type="button" className="rv-overview-action" onClick={onOpenApprovals}>Abrir Conteúdo</button>}</div>
   {!embedded&&<div className="rv-work-command-bar">
    <OperationalViewSwitcher value={view} onChange={setView} options={[{value:"list",label:"Lista",icon:"list"},{value:"board",label:"Kanban",icon:"layout-kanban"}]}/>
    <div data-toolbar-root className="rv-work-toolbar mt-3 flex flex-wrap items-center gap-1 border-b border-[#E3E7F0] pb-3">
    {!approvals&&<button type="button" onClick={()=>{setDraft({...blankDraft(),projectId:projectId!=="all"?projectId:projects.length===1?projects[0].id:""});setNewChecklistText("");setAdvanced(false);setCreating(true);setError("");}} className="rv-ds-action inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-[#0073EA] px-3 text-xs font-semibold text-white hover:bg-[#0073EA]"><RotevoTablerIcon name="square-rounded-plus" size={16}/> Criar tarefa</button>}
    <div className="flex items-center gap-1"><button type="button" aria-label="Pesquisar tarefas" aria-expanded={showSearch} onClick={()=>{setShowSearch(v=>!v);setPeopleOpen(false);setColumnsOpen(false);setMoreOpen(false);setShowFilters(false);}} className={"inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs hover:bg-[#F3F4F8] "+(query?"bg-[#CCE5FF] text-[#0060B9]":"text-[#323647]")}><RotevoTablerIcon name="search" size={17}/> {showSearch?"":"Pesquisar"}{query&&!showSearch&&<span className="max-w-[90px] truncate">· {query}</span>}</button>{showSearch&&<input autoFocus type="search" aria-label="Buscar por tarefa, cliente ou responsável" placeholder="Pesquisar..." value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} className="h-9 w-40 rounded-md border border-[#D9DEEB] px-2 text-xs outline-none focus:border-[#0073EA] sm:w-56"/>}</div>
    <div className="relative"><button type="button" aria-expanded={peopleOpen} aria-label="Filtrar por pessoa" onClick={()=>{setPeopleOpen(v=>!v);setColumnsOpen(false);setMoreOpen(false);setShowFilters(false);setShowSearch(false);}} className={"inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs hover:bg-[#F3F4F8] "+(owner!=="all"?"bg-[#CCE5FF] text-[#0060B9]":"text-[#323647]")}><RotevoTablerIcon name="user-check" size={17}/> Pessoa</button>{peopleOpen&&<div role="group" aria-label="Pessoas" className="absolute left-0 top-full z-40 mt-1 w-56 rounded-lg border border-[#DDE2EC] bg-white p-2 shadow-xl"><p className="px-2 py-1 text-xs font-semibold">Filtrar por pessoa</p><div className="max-h-60 overflow-y-auto">{[{value:"all",label:"Todas as pessoas"},{value:"unassigned",label:"Não atribuído"},...owners.map(value=>({value,label:value}))].map(person=><button type="button" key={person.value} aria-pressed={owner===person.value} onClick={()=>{setOwner(person.value);setPage(1);setPeopleOpen(false);}} className={"flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-2 text-left text-xs hover:bg-[#E5F1FF] "+(owner===person.value?"bg-[#EAF3FF] text-[#0060B9]":"text-[#323647]")}><span className="truncate">{person.label}</span>{owner===person.value&&<RotevoTablerIcon name="check" size={14}/>}</button>)}</div></div>}</div>
    <button type="button" aria-label="Filtros avançados" aria-expanded={showFilters} onClick={()=>{setShowFilters(v=>!v);setPeopleOpen(false);setColumnsOpen(false);setMoreOpen(false);setShowSearch(false);}} className={"inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs hover:bg-[#F3F4F8] "+(showFilters||activeFilterCount>0?"bg-[#CCE5FF] text-[#0060B9]":"text-[#323647]")}><RotevoTablerIcon name="filter" size={17}/> Filtro{activeFilterCount>0&&<span data-active-filters={activeFilterCount} className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0073EA] px-1 text-[10px] font-semibold text-white">{activeFilterCount}</span>} <RotevoTablerIcon name="chevron-down" size={13}/></button>
    <label className="inline-flex h-9 items-center gap-1.5 px-2 text-xs text-[#323647]"><RotevoTablerIcon name="arrows-sort" size={17}/><select aria-label="Ordenar tarefas" value={order} onChange={e=>{setOrder(e.target.value as typeof order);setPage(1);}} className="max-w-[140px] cursor-pointer bg-transparent text-xs outline-none"><option value="urgency">Ordenar</option><option value="due">Por prazo</option><option value="priority">Por prioridade</option></select></label>
    <div className="relative"><button type="button" aria-label="Ocultar colunas" aria-expanded={columnsOpen} onClick={()=>{setColumnsOpen(v=>!v);setPeopleOpen(false);setMoreOpen(false);setShowFilters(false);setShowSearch(false);}} className={"inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs hover:bg-[#F3F4F8] "+(hiddenColumnCount>0?"bg-[#CCE5FF] text-[#0060B9]":"text-[#323647]")}><RotevoTablerIcon name="eye" size={17}/> Ocultar{hiddenColumnCount>0&&<span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0073EA] px-1 text-[10px] font-semibold text-white">{hiddenColumnCount}</span>}</button>{columnsOpen&&<div role="group" aria-label="Colunas visíveis" className="absolute right-0 top-full z-40 mt-1 w-52 rounded-lg border border-[#DDE2EC] bg-white p-3 shadow-xl"><p className="mb-2 text-xs font-semibold">Colunas visíveis</p><p className="mb-2 text-[11px] text-[#5B6578]">Tarefa permanece visível.</p>{columnKeys.map(key=><label key={key} className="flex cursor-pointer items-center gap-2 py-1.5 text-xs"><input type="checkbox" checked={visibleColumns[key]} onChange={e=>setVisibleColumns(v=>({...v,[key]:e.target.checked}))} className="accent-[#0073EA]"/>{columnLabels[key]}</label>)}<button type="button" className="mt-2 text-xs font-semibold text-[#0060B9] hover:underline" onClick={()=>setVisibleColumns({project:true,owner:true,status:true,priority:true,due:true,launch:true})}>Mostrar todas</button></div>}</div>
    {view==="list"&&<label className="inline-flex h-9 items-center gap-1.5 px-2 text-xs text-[#323647]"><RotevoTablerIcon name="folder" size={16}/><select aria-label="Agrupar" value={groupMode} onChange={e=>setGroupMode(e.target.value as "client"|"project"|"flat")} className="max-w-[115px] cursor-pointer bg-transparent text-xs outline-none"><option value="client">Agrupar por cliente</option><option value="flat">Sem agrupamento</option></select></label>}
    <div className="relative"><button type="button" aria-label="Mais opções do quadro" aria-expanded={moreOpen} onClick={()=>{setMoreOpen(v=>!v);setPeopleOpen(false);setColumnsOpen(false);setShowFilters(false);setShowSearch(false);}} className="h-9 cursor-pointer rounded-md px-2 text-xs text-[#525B70] hover:bg-[#F3F4F8]"><RotevoTablerIcon name="dots" size={17}/></button>{moreOpen&&<div className="absolute right-0 top-full z-40 mt-1 w-48 rounded-lg border border-[#DDE2EC] bg-white p-2 shadow-xl"><button type="button" className="block w-full cursor-pointer rounded-md px-2 py-2 text-left text-xs hover:bg-[#F3F4F8]" onClick={()=>{reset();setMoreOpen(false);}}>Limpar filtros</button><button type="button" className="block w-full cursor-pointer rounded-md px-2 py-2 text-left text-xs hover:bg-[#F3F4F8]" onClick={()=>{setVisibleColumns({project:true,owner:true,status:true,priority:true,due:true,launch:true});setMoreOpen(false);}}>Mostrar todas as colunas</button></div>}</div>
   </div>
  </div>}
   {!embedded&&<nav aria-label="Organização das tarefas" className="mt-4 flex flex-wrap gap-2">{([{id:"active",label:"Ativas"},{id:"completed",label:"Concluídas"},{id:"archived",label:"Arquivo"},{id:"trash",label:"Lixeira"}] as const).map(tab=><button type="button" key={tab.id} aria-pressed={section===tab.id} onClick={()=>{setSection(tab.id);setSelectedKeys([]);if(tab.id==="trash")setView("list");setPage(1);setStatus("all");setDeadline("all");setPeriodMonth("");setPeriodMode(tab.id==="completed"?"completed":"due");}} className={"cursor-pointer rounded-lg border px-4 py-2 text-xs font-semibold "+(section===tab.id?"border-[#0073EA] bg-[#CCE5FF] text-[#0060B9]":"border-[#DCE2EC] text-[#525B70]")}>{tab.label}</button>)}</nav>}
    {section==="completed"&&<div className="mt-3 flex items-center gap-2"><label className="text-xs font-semibold text-[#5B6578]">Conclusão<select aria-label="Período das tarefas concluídas" value={completedWindow} onChange={e=>{setCompletedWindow(e.target.value as typeof completedWindow);setPage(1);}} className="ml-2 rounded-lg border border-[#E1E5EE] bg-white px-3 py-2 text-xs"><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="all">Todos os períodos</option></select></label></div>}
    {section==="completed"&&<p className="mt-3 text-xs text-[#5B6578]">Tarefas concluídas antes do registro da data de conclusão só aparecem em “Todos os períodos”.</p>}
    {section==="archived"&&<p className="mt-3 text-xs text-[#5B6578]">Tarefas arquivadas permanecem armazenadas e podem ser restauradas.</p>}{section==="trash"&&<p className="mt-3 text-xs text-[#5B6578]">Tarefas na Lixeira podem ser restauradas por 7 dias. Após esse prazo, a limpeza automática é definitiva; itens com conversas vinculadas ficam protegidos.</p>}

   {showFilters&&<section data-toolbar-root aria-label="Filtros avançados das tarefas" className="absolute left-4 top-[118px] z-30 mt-2 w-[min(870px,calc(100%-32px))] rounded-xl border border-[#E3E7F0] bg-white p-4 shadow-xl"><div className="flex flex-wrap items-center gap-3">

    <label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E1E5EE] bg-white pl-2 pr-1 text-[#525B70]"><RotevoTablerIcon name="folder" size={17} stroke={1.9}/><select aria-label="Filtrar cliente" value={projectId} onChange={e=>{setProjectId(e.target.value);setPage(1);}} className="max-w-[190px] cursor-pointer appearance-none border-0 bg-transparent py-2 text-xs font-medium text-[#090D1C] outline-none"><option value="all">Todos os clientes</option>{[...projects].sort((a,b)=>(getClient(a)?.name??"").localeCompare(getClient(b)?.name??"","pt-BR")).map(p=><option key={p.id} value={p.id}>{(getClient(p)?.name??"Cliente")+(projects.filter(x=>getClient(x)?.id===getClient(p)?.id).length>1?" · "+p.title:"")}</option>)}</select></label>
    <label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E1E5EE] bg-white pl-2 pr-1 text-[#525B70]"><RotevoTablerIcon name="user-check" size={17} stroke={1.9}/><select aria-label="Filtrar responsável" value={owner} onChange={e=>setOwner(e.target.value)} className="max-w-[190px] cursor-pointer appearance-none border-0 bg-transparent py-2 text-xs font-medium text-[#090D1C] outline-none"><option value="all">Todas as pessoas</option><option value="unassigned">Não atribuído</option>{owners.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
    <label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E1E5EE] bg-white pl-2 pr-1 text-[#525B70]"><RotevoTablerIcon name="flag" size={17} stroke={1.9}/><select aria-label="Filtrar prioridade" value={priority} onChange={e=>setPriority(e.target.value)} className="max-w-[190px] cursor-pointer appearance-none border-0 bg-transparent py-2 text-xs font-medium text-[#090D1C] outline-none"><option value="all">Todas as prioridades</option><option value="none">Sem prioridade</option>{priorities.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E3E7F0] bg-white px-2 text-[#525B70]"><RotevoTablerIcon name="filter" size={17} stroke={1.9}/><select aria-label="Filtrar situação" value={status} onChange={e=>setStatus(e.target.value)} className="max-w-[170px] cursor-pointer appearance-none border-0 bg-transparent py-2 text-xs font-medium text-[#090D1C] outline-none"><option value="all">Todas as situações</option>{statuses.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E3E7F0] bg-white px-2 text-[#525B70]"><RotevoTablerIcon name="calendar-week" size={17} stroke={1.9}/><select aria-label="Filtrar prazo" value={deadline} onChange={e=>setDeadline(e.target.value as typeof deadline)} className="max-w-[170px] cursor-pointer appearance-none border-0 bg-transparent py-2 text-xs font-medium text-[#090D1C] outline-none"><option value="all">Todos os prazos</option><option value="today">Hoje</option><option value="overdue">Atrasadas</option><option value="upcoming">Futuras</option></select></label>
    <label className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E1E5EE] bg-white pl-2 pr-1 text-[#525B70]"><RotevoTablerIcon name="calendar-week" size={18} stroke={1.9}/><select aria-label="Tipo de período" value={periodMode} onChange={e=>{setPeriodMode(e.target.value as "due"|"completed");setDeadline("all");}} className="max-w-[190px] cursor-pointer appearance-none border-0 bg-transparent py-2 text-xs font-medium text-[#090D1C] outline-none"><option value="due">Prazo no mês</option><option value="completed">Concluídas no mês</option></select></label>
    <label className="inline-flex items-center gap-2 rounded-lg border border-[#E3E7F0] bg-white px-2 text-[#525B70]"><RotevoTablerIcon name="calendar-week" size={18}/><select aria-label="Selecionar mês das tarefas" value={periodMonth} onChange={e=>{setPeriodMonth(e.target.value);setDeadline("all");}} className="max-w-[190px] cursor-pointer border-0 bg-transparent py-2.5 text-xs text-[#090D1C] outline-none"><option value="">Todos os meses</option>{Array.from({length:49},(_,i)=>{const now=new Date();const d=new Date(now.getFullYear(),now.getMonth()+12-i,1);const value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;return <option key={value} value={value}>{new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"}).format(d)}</option>})}</select></label>
    <button type="button" className={buttonClass} onClick={reset}>Limpar filtros</button>
   </div></section>}
   {periodMonth&&periodMode==="completed"&&<p className="mt-3 text-xs text-[#5B6578]">O relatório considera a data real de conclusão registrada. Tarefas concluídas antes da implantação desse registro podem não aparecer porque não é possível determinar quando foram finalizadas.</p>}
   {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
   {notice&&<p role="status" className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}
   {creating&&<div className="fixed inset-0 z-[125] flex items-center justify-center p-3 sm:p-6"><button type="button" aria-label="Fechar criação de tarefa" onClick={()=>{if(!draft.title.trim()||window.confirm("Descartar tarefa não salva?"))setCreating(false)}} className="absolute inset-0 bg-[#101828]/45"/><section role="dialog" aria-modal="true" aria-label="Nova tarefa" className="rv-ds-dialog rv-work-dialog relative z-10 flex max-h-[92dvh] w-full max-w-[760px] flex-col overflow-hidden rounded-xl bg-white shadow-xl"><DialogFocus onClose={()=>{if(!draft.title.trim()||window.confirm("Descartar tarefa não salva?"))setCreating(false)}}/><header className="rv-work-dialog-header"><h3>Nova tarefa</h3></header><div className="rv-work-dialog-body grid gap-3 sm:grid-cols-2">
     <label className="text-xs font-medium sm:col-span-2">Nome da tarefa *<input value={draft.title} maxLength={140} onChange={e=>setDraft({...draft,title:e.target.value})} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>
     <div className="text-xs font-medium">Cliente *<div className="mt-1"><ProjectPicker projects={projects} value={draft.projectId} onChange={projectId=>setDraft(current=>current.projectId===projectId?current:{...current,projectId,dependencies:[],preparedClientAction:undefined})} photos={clientPhotos}/></div></div>
     <label className="text-xs font-medium">Responsável<select disabled={!teamReady||members.length===0} value={draft.ownerUserId} onChange={e=>setDraft({...draft,ownerUserId:e.target.value})} className="mt-1 w-full rounded-lg border p-3 text-sm"><option value="">Não atribuído</option>{members.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>

     <div className="text-xs font-medium sm:col-span-2">Prioridade<div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{priorities.map(p=><button type="button" key={p.id} aria-pressed={draft.priority===p.id} onClick={()=>setDraft({...draft,priority:p.id})} className={"flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-semibold "+(draft.priority===p.id?"border-[#0073EA] bg-[#EAF3FF]":"border-[#DDE2ED] bg-white")}><span style={{color:flagColors[p.id]}}><RotevoTablerIcon name="flag" size={18}/></span>{p.name}</button>)}</div></div>
     <label className="text-xs font-medium">Prazo de entrega<input type="date" value={draft.dueDate} onChange={e=>setDraft({...draft,dueDate:e.target.value})} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>
     <label className="text-xs font-medium">Data de lançamento (opcional)<input type="date" value={draft.launchDate} onChange={e=>setDraft({...draft,launchDate:e.target.value})} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>
     <label className="text-xs font-medium">Situação inicial<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as Status})} className="mt-1 w-full rounded-lg border p-3 text-sm">{statuses.filter(s=>["planned","in_progress","blocked"].includes(s.id)).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <div className="hidden sm:block"/>
      <label className="text-xs font-medium sm:col-span-2">Descrição opcional<textarea rows={3} maxLength={2000} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>
             <div className="rv-work-wide"><OperationalSection title="Subtarefas" expanded={!!draft.preparedClientAction}>{process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"&&projects.filter(p=>p.id===draft.projectId).map(project=>{const accountClient=getClient(project);return <ClientActionCreate key={project.id} clientId={accountClient?.id} projectId={project.id} resourceType="task" prepared={draft.preparedClientAction} onPrepare={preparedClientAction=>setDraft(current=>({...current,preparedClientAction}))}/>;})}</OperationalSection>
       <OperationalSection title="Materiais e referências"><div className="grid gap-3"><label className="text-xs font-medium sm:col-span-2">Pasta ou documento no Drive (HTTPS)<input type="url" maxLength={2048} value={draft.driveUrl} onChange={e=>setDraft({...draft,driveUrl:e.target.value})} placeholder="https://drive.google.com/..." className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>
      <label className="text-xs font-medium sm:col-span-2">Link de referência adicional (opcional)<input type="url" maxLength={2048} value={draft.referenceUrl} onChange={e=>setDraft({...draft,referenceUrl:e.target.value})} placeholder="https://..." className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>
      </div></OperationalSection></div>
<div className="sm:col-span-2"><button type="button" onClick={()=>setAdvanced(v=>!v)} className="cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold">{advanced?"Ocultar":"Mostrar"} checklist e dependências</button></div>
      {advanced&&<div className="space-y-3 rounded-lg border border-[#B8D7F8] bg-white p-3 sm:col-span-2"><ChecklistEditor steps={draft.checklist} onChange={checklist=>setDraft(current=>({...current,checklist}))} audience="internal"/><p className="text-xs font-semibold">Pré-requisitos</p>{taskPrerequisites(projects.find(p=>p.id===draft.projectId)?.data?.executionTimeline??[]).map(t=><label key={t.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={draft.dependencies.includes(t.id)} onChange={e=>setDraft({...draft,dependencies:e.target.checked?[...draft.dependencies,t.id]:draft.dependencies.filter(id=>id!==t.id)})}/>{t.title}</label>)}<p className="text-[11px] text-[#718096]">Essas tarefas precisarão ser concluídas antes da nova atividade.</p></div>}
    </div><div className="rv-work-dialog-footer"><button type="button" disabled={!!working} className={buttonClass} onClick={()=>setCreating(false)}>Cancelar</button><button type="button" disabled={!!working||projects.length===0} className="rv-work-button rv-work-primary" onClick={()=>void createTask()}>{working?"Salvando...":"Criar tarefa"}</button></div></section></div>}
   {assignmentSource.error&&<p role="status" className="mt-2 text-xs text-[#5B6578]">{assignmentSource.error}</p>}
   {assignmentDetail?.assignments&&<StrategistAssignmentDetails
    items={assignmentDetail.assignments} intent={inlineAssignment?.intent} initialId={inlineAssignment?.id??(notificationTask?.assignment&&assignmentDetail.assignments.some(item=>item.id===notificationTask.taskId)?notificationTask.taskId:undefined)} project={assignmentDetail.project} client={assignmentDetail.client?.name}
    title={assignmentDetail.task.title} onClose={()=>{setAssignmentKey(null);setInlineAssignment(undefined);}} onReviewed={assignmentSource.refresh}
    onOpenResource={assignmentDetail.originalTask?()=>{setAssignmentKey(null);openDetails({...assignmentDetail,task:assignmentDetail.originalTask!});}:
      assignmentDetail.assignments[0].resourceType==="content"&&onOpenAssignedContent?
      ()=>onOpenAssignedContent(assignmentDetail.project.id,assignmentDetail.assignments![0].resourceId):undefined}/>}
   {filtered.length===0?<p className={embedded?"rv-overview-empty":"mt-4 rounded-lg bg-[#F6F7FB] p-5 text-sm text-[#5B6578]"}>{approvals?approvalsSource==="loading"?"Consultando aprovações.":approvalsSource!=="ready"?"Não foi possível confirmar a fila de aprovações.":"Nenhuma aprovação pendente com o cliente.":scope?.deadline==="overdue"?"Nenhuma tarefa atrasada.":scope?"Nenhuma tarefa para hoje.":(query.trim()||projectId!=="all"||mineOnly||owner!=="all"||priority!=="all"||deadline!=="all"||status!=="all"||periodMonth)?"Nenhuma tarefa corresponde aos filtros.":section==="active"?"Nenhuma tarefa no momento.":"Nenhuma tarefa nesta seção."}</p>:view==="list"?
   <div data-aj-area={scope?.deadline==="overdue"?"late":approvals?"approval":scope?"today":"general"} className="rv-work-grid rv-p03-dense rv41-team-table relative mt-4 overflow-x-auto rounded-lg border border-[#E3E7F0]"><table className={"w-full table-fixed border-collapse text-left text-sm "+(showClientColumn?"min-w-[1290px]":"min-w-[1100px]")} data-client-column={showClientColumn?"visible":"hidden"}><colgroup><col style={{width:36}}/><col/><col style={{width:48}}/>{showClientColumn&&<col style={{width:210}}/>}{visibleColumns.owner&&<col style={{width:110}}/>}{visibleColumns.status&&<col style={{width:140}}/>}{visibleColumns.priority&&<col style={{width:140}}/>}{visibleColumns.due&&<col style={{width:132}}/>}{visibleColumns.launch&&<col style={{width:132}}/>}<col style={{width:48}}/></colgroup><thead className="bg-[#F7F8FC] text-xs font-semibold text-[#525B70]"><tr><th scope="col" className="w-10 border-b border-r border-[#E3E7F0] px-2 py-3 text-center"><input type="checkbox" aria-label="Selecionar todas as tarefas da página" checked={allPageSelected} onChange={e=>{const ids=selectablePage.map(keyOf);setSelectedKeys(prev=>e.target.checked?[...new Set([...prev,...ids])]:prev.filter(id=>!ids.includes(id)));}} disabled={!!approvals} className="h-4 w-4 cursor-pointer accent-[#0073EA]"/></th>{([["Tarefa","list-details","task"],["Cliente","folder","project"],["Responsável","user-check","owner"],["Situação","filter","status"],["Prioridade","flag","priority"],["Prazo","calendar-week","due"],["Lançamento","calendar-week","launch"]] as const).filter(([, ,key])=>key==="task"||(key==="project"?showClientColumn:visibleColumns[key as keyof typeof visibleColumns])).map(([name,icon,key])=><Fragment key={name}><th scope="col" data-task-column={key} title={key==="due"?"Prazo de entrega":name} aria-label={key==="due"?"Prazo de entrega":name} className={"border-b border-r border-[#E3E7F0] py-3 "+(key==="status"?"px-2 text-center":"px-2 text-left")}><span className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap"><RotevoTablerIcon name={icon} size={17} stroke={1.9}/>{name}</span></th>{key==="task"&&<th scope="col" aria-label="Comentários" className="border-b border-r"><RotevoTablerIcon name="message-circle" size={17}/></th>}</Fragment>)}<th scope="col" className="w-12 border-b border-[#E3E7F0] px-2 py-3 text-center"><span className="sr-only">Ações da tarefa</span><RotevoTablerIcon name="dots" size={17}/></th></tr></thead><tbody className="divide-y divide-[#EEF0F5]">{groupedTaskRows.map(row=>{
    if(row.kind==="header")return <tr key={"group:"+row.key} className="rv41-group bg-[#F8F9FC]"><td colSpan={columnSpan} className="border-b border-[#F3F6FB] px-0 py-0"><button type="button" aria-expanded={!collapsedGroups[row.key]} aria-label={`${collapsedGroups[row.key]?"Expandir":"Recolher"} grupo ${row.label}`} onClick={()=>setCollapsedGroups(prev=>({...prev,[row.key]:!prev[row.key]}))} className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 border-l-[4px] px-3 py-2.5 text-left text-sm font-semibold text-[#323647] transition-colors hover:bg-[#E5F1FF] focus-visible:outline-2 focus-visible:outline-[#0073EA]" style={{borderLeftColor:groupColor(row.key),color:scope?.deadline==="overdue"||approvals?"var(--rv3-operational-ink,#323338)":groupColor(row.key)}}><RotevoTablerIcon name={collapsedGroups[row.key]?"chevron-right":"chevron-down"} size={17} stroke={1.8}/><TaskAvatar name={row.client?.name??(row.project?getClient(row.project)?.name??row.label:row.label)} src={row.client?clientPhotos[row.client.id]:row.project?clientPhotos[getClient(row.project)?.id??""]:undefined} size={26}/><span className="min-w-0 truncate">{row.label}</span>{row.project&&row.project.title!==row.label&&<span className="hidden min-w-0 truncate text-xs font-normal text-[#5B6578] sm:inline">· {row.project.title}</span>}<span className="ml-auto shrink-0 text-xs font-normal text-[#5B6578]">{row.count} {approvals?(row.count===1?"aprovação":"aprovações"):(row.count===1?"tarefa":"tarefas")}</span></button></td></tr>;
    const {task,project,client,assignments,approval}=row.item;
    const assigned=primaryAssignment(assignments);
    return <tr key={project.id+":"+task.id} className={"hover:bg-[#F8F9FC] "+(selectedKeys.includes(project.id+":"+task.id)?"bg-[#E5F1FF]":"")}><td data-task-column="selection" className="px-2 py-2 text-center"><input type="checkbox" aria-label={`Selecionar tarefa ${task.title}`} disabled={!!assignments||!!approval} checked={selectedKeys.includes(project.id+":"+task.id)} onChange={e=>{const key=project.id+":"+task.id;setSelectedKeys(prev=>e.target.checked?[...new Set([...prev,key])]:prev.filter(x=>x!==key));}} className="h-4 w-4 cursor-pointer accent-[#0073EA]"/></td>
     <td data-task-column="title" className="min-w-0 px-3 py-2 font-medium"><button type="button" onClick={()=>approval?approval.open():assignments?setAssignmentKey(keyOf(row.item)):openDetails({task,project,client})} className="group inline-flex max-w-full cursor-pointer items-center rounded-md px-1 py-1 text-left text-[13px] font-medium leading-5 text-[#323B4D] no-underline transition-colors hover:bg-[#F7F7FB] hover:text-[#0060B9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0073EA]"><span className="wrap-anywhere" title={task.title}>{task.title}</span></button>{!embedded&&!approval&&!assigned&&<div className="rv-work-record-counts">
      {project.data?.executionTimeline?.some(child=>child.operationalParent?.type==="task"&&child.operationalParent.id===task.id&&!child.archivedAt&&!child.deletedAt)&&<span><RotevoTablerIcon name="list-check" size={13}/>{project.data.executionTimeline.filter(child=>child.operationalParent?.type==="task"&&child.operationalParent.id===task.id&&!child.archivedAt&&!child.deletedAt).length} subtarefas</span>}
      {!!task.checklist?.length&&<span><RotevoTablerIcon name="checklist" size={13}/>{task.checklist.filter(item=>item.done).length}/{task.checklist.length} etapas</span>}
      {task.origin==="client"&&<span className="rounded-md bg-[#E5F1FF] px-1.5 py-0.5 font-semibold text-[#0060B9]" title="Solicitação criada pelo cliente">{task.ownerUserId?"Do cliente":"Do cliente · triagem"}</span>}
      {(task.driveUrl||task.referenceUrl)&&<span><RotevoTablerIcon name="link" size={13}/> Materiais</span>}
      {(()=>{const camps=((project.data as {marketingCampaigns?:{id:string;title?:string;taskIds?:string[]}[]}|null)?.marketingCampaigns??[]).filter(c=>c.taskIds?.includes(task.id));return camps.length?<span title={"Campanha: "+camps.map(c=>c.title).join(", ")}><RotevoTablerIcon name="rocket" size={13}/> {camps[0].title||"Campanha"}</span>:null;})()}
     </div>}{(task.dependencies??[]).length>0&&<span className="mt-1 block text-[10px] text-[#5B6578]">Pré-requisitos: {(task.dependencies??[]).length}</span>}</td><td data-task-column="comments" className="text-center">{approval?(approval.phase!=="document"?<UnreadConversationBadge projectId={project.id} resourceType="content" resourceId={approval.id} onOpen={approval.open}/>:null):(assignments?assignments.map(a=><UnreadConversationBadge key={a.id} projectId={project.id} resourceType="assignment" resourceId={a.id} onOpen={()=>{setInlineAssignment({id:a.id});setAssignmentKey(keyOf(row.item));}}/>):<UnreadConversationBadge projectId={project.id} resourceType="task" resourceId={task.id} onOpen={()=>openDetails({task,project,client})}/>)}</td>
     {showClientColumn&&<td data-task-column="project" className="min-w-0 px-2 py-2"><Link title={`${client?.name??"Cliente"} · ${project.title}`} aria-label={`Abrir o ambiente de ${client?.name??"Cliente"}`} className="flex min-w-0 items-center gap-2 rounded px-1 py-0.5 text-xs font-medium text-[#323B4D] hover:bg-[#F1F6FD] hover:text-[#0060B9] focus-visible:outline-2 focus-visible:outline-[#0073EA]" href={client?.slug?clientEnvironmentHref(client.slug,"summary"):projectLink(project)}><TaskAvatar name={client?.name??"Cliente"} src={clientPhotos[client?.id??""]} size={28}/><span className="min-w-0 truncate">{client?.name??"Cliente"}</span></Link></td>}
     {visibleColumns.owner&&<td data-task-column="owner" className="px-2 py-1">{approval?<span className="text-xs">—</span>:assignments?<TaskOwnerAvatar name={task.owner||"Cliente"} src={assigned?.clientUserId===task.ownerUserId?clientPhotos[client?.id??""]:undefined}/> :teamReady&&members.length>0?<div className="flex min-w-0 items-center justify-center"><span className="shrink-0"><TaskDropdown label={`Responsável por ${task.title}`} kind="people" compactOwner value={task.ownerUserId&&members.some(m=>m.user_id===task.ownerUserId)?task.ownerUserId:""} options={ownerOptions} disabled={!!working||!!task.archivedAt} avatar={task.ownerUserId?{name:task.owner||"Responsável",src:members.find(m=>m.user_id===task.ownerUserId)?.avatar_url}:undefined} onChange={id=>{const m=members.find(x=>x.user_id===id);void updateTask(project,task,{ownerUserId:m?.user_id??"",owner:m?.display_name??""});}}/></span></div>:<TaskOwnerAvatar name={task.owner||"Não atribuído"}/>}</td>}
     {visibleColumns.status&&<td data-task-column="status" className="p-0">{inlineStatus(row.item)}</td>}
     {visibleColumns.priority&&<td data-task-column="priority" className="p-0">{inlinePriority(row.item)}</td>}
     {visibleColumns.due&&<td data-task-column="due" className="p-0"><TaskDueDateCell label={`Prazo de ${task.title}`} value={task.dueDate??""} readOnly={!!assignments||!!approval} disabled={!!working||!!task.archivedAt} overdue={assigned?isClientActionOverdue(assigned.status,assigned.dueDate,today()):!!task.dueDate&&task.dueDate<today()&&isOpen(task)} onChange={dueDate=>void updateTask(project,task,{dueDate})}/></td>}{visibleColumns.launch&&<td data-task-column="launch" className="p-0"><TaskDueDateCell label={`Lançamento de ${task.title}`} value={task.launchDate??""} readOnly={!!assignments||!!approval} disabled={!!working||!!task.archivedAt} overdue={false} onChange={launchDate=>void updateTask(project,task,{launchDate:launchDate||undefined})}/></td>}<td data-task-column="actions" className="w-12 px-1 py-1 text-center"><div data-task-actions className="relative inline-block">
  <button type="button" aria-label={`Ações da tarefa ${task.title}`} aria-expanded={rowMenuKey===project.id+":"+task.id} aria-haspopup="menu" disabled={!!working||!!assignments||!!approval} onClick={()=>setRowMenuKey(prev=>prev===project.id+":"+task.id?null:project.id+":"+task.id)} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#78849A] hover:bg-[#F3F6FB] hover:text-[#0060B9] focus-visible:outline-2 focus-visible:outline-[#0073EA]"><RotevoTablerIcon name="dots" size={18}/></button>
  {rowMenuKey===project.id+":"+task.id&&<div role="menu" className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-[#DCE2EC] bg-white p-1.5 text-left shadow-xl">
   {task.deletedAt?<button type="button" role="menuitem" onClick={()=>{setRowMenuKey(null);void updateTask(project,task,{deletedAt:undefined});}} className="w-full cursor-pointer rounded-md px-3 py-2 text-left text-xs hover:bg-[#E5F1FF]">Restaurar da Lixeira</button>:<><button type="button" role="menuitem" onClick={()=>{setRowMenuKey(null);void updateTask(project,task,{archivedAt:task.archivedAt?undefined:new Date().toISOString()});}} className="w-full cursor-pointer rounded-md px-3 py-2 text-left text-xs text-[#525B70] hover:bg-[#E5F1FF]">{task.archivedAt?"Restaurar do Arquivo":"Arquivar"}</button><button type="button" role="menuitem" onClick={()=>{setRowMenuKey(null);if(window.confirm("Mover "+task.title+" para a Lixeira? É possível restaurar depois."))void updateTask(project,task,{deletedAt:new Date().toISOString()});}} className="w-full cursor-pointer rounded-md px-3 py-2 text-left text-xs font-semibold text-[#B43D4C] hover:bg-[#FFF0F2]">Excluir (Lixeira)</button></>}
  </div>}
 </div></td>
    </tr>;
   })}</tbody></table></div>:
   <div className="rv-work-board" aria-label="Quadro Kanban">{boardColumns.map(col=>{const columnItems=paginated.filter(x=>boardStage(x)===col.id);return <OperationalBoardColumn key={col.id} dropProps={drag.columnProps(col.id)} name={col.name} color={col.color} count={filtered.filter(x=>boardStage(x)===col.id).length}>{columnItems.map(x=>{
      const assigned=members.find(m=>m.user_id===x.task.ownerUserId);const due=relativeDue(x.task.dueDate);return <article key={x.project.id+":"+x.task.id} {...drag.cardProps(keyOf(x),!x.approval&&!x.task.archivedAt&&!x.task.deletedAt)} className="rv-ui3-kanban-card rounded-xl border border-[#E2E6ED] bg-white p-3 shadow-[0_1px_2px_rgba(9,13,28,0.035)] transition-colors hover:border-[#B8D7F8]">
       <div className="flex items-start justify-between gap-1"><button type="button" onClick={()=>x.approval?x.approval.open():x.assignments?setAssignmentKey(keyOf(x)):openDetails(x)} className="min-w-0 flex-1 cursor-pointer text-left text-[13px] font-medium leading-5 text-[#283247] hover:text-[#0060B9] focus-visible:outline-2 focus-visible:outline-[#0073EA]">{x.task.title}</button>{!x.approval&&(x.assignments?x.assignments.map(a=><UnreadConversationBadge key={a.id} projectId={x.project.id} resourceType="assignment" resourceId={a.id} onOpen={()=>{setInlineAssignment({id:a.id});setAssignmentKey(keyOf(x));}}/>):<UnreadConversationBadge projectId={x.project.id} resourceType="task" resourceId={x.task.id} onOpen={()=>openDetails(x)}/>)}</div>
       {x.task.origin==="client"&&<span className="mt-2 inline-flex shrink-0 items-center rounded-md bg-[#E5F1FF] px-2 py-0.5 text-[11px] font-semibold text-[#0060B9]" title="Criada pelo cliente">{x.task.ownerUserId?"Do cliente":"Do cliente · triagem"}</span>}
       {!!x.task.description?.trim()&&<span role="img" aria-label="Tarefa com descrição preenchida" title="Descrição preenchida" className="mt-2 inline-flex text-[#8B95A5]"><RotevoTablerIcon name="align-left" size={16} stroke={1.6}/></span>}
       <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#EFF0F4] pt-2" aria-label={"Responsável, prazo e prioridade de "+x.task.title}>
        <span title={x.task.owner||"Não atribuído"} aria-label={"Responsável: "+(x.task.owner||"Não atribuído")} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E5F1FF] text-[#5B6578]">{x.task.ownerUserId?<TaskAvatar name={x.task.owner||assigned?.display_name||"Responsável"} src={x.assignments?.some(item=>item.clientUserId===x.task.ownerUserId)?clientPhotos[x.client?.id??""]:assigned?.avatar_url} size={25}/>:<RotevoTablerIcon name="user" size={16} stroke={1.6}/>}</span>
        <span title={x.task.dueDate?"Prazo: "+formatted(x.task.dueDate):"Sem prazo"} className={"inline-flex min-h-7 items-center gap-1 rounded-md border px-1.5 text-[11px] font-medium "+((x.assignments?x.assignments.some(item=>isClientActionOverdue(item.status,item.dueDate,today())):x.task.dueDate&&x.task.dueDate<today()&&isOpen(x.task))?"border-[#F5D4D9] bg-[#FFF3F5] text-[#B1394F]":"border-[#E8EAF0] text-[#596579]")}><RotevoTablerIcon name="calendar" size={14} stroke={1.5}/>{due}</span>
        {inlinePriority(x,true)}
       </div>
      </article>})}{!columnItems.length&&<p className="rv-work-muted">Nenhuma tarefa</p>}</OperationalBoardColumn>})}</div>}
  {view==="list"&&selectedKeys.length>0&&<div role="toolbar" aria-label="Ações das tarefas selecionadas" className="fixed bottom-5 left-1/2 z-[60] flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-xl border border-[#E3E7F0] bg-white px-4 py-3 shadow-2xl">
   <span className="whitespace-nowrap text-xs font-semibold text-[#323647]">{selectedKeys.length} selecionada(s)</span>
   {section==="trash"?<><button type="button" disabled={!!working} onClick={()=>void bulkUpdate("restoreTrash")} className="min-h-9 cursor-pointer rounded-md border border-[#B8D7F8] px-3 text-xs font-semibold text-[#0060B9]">Restaurar</button><button type="button" disabled title="Exclusão permanente indisponível até comprovação de backup completo e restauração segura." className="min-h-9 rounded-md border border-[#F1CFD5] px-3 text-xs font-semibold text-[#B43D4C] opacity-50">Excluir definitivamente</button></>:<>{section==="archived"?<button type="button" disabled={!!working} onClick={()=>void bulkUpdate("restoreArchive")} className="min-h-9 cursor-pointer rounded-md border px-3 text-xs">Restaurar</button>:<button type="button" disabled={!!working} onClick={()=>void bulkUpdate("archive")} className="min-h-9 cursor-pointer rounded-md border px-3 text-xs">Arquivar</button>}<button type="button" disabled={!!working} onClick={()=>void bulkUpdate("trash")} className="min-h-9 cursor-pointer rounded-md border border-[#F1CFD5] px-3 text-xs font-semibold text-[#B43D4C]">Excluir (Lixeira)</button></>}
   <button type="button" onClick={()=>setSelectedKeys([])} aria-label="Desmarcar tarefas selecionadas" className="min-h-9 cursor-pointer rounded-md px-2 text-xs text-[#5B6578] hover:bg-[#F4F5F8]">Desmarcar</button>
  </div>}
  {!approvals&&view==="list"&&section==="active"&&<div className="border-t border-[#E3E6ED] px-2 py-3">
   {quickOpen?<form onSubmit={event=>{event.preventDefault();void createQuickTask()}} className="flex flex-wrap items-center gap-2">
     <label className="min-w-0 flex-[2_1_220px]"><span className="sr-only">Nome da tarefa</span><input autoFocus maxLength={140} value={quickTitle} onChange={event=>setQuickTitle(event.target.value)} placeholder="Nome da nova tarefa..." className="w-full rounded-lg border border-[#E3E6ED] px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[#0073EA]"/></label>
     {projectId==="all"&&<label className="min-w-0 flex-[1_1_200px]"><span className="sr-only">Cliente da nova tarefa</span><select required value={quickProjectId} onChange={event=>setQuickProjectId(event.target.value)} className="w-full rounded-lg border border-[#E3E6ED] px-3 py-2.5 text-sm"><option value="">Selecionar projeto...</option>{projects.map(p=><option key={p.id} value={p.id}>{getClient(p)?.name??"Cliente"} · {p.title}</option>)}</select></label>}
     <button type="submit" disabled={!!working||quickTitle.trim().length<3} className="rv-ds-action min-h-10 rounded-lg bg-[#0073EA] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Adicionar</button>
     <button type="button" disabled={!!working} onClick={()=>{setQuickOpen(false);setQuickTitle("")}} className="min-h-10 rounded-lg border border-[#E3E6ED] px-3 py-2 text-xs text-[#687487]">Cancelar</button>
    </form>:<button type="button" onClick={()=>{setError("");setQuickOpen(true)}} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs font-medium text-[#687487] hover:bg-[#F6F7FB]"><RotevoTablerIcon name="square-rounded-plus" size={16} stroke={1.55}/> Adicionar tarefa</button>}
  </div>}
  {filtered.length>pageSize&&<nav aria-label="Paginação de tarefas" className="mt-4 flex items-center justify-end gap-3"><button type="button" disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))} className="cursor-pointer rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Anterior</button><span className="text-xs text-[#5B6578]">Página {Math.min(page,pages)} de {pages}</span><button type="button" disabled={page>=pages} onClick={()=>setPage(p=>Math.min(pages,p+1))} className="cursor-pointer rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Próxima</button></nav>}
   </section>
  {selected&&detailDraft&&<div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-5">
   <button type="button" aria-label="Fechar detalhes" className="absolute inset-0 bg-[#0B142A]/55" onClick={()=>{setDetailKey(null);setDetailDraft(null);}}/>
   <section role="dialog" aria-modal="true" aria-label="Detalhes da tarefa" className="rv-ds-dialog rv-work-dialog relative z-10 flex h-[min(94dvh,940px)] w-full max-w-[1340px] flex-col overflow-hidden rounded-xl border border-[#DEE3ED] bg-white shadow-2xl sm:rounded-2xl">
    <DialogFocus onClose={()=>{setDetailKey(null);setDetailDraft(null);}}/>
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E5E9F1] px-4 py-3 sm:px-6"><div className="min-w-0"><p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B6578]"><RotevoTablerIcon name="list-check" size={15} stroke={1.6}/> Detalhes da tarefa</p></div><button type="button" aria-label="Fechar" title="Fechar detalhes" onClick={()=>{setDetailKey(null);setDetailDraft(null);}} className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E3E7F0] text-[#525B70] hover:bg-[#F6F7FB]"><RotevoTablerIcon name="x" size={18}/></button></header>
    <OperationalRecordLayout key={selected.project.id+":"+selected.task.id}
 conversation={process.env.NEXT_PUBLIC_ROTEVO_COLLABORATION_ENABLED==="true"&&clientTaskVisible(selected.task)?<ProjectConversation key={selected.project.id+":"+selected.task.id} projectId={selected.project.id} resourceType="task" resourceId={selected.task.id}/>:<p className="rv-work-muted mt-4">Conversa compartilhada indisponível para esta tarefa.</p>}
 activity={{label:"Atividade",content:<section aria-label="Histórico da atividade" className="mt-6"><h4 className="text-xs font-semibold uppercase tracking-wide text-[#5B6578]">Histórico da atividade</h4><ol className="mt-3 space-y-3">{(selected.task.activityLog??[]).slice(-30).reverse().map((event,i)=><li key={i} className="border-l-2 border-[#B9D8F9] pl-3 text-xs text-[#525B70]"><time dateTime={event.at} className="block text-[11px] text-[#5B6578]">{new Date(event.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</time><span className="mt-1 block break-words leading-5">{event.summary}</span></li>)}{!(selected.task.activityLog?.length)&&<li className="text-xs text-[#5B6578]">Ainda não há eventos registrados nesta tarefa.</li>}</ol></section>}}>
    <label className="block"><span className="sr-only">Título da tarefa</span><input aria-label="Título da tarefa" maxLength={140} value={detailDraft.title} onChange={e=>setDetailDraft({...detailDraft,title:e.target.value})} className="w-full rounded-lg border border-transparent bg-transparent px-0 py-1 text-[21px] font-semibold leading-snug tracking-tight text-[#252B3A] outline-none transition-colors hover:border-[#E5E9F1] hover:bg-[#FAFBFD] focus:border-[#B8D7F8] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#0073EA] sm:text-[23px]"/></label>
    <Link className="mt-2 inline-flex items-center gap-2 rounded-md px-1 py-1 text-xs font-medium text-[#687487] hover:bg-[#E5F1FF] hover:text-[#0060B9]" href={projectLink(selected.project)}><RotevoTablerIcon name="folder" size={15} stroke={1.6}/><span className="truncate">{selected.client?.name??"Cliente"} · {selected.project.title}</span></Link>
     <section aria-label="Campos editáveis da tarefa" className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 py-2 sm:grid-cols-2">
      <div className="flex min-w-0 items-center gap-2"><p className="w-20 shrink-0 text-xs text-[#5B6578]">Situação</p><div className="min-w-0 flex-1"><TaskDropdown presentation="detail" label={`Situação de ${selected.task.title}`} value={selected.task.status??"planned"} options={statusOptions} disabled={!!working||!!selected.task.archivedAt} onChange={value=>void updateTask(selected.project,selected.task,{status:value})}/></div></div>
      <div className="flex min-w-0 items-center gap-2"><p className="w-20 shrink-0 text-xs text-[#5B6578]">Responsável</p><div className="min-w-0 flex-1">{teamReady&&members.length>0?<TaskDropdown presentation="detail" label={`Responsável por ${selected.task.title}`} kind="people" value={selected.task.ownerUserId&&members.some(m=>m.user_id===selected.task.ownerUserId)?selected.task.ownerUserId:""} options={ownerOptions} avatar={selected.task.ownerUserId?{name:selected.task.owner||"Responsável",src:members.find(m=>m.user_id===selected.task.ownerUserId)?.avatar_url}:undefined} disabled={!!working||!!selected.task.archivedAt} onChange={id=>{const member=members.find(m=>m.user_id===id);void updateTask(selected.project,selected.task,{ownerUserId:member?.user_id??"",owner:member?.display_name??""});}}/>:<p className="px-2 py-2 text-xs text-[#525B70]">{selected.task.owner||"Não atribuído"}</p>}</div></div>
      <div className="flex min-w-0 items-center gap-2"><p className="w-20 shrink-0 text-xs text-[#5B6578]">Prioridade</p><div className="min-w-0 flex-1"><TaskDropdown presentation="detail" label={`Prioridade de ${selected.task.title}`} kind="priority" value={selected.task.priority??"normal"} options={priorityOptions} disabled={!!working||!!selected.task.archivedAt} onChange={value=>void updateTask(selected.project,selected.task,{priority:value})}/></div></div>
      <label className="flex min-w-0 items-center gap-2"><span className="w-20 shrink-0 text-xs text-[#5B6578]">Prazo</span><input aria-label="Prazo da tarefa" type="date" value={detailDraft.dueDate} onChange={e=>setDetailDraft({...detailDraft,dueDate:e.target.value})} className="min-h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2.5 text-xs text-[#323647] outline-none hover:border-[#E1E5EE] hover:bg-[#F7F8FB] focus:border-[#B8D7F8] focus-visible:outline-2 focus-visible:outline-[#0073EA]"/></label>
     <label className="flex min-w-0 items-center gap-2"><span className="w-20 shrink-0 text-xs text-[#5B6578]">Lançamento</span><input aria-label="Data de lançamento da tarefa" type="date" value={detailDraft.launchDate} onChange={e=>setDetailDraft({...detailDraft,launchDate:e.target.value})} className="min-h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2.5 text-xs text-[#323647] outline-none hover:border-[#E1E5EE] hover:bg-[#F7F8FB] focus:border-[#B8D7F8] focus-visible:outline-2 focus-visible:outline-[#0073EA]"/></label>
     </section>
     <p className="mt-2 text-[11px] leading-5 text-[#5B6578]">Situação, responsável e prioridade são atualizados ao selecionar. As alterações nos demais campos são salvas pelo botão no rodapé.</p>
    <label className="mt-6 block text-sm font-semibold text-[#323647]">Descrição da tarefa<textarea rows={5} maxLength={2000} value={detailDraft.description} onChange={e=>setDetailDraft({...detailDraft,description:e.target.value})} placeholder="Clique para acrescentar briefing, instruções ou contexto..." className="mt-3 block min-h-36 w-full resize-y rounded-xl border border-[#E8EBF1] bg-[#FBFCFE] p-4 text-sm font-normal leading-7 text-[#323647] outline-none transition hover:border-[#DCE2ED] focus:border-[#B8D7F8] focus:bg-white focus-visible:outline-2 focus-visible:outline-[#0073EA]"/></label>
    <OperationalSection title="Subtarefas" expanded>
    <UnifiedSubtaskList project={selected.project} parent={{type:"task",id:selected.task.id}} clientEnabled={process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"&&process.env.NEXT_PUBLIC_ROTEVO_STRATEGIST_ASSIGNMENTS_ENABLED==="true"} onOpen={taskId=>{const item=tasks.find(row=>row.project.id===selected.project.id&&row.task.id===taskId);if(item&&canLeaveDetails())openDetails(item);}}/>
    <SubtaskCreation key={selected.project.id+":"+selected.task.id} teamAllowed={!embedded&&!selected.task.archivedAt&&!selected.task.deletedAt&&selected.task.status!=="cancelled"} clientAllowed={process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"&&!!selected.client&&clientTaskVisible(selected.task)} client={(open,close)=><>
    {process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"&&selected.client&&clientTaskVisible(selected.task)&&<ClientActionCreate creationMode={open} onCloseCreation={close} key={selected.project.id+":"+selected.task.id} clientId={selected.client.id} projectId={selected.project.id} resourceType="task" resourceId={selected.task.id} prepared={selected.task.preparedClientAction} busy={!!working}
     onSaveDraft={async(draft,operation)=>{
      if(operation==="assign"||JSON.stringify(selected.task.preparedClientAction)===JSON.stringify(draft))return {id:selected.task.id};
      const saved=await persist(selected.project,(selected.project.data?.executionTimeline??[]).map(task=>task.id===selected.task.id?{...task,preparedClientAction:draft}:task),selected.task.id,"Rascunho salvo.");
      return saved?{id:selected.task.id}:undefined;
     }}/>}
    </>} team={(open,close)=><>{!embedded&&!selected.task.archivedAt&&!selected.task.deletedAt&&selected.task.status!=="cancelled"&&<OperationalActivities
     inline hideList creationMode={open} onCloseCreation={close} key={selected.task.id} project={selected.project} parent={{type:"task",id:selected.task.id}} members={members} busy={!!working} onChanged={onChanged}
     origin={origin}
     onOpen={taskId=>{const item=tasks.find(row=>row.project.id===selected.project.id&&row.task.id===taskId);if(item&&canLeaveDetails())openDetails(item);}}/>}</>}/>
    </OperationalSection>
        <section className="mt-5 space-y-3 rounded-xl border p-4" aria-label="Acompanhamento do cliente"><p className="text-xs">Tarefas novas são internas por padrão. Ao compartilhar, o cliente acompanha o andamento, sem permissão de edição operacional.</p><TaskClientSharingFields value={detailDraft} onChange={patch=>setDetailDraft({...detailDraft,...patch})}/><p className="text-xs text-[#5B6578]">As opções de compartilhamento são salvas pelo botão no rodapé. Links e etapas privadas continuam restritos.</p><label className="block text-xs font-semibold">Visibilidade da tarefa<select aria-label="Visibilidade da tarefa" value={detailDraft.clientVisibility} onChange={e=>setDetailDraft({...detailDraft,clientVisibility:e.target.value as "project"|"confidential"|"internal"})} className="mt-2 block w-full rounded-lg border p-3 text-sm font-normal"><option value="internal">Interna: somente equipe (padrão)</option><option value="project">Compartilhada: o cliente acompanha</option><option value="confidential">Confidencial: exige motivo</option></select></label>{detailDraft.clientVisibility==="confidential"&&<label className="block text-xs font-semibold">Motivo da confidencialidade<input required minLength={3} maxLength={1000} value={detailDraft.clientConfidentialReason} onChange={e=>setDetailDraft({...detailDraft,clientConfidentialReason:e.target.value})} className="mt-2 w-full rounded-lg border p-3"/></label>}</section>
    <label className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#525B70]"><RotevoTablerIcon name="link" size={18}/> Material no Google Drive (HTTPS)</label>
    <input aria-label="Link do material" type="url" placeholder="https://drive.google.com/..." value={detailDraft.driveUrl} onChange={e=>setDetailDraft({...detailDraft,driveUrl:e.target.value})} className="mt-2 w-full rounded-xl border border-[#E1E5EE] p-3 text-sm"/>
    {selected.task.driveUrl&&/^https:\/\//.test(selected.task.driveUrl)&&<a target="_blank" rel="noopener noreferrer" href={selected.task.driveUrl} className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-[#0060B9] underline underline-offset-2 hover:text-[#0073EA] focus-visible:outline-2 focus-visible:outline-[#0060B9] focus-visible:outline-offset-2 dark:text-[#93C5FD]"><RotevoTablerIcon name="link" size={16}/> Abrir material salvo no Drive ↗</a>}
    <label className="mt-4 block text-xs font-semibold text-[#525B70]">Referência adicional (HTTPS)<input type="url" maxLength={2048} placeholder="https://..." value={detailDraft.referenceUrl} onChange={e=>setDetailDraft({...detailDraft,referenceUrl:e.target.value})} className="mt-2 w-full rounded-xl border border-[#E1E5EE] p-3 text-sm"/></label>
    <section aria-labelledby={id+"-ui3-task-checklist-title"} data-ui3-checklist="true" className="mt-5 border-t border-[#E5E9F1] pt-4">
     <div className="flex items-center justify-between gap-2"><h3 id={id+"-ui3-task-checklist-title"} className="text-sm font-semibold text-[#323647]">Checklist</h3><span aria-live="polite" className="text-xs text-[#5B6578]">{detailDraft.checklist.filter(item=>item.done).length}/{detailDraft.checklist.length} concluídas</span></div>
     <div className="mt-2"><ChecklistEditor steps={detailDraft.checklist} withMeta audience="internal" title="Etapas" onChange={checklist=>setDetailDraft({...detailDraft,checklist})}/></div>
    </section>
    <section aria-labelledby={id+"-ui3-task-dependencies-title"} className="mt-5 border-t border-[#E5E9F1] pt-4">
     <h3 id={id+"-ui3-task-dependencies-title"} className="text-sm font-semibold text-[#323647]">Pré-requisitos</h3><p className="mt-1 text-xs text-[#5B6578]">Selecione tarefas que precisam ser concluídas antes desta.</p>
     <div className="mt-3 max-h-56 space-y-1 overflow-y-auto overscroll-contain">{taskPrerequisites(selected.project.data?.executionTimeline??[],selected.task.id).map(t=><label key={t.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1.5 text-xs text-[#323647] hover:bg-[#F7F8FB]"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#0073EA]" checked={detailDraft.dependencies.includes(t.id)} onChange={e=>setDetailDraft({...detailDraft,dependencies:e.target.checked?[...detailDraft.dependencies,t.id]:detailDraft.dependencies.filter(id=>id!==t.id)})}/><span className="min-w-0 break-words leading-5">{t.title}</span></label>)}{taskPrerequisites(selected.project.data?.executionTimeline??[],selected.task.id).length===0&&<p className="text-xs text-[#5B6578]">Nenhuma tarefa disponível como pré-requisito neste projeto.</p>}</div>
    </section>
    <section aria-label="Conteúdo vinculado" className="mt-5 border-t border-[#E5E9F1] pt-4">
     <p className="inline-flex items-center gap-2 text-sm font-semibold"><RotevoTablerIcon name="link" size={18}/> Conteúdo vinculado</p>
     {linkedContent.length===0?<p className="mt-2 text-xs leading-5 text-[#525B70]">Nenhuma publicação vinculada. Se esta tarefa envolver material editorial, associe-a a um conteúdo no Calendário Editorial. Compartilhar a tarefa com o cliente não cria uma publicação automaticamente.</p>:
     <div className="mt-3 space-y-3">{linkedContent.map(item=>{const decision=approvalRows.find(r=>r.project_id===selected.project.id&&r.content_id===item.id&&r.content_version===(item.version??""));return <article key={item.id} className="rounded-lg border border-[#E0E4EC] bg-white p-3">
      <p className="text-sm font-semibold">{item.title}</p>
      <p className="mt-1 text-xs text-[#5B6578]">Versão {item.version||"não informada"} · {decision?(decision.decision==="approved"?"Aprovado pelo cliente":"Ajustes solicitados"):item.status==="awaiting_client"?"Aguardando decisão":item.status==="approved"?"Aprovado (status editorial)":"Situação editorial: "+item.status}</p>
      {decision?.comment&&<div className="mt-2 flex items-start gap-2 rounded-lg bg-[#FFF7E8] p-2 text-xs"><RotevoTablerIcon name="message-circle" size={17}/><p className="whitespace-pre-wrap">{decision.comment}</p></div>}
      {approvalUnavailable&&<p className="mt-2 text-xs text-amber-800">O histórico de aprovações ainda não está disponível neste ambiente.</p>}
     </article>;})}</div>}
     {onOpenContent&&<button type="button" className="mt-3 cursor-pointer rounded-lg border border-[#B8D7F8] bg-white px-3 py-2 text-xs font-semibold text-[#0073EA]" onClick={()=>{setDetailKey(null);setDetailDraft(null);onOpenContent();}}>Abrir Calendário de Conteúdo →</button>}
    </section>
    {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </OperationalRecordLayout>
    <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#E3E7F0] bg-white px-4 py-3 sm:px-6"><button type="button" className={buttonClass} onClick={()=>{setDetailKey(null);setDetailDraft(null);}}>Cancelar</button><button type="button" disabled={!!working} onClick={()=>void saveDetails()} className="rv-ds-action rv-ds-primary min-h-9 cursor-pointer rounded-lg bg-[#0073EA] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0060B9] disabled:opacity-50">{working?"Salvando...":"Salvar alterações"}</button></footer>
   </section>
  </div>}
 </div>;
}
