"use client";
import {useEffect,useState} from "react";
import {OverviewHeading} from "@/Components/shared/OverviewHeading";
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
 return <main aria-label="Visão geral do cliente" className="rv-overview rv-ui3-client-daily-dashboard">
  <OverviewHeading date={datedLabel} greeting={greeting+(greetingName?", "+greetingName:"")+"."}/>
  {contentAllowed&&<section aria-label="O que precisa de você" className="mb-4 rounded-2xl border border-[#E3E7F0] bg-white p-4 sm:p-5">
   <h2 className="text-base font-semibold text-[#252B3A]">O que precisa de você</h2>
   {approvalsLoading?<p role="status" className="mt-2 text-sm text-[#697386]">Verificando o que aguarda a sua decisão…</p>
    :approvalsFailed?<p className="mt-2 text-sm text-[#697386]">Não foi possível confirmar agora. Consulte o módulo <button type="button" onClick={()=>onNavigate("content")} className="font-semibold underline">Conteúdo</button>.</p>
    :approvals.length===0?<p className="mt-2 text-sm text-[#525B70]">Nada aguardando a sua decisão agora.</p>
    :<ul className="mt-3 divide-y divide-[#EEF1F7]">{approvals.slice(0,5).map(row=><li key={row.projectId+":"+row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
      <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#252B3A]">{row.title}</p><p className="mt-0.5 text-xs text-[#697386]">{row.phase==="idea"?"Aprovar ideia":"Aprovar publicação"}{row.dueDate?" · "+row.dueDate.slice(8,10)+"/"+row.dueDate.slice(5,7):""}</p></div>
      <button type="button" onClick={row.open} className="inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-[#0073EA] px-3 text-xs font-semibold text-white hover:bg-[#0060B9]">Ver e decidir</button></li>)}</ul>}
  </section>}
  <DailyClientTaskCenters day={today} projects={projects} clientName={clientName} assigneeName={personName} assigneeAvatarUrl={personAvatarUrl}
   assignmentUserId={assignmentUserId} showTasks={allowed("execution")||!!assignmentUserId} openModule={()=>onNavigate("execution")}
   openFilter={openTaskFilter} approvals={contentAllowed?approvals:undefined} approvalsUnknown={approvalsLoading||approvalsFailed} approvalsLoading={approvalsLoading}/>
  {eligibilityUnknown&&<p className="text-xs text-[#525B70]">Consulte as aprovações disponíveis no módulo <button type="button" onClick={()=>onNavigate("content")} className="font-semibold underline">Conteúdo</button>.</p>}
 </main>;
}
