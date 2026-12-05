"use client";
import {useEffect,useMemo,useState} from "react";
import {balance,brl,todayInBrazil,type FinanceState} from "@/lib/finance/model";
import {supabase} from "@/lib/supabase";
import {RotevoTablerIcon,type RotevoIconName} from "@/Components/RotevoTablerIcon";
import {buildOperationsOverview,overviewClient,overviewProjectHref,overviewToday,type OperationsProject,type OverviewDecision,type OverviewSource} from "@/lib/overview/model";
import {loadOverviewDecisions} from "@/lib/overview/approvals";
import {DailyTaskCenters,type TaskProject} from "./CentralTarefas";
import {AdminMeetingsHub} from "./OperationalHubs";
import {usePortalRefresh} from "@/hooks/usePortalRefresh";
import WorkflowFocusQueue from "./WorkflowFocusQueue";
import {OverviewHeading} from "@/Components/shared/OverviewHeading";
import FinanceAgenda from "./FinanceAgenda";
export type {OperationsProject} from "@/lib/overview/model";
type Props={onChanged:(id:string,data:TaskProject["data"],updatedAt:string)=>void;projects:OperationsProject[];userId?:string|null;userName?:string;state?:"ready"|"loading"|"error"|"forbidden";onOpenProjects:()=>void;onOpenTasks?:()=>void;onOpenMeetings?:()=>void;onOpenContent?:()=>void;onOpenFinance?:()=>void;onOpenNotification?:(projectId:string,contentId:string)=>void;onOpenTaskNotification?:(projectId:string,taskId:string)=>void};
export default function AdminOperationsOverview({projects,userId=null,userName="",state="ready",onChanged,onOpenProjects,onOpenTasks,onOpenMeetings,onOpenContent,onOpenFinance,onOpenNotification,onOpenTaskNotification}:Props){
 const [financial,setFinancial]=useState<FinanceState|null>(null),[financialError,setFinancialError]=useState("");
 useEffect(()=>{if(state!=="ready")return;let alive=true;void import("@/lib/finance/api").then(m=>m.financeRequest(false)).then(data=>{if(alive){setFinancial(data);setFinancialError("");}}).catch(e=>{if(alive)setFinancialError(e instanceof Error?e.message:"Consulta financeira indisponível.");});return()=>{alive=false;};},[state]);
 const financeToday=todayInBrazil(),overdueIncoming=financial?.invoices.filter(i=>i.direction==="in"&&!i.cancelled&&balance(i)>0&&i.due_date<financeToday)??[];
 const [retry,setRetry]=useState(0);
 usePortalRefresh(()=>setRetry(value=>value+1),state==="ready");
 const key=JSON.stringify([projects.map(p=>[p.id,p.updated_at]),retry,state]);
 const [decisions,setDecisions]=useState<{key:string;rows:OverviewDecision[];source:OverviewSource}>({key:"",rows:[],source:"loading"});
 useEffect(()=>{
  if(state!=="ready")return;let active=true;
  void loadOverviewDecisions(supabase,projects).then(rows=>{if(active)setDecisions({key,rows,source:"ready"});}).catch((error:unknown)=>{const code=error&&typeof error==="object"&&"code" in error?error.code:null;if(active)setDecisions({key,rows:[],source:code==="42501"?"forbidden":"unavailable"});});
  return()=>{active=false;};
 },[projects,key,state]);
 const source=decisions.key===key?decisions.source:"loading",today=overviewToday();
 const model=useMemo(()=>buildOperationsOverview(projects,userId,decisions.key===key?decisions.rows:[],source,today),[projects,userId,decisions,key,source,today]);
 const ready=state==="ready";
  const month=today.slice(0,7);
  const incoming=financial?.invoices.filter(i=>!i.cancelled&&i.direction==="in")??[];
  const dueReceivables=incoming.filter(i=>balance(i)>0);
  const dueTotal=dueReceivables.reduce((n,i)=>n+balance(i),0);
  const paidThisMonth=financial?.settlements.filter(s=>!s.reversed&&s.paid_on.startsWith(month)&&incoming.some(i=>i.id===s.invoice_id)).reduce((n,s)=>n+s.amount_cents,0)??0;
  const overdueTotal=overdueIncoming.reduce((n,i)=>n+balance(i),0);
  const todayDate=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());
  const surface="rv-overview-panel";
  const simpleAction="rv-overview-action";
  const approvalItems=model.attention.flatMap(item=>{
   if(!item.approval)return [];
   const {id,phase,priority}=item.approval;
   return [{id,phase,priority,title:item.title,projectId:item.project.id,dueDate:item.due,open:()=>{
    if(phase!=="document"&&onOpenNotification){onOpenNotification(item.project.id,id);return;}
    const href=overviewProjectHref(item.project);
    if(href)window.location.assign(href);
   }}];
  });
  const firstName=userName.trim().split(/\s+/)[0]||"";
  const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",hourCycle:"h23"}).format(new Date()));
  const greeting=hour<12?"Bom dia":hour<18?"Boa tarde":"Boa noite";
  const formattedToday=todayDate.charAt(0).toUpperCase()+todayDate.slice(1);
  return <main aria-label="Meu dia na Rotevo" className="rv-overview rv-ui3-daily-dashboard">
    <OverviewHeading date={formattedToday} greeting={greeting+(firstName?", "+firstName:"")+"."}/>
    {!ready?<section role={state==="loading"?"status":"alert"} className={surface}><p className="text-sm font-semibold">{state==="loading"?"Preparando a visão geral":state==="forbidden"?"Acesso não autorizado":"Não foi possível carregar a visão geral"}</p><p className="mt-2 text-xs text-[#697386]">Os indicadores só aparecem quando as fontes autorizadas estiverem disponíveis.</p></section>:<>
     {(model.executionUnavailable||model.agendaUnavailable||model.editorialUnavailable||source==="unavailable"||source==="forbidden")&&<p role="status" className="rounded-lg border border-[#F4DBA6] bg-[#FFFAEF] p-3 text-xs text-[#826321]">Há informações operacionais indisponíveis. Totais desconhecidos foram apresentados como “—”, sem presumir valores.</p>}
     <DailyTaskCenters approvals={approvalItems} projects={projects} day={today} userId={userId} onChanged={onChanged} onOpenTasks={onOpenTasks} onOpenContent={onOpenContent} onOpenAssignedContent={onOpenNotification} onOpenApprovals={onOpenContent} executionUnavailable={model.executionUnavailable} approvalsSource={source==="ready"&&model.editorialUnavailable?"unavailable":source}/>
     {process.env.NEXT_PUBLIC_ROTEVO_NOTIFICATIONS_ENABLED==="true"&&userId&&onOpenNotification&&<WorkflowFocusQueue userId={userId} onOpenContent={onOpenNotification} onOpenTask={onOpenTaskNotification}/>}
     <section className={surface+" rv-overview-agenda"} aria-label="Agenda">
      <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Agenda</h3>{onOpenMeetings&&<button type="button" onClick={onOpenMeetings} className={simpleAction}>Ver agenda</button>}</div>
      <AdminMeetingsHub projects={projects.map(p=>({...p,data:p.data??{}}))} userId={userId} embeddedCalendar onOpenAgenda={onOpenMeetings}/>
     </section>
     <FinanceAgenda financial={financial} error={financialError} onOpen={onOpenFinance}/>


     {model.invalidDates>0&&<p role="status" className="text-xs text-[#697386]">Algumas datas inválidas não foram incluídas nos indicadores.</p>}
    </>}
   </main>;
}
