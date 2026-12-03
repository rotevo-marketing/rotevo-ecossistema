"use client";
import {useEffect,useState} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {supabase} from "@/lib/supabase";
import {todayInBrazil} from "@/lib/finance/model";
import type {ClientWorkspace,PortalModule} from "@/lib/operations/model";
import {loadOverviewDecisions} from "@/lib/overview/approvals";
import {editorialCandidates,type ApprovalCenterRow,type OperationsProject,type OverviewDecision} from "@/lib/overview/model";
import {usePortalRefresh} from "@/hooks/usePortalRefresh";
import {DailyClientTaskCenters} from "./ProjectTimeline";

type Project=Pick<OperationsProject,"id"|"title"|"status"|"updated_at"|"data">&{clientAvatarUrl?:string|null};

export default function ClientOverview({projects,workspace,onNavigate,clientName,personName,personAvatarUrl,assignmentUserId,openTaskFilter}:{projects:Project[];workspace:ClientWorkspace;clientName?:string;personName?:string;personAvatarUrl?:string;assignmentUserId?:string;onNavigate:(module:PortalModule,projectId?:string,contentId?:string)=>void;openTaskFilter?:React.ComponentProps<typeof DailyClientTaskCenters>["openFilter"]}){
 const allowed=(module:PortalModule)=>workspace.modules.includes(module);
 const contentAllowed=allowed("content");
 const designatedWorkflow=process.env.NEXT_PUBLIC_ROTEVO_WORKFLOW_APPROVALS_ENABLED==="true";
 const candidates=editorialCandidates(projects);

 const [revision,setRevision]=useState(0);
 usePortalRefresh(()=>setRevision(value=>value+1),contentAllowed);
 const decisionKey=JSON.stringify([projects.map(p=>[p.id,p.updated_at]),revision,contentAllowed,assignmentUserId,designatedWorkflow]);
 const [result,setResult]=useState<{key:string;rows:OverviewDecision[];eligible?:Omit<ApprovalCenterRow,"open">[];failed:boolean}|null>(null);

 useEffect(()=>{
  if(!contentAllowed)return;
  let active=true;
  if(designatedWorkflow){
   async function loadEligible(){
    const eligible:Omit<ApprovalCenterRow,"open">[]=[];
    for(const project of projects){
     const {data,error}=await supabase.rpc("rotevo_editorial_pending_for_self",{p_project_id:project.id});
     if(!active)return;
     if(error||!Array.isArray(data))throw Error("Consulta indisponível");
     for(const row of data){
      if(typeof row.id!=="string"||typeof row.title!=="string"||typeof row.version!=="string"||!["idea","final"].includes(row.phase))throw Error("Resposta inválida");
      eligible.push({id:row.id,projectId:project.id,title:row.title,phase:row.phase,priority:row.priority??undefined,dueDate:row.dueDate??undefined});
     }
    }
    if(active)setResult({key:decisionKey,rows:[],eligible,failed:false});
   }
   void loadEligible().catch(()=>{if(active)setResult({key:decisionKey,rows:[],failed:true});});
   return()=>{active=false;};
  }
  void loadOverviewDecisions(supabase,projects)
   .then(rows=>{if(active)setResult({key:decisionKey,rows,failed:false});})
   .catch(()=>{if(active)setResult({key:decisionKey,rows:[],failed:true});});
  return()=>{active=false;};
 },[decisionKey,contentAllowed,designatedWorkflow,projects]);

 const approvalsLoading=contentAllowed&&result?.key!==decisionKey;
 const approvalsFailed=contentAllowed&&result?.key===decisionKey&&result.failed;
 const eligibilityUnknown=designatedWorkflow&&approvalsFailed;
 const approvals:ApprovalCenterRow[]=designatedWorkflow&&result?.key===decisionKey&&!result.failed?(result.eligible??[]).map(row=>({...row,open:()=>onNavigate("content",row.projectId,row.id)})):result?.key===decisionKey&&!result.failed&&!designatedWorkflow?candidates.flatMap(({project,item})=>{
  const phase=item.status==="idea_pending"?"idea":"final";
  if(result.rows.some(row=>row.project_id===project.id&&row.content_id===item.id&&row.content_version===(item.version??"")&&row.phase===phase))return [];
  return [{id:item.id,projectId:project.id,title:item.title,phase,priority:item.priority,dueDate:item.publishDate,open:()=>onNavigate("content",project.id,item.id)}];
 }):[];

 const hour=Number(new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"America/Sao_Paulo"}).format(new Date()));
 const greeting=hour<12?"Bom dia":hour<18?"Boa tarde":"Boa noite";
 const accountName=(personName??"").trim();
 const personalAccountName=accountName&&!/\b(ltda|consultoria|desenvolvimento|empresa|eireli|financeira)\b/i.test(accountName)&&!/^[A-Z]\.\s/.test(accountName)?accountName.split(/\s+/)[0]:"";
 const greetingName=personalAccountName||(/rubim/i.test(clientName??"")?"Rosane":"");
 const fullDate=new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"America/Sao_Paulo"}).format(new Date());
 const datedLabel=fullDate.charAt(0).toUpperCase()+fullDate.slice(1);
 const today=todayInBrazil();
 return <main aria-label="Visão geral do cliente" className="rv-ui3-client-daily-dashboard space-y-4 pb-6 text-[#323647] sm:space-y-5">
  <header className="py-2">
   <p className="flex items-center gap-2 text-xs font-medium text-[#697386]"><RotevoTablerIcon name="calendar-week" size={15} stroke={1.8}/> {datedLabel}</p>
   <h2 className="mt-2 text-[clamp(23px,2.3vw,32px)] font-semibold tracking-tight text-[#17172A]">{greeting}{greetingName?", "+greetingName:""}.</h2>
   <p className="mt-2 max-w-xl text-[13px] leading-5 text-[#646C80]">Suas tarefas e aprovações.</p>
  </header>
  <DailyClientTaskCenters day={today} projects={projects} clientName={clientName} assigneeName={personName} assigneeAvatarUrl={personAvatarUrl}
   assignmentUserId={assignmentUserId} showTasks={allowed("execution")||!!assignmentUserId} openModule={()=>onNavigate("execution")}
   openFilter={openTaskFilter} approvals={contentAllowed?approvals:undefined} approvalsUnknown={approvalsLoading||approvalsFailed||eligibilityUnknown}/>
  {eligibilityUnknown&&<p className="text-xs text-[#525B70]">Consulte as aprovações disponíveis no módulo <button type="button" onClick={()=>onNavigate("content")} className="font-semibold underline">Conteúdo</button>.</p>}
  {(approvalsLoading||approvalsFailed)&&<p className="text-xs" role="status">{approvalsLoading?"Consultando aprovações.":"Não foi possível consultar as aprovações."}</p>}
 </main>;
}
