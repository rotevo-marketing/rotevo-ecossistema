"use client";
import {useEffect,useMemo,useState} from "react";
import {useUnsavedChanges} from "@/hooks/useUnsavedChanges";
import {supabase} from "@/lib/supabase";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {campaignResources} from "@/lib/security/campaignMetricsValidation";
import DialogFocus from "@/Components/ui/DialogFocus";

export type CampaignStatus="draft"|"active"|"paused"|"finished";
export type CampaignPlatform="Google Ads"|"Meta Ads"|"Outro";
export type CampaignSnapshot={id:string;month:string;spent:number|null;impressions:number|null;clicks:number|null;results:number|null;leads:number|null;appointments:number|null;sales:number|null;revenue:number|null;notes:string;updatedAt:string};
export type CampaignRecord={
 contentIds?:string[];taskIds?:string[];owner?:string;commercialObjective?:string;offer?:string;audience?:string;
 id:string;title:string;platform:CampaignPlatform;objective:string;status:CampaignStatus;
 startDate:string;endDate:string;budget:number|null;spent:number|null;results:number|null;
 kind?:"online"|"offline"|"hybrid";visibleToClient?:boolean;channels?:string;actions?:string[];resultSummary?:string;nextStep?:string;resultLabel:string;dashboardUrl:string;notes:string;updatedAt?:string;snapshots?:CampaignSnapshot[];
};
export type CampaignProject={id:string;title:string;updated_at:string;data:Record<string,unknown>|null;clients:{name:string}|{name:string}[]|null};
const client=(p:CampaignProject)=>Array.isArray(p.clients)?p.clients[0]:p.clients;
const statuses:Record<CampaignStatus,string>={draft:"Planejada",active:"Ativa",paused:"Pausada",finished:"Finalizada"};
const campaignResourceStatus:Record<string,string>={
 planned:"Pendente",in_progress:"Em andamento",blocked:"Bloqueada",completed:"Concluída",cancelled:"Cancelada",
 idea:"Ideia",idea_pending:"Ideia aguardando aprovação",idea_changes:"Ideia em ajustes",idea_approved:"Ideia aprovada",
 production:"Em produção",recording:"Em gravação",review:"Revisão",awaiting_client:"Aguardando cliente",
 changes_requested:"Ajustes solicitados",approved:"Aprovado",scheduled:"Agendado",published:"Publicado"
};
const blank:CampaignRecord={kind:"online",visibleToClient:false,channels:"",actions:[],resultSummary:"",nextStep:"",id:"",title:"",platform:"Google Ads",objective:"",status:"draft",startDate:"",endDate:"",budget:null,spent:null,results:null,resultLabel:"Leads",dashboardUrl:"",notes:""};
const money=(value:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(value);
const validDate=(v:string)=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v+"T12:00:00").toISOString().slice(0,10)===v);
const numberOrNull=(v:string)=>v.trim()===""?null:Number(v.replace(",","."));
const https=(v:string)=>{if(!v)return true;try{return new URL(v).protocol==="https:";}catch{return false;}};
export default function CampaignsHub({projects,onChanged,onOpenContent,onOpenTask,createRequest,onCreateHandled,openTarget,onTargetHandled}:{createRequest?:{nonce:number}|null;onCreateHandled?:()=>void;openTarget?:{projectId:string;campaignId:string;nonce:number}|null;onTargetHandled?:()=>void;projects:CampaignProject[];onOpenContent:(projectId:string,id:string)=>void;onOpenTask:(projectId:string,id:string)=>void;onChanged:(id:string,data:CampaignProject["data"],updatedAt:string)=>void}){
 const [projectFilter,setProjectFilter]=useState("");
 const [snapshotCampaign,setSnapshotCampaign]=useState<{projectId:string;campaignId:string}|null>(null);
 const [snapshotDraft,setSnapshotDraft]=useState<CampaignSnapshot>({id:"",month:"",spent:null,impressions:null,clicks:null,results:null,leads:null,appointments:null,sales:null,revenue:null,notes:"",updatedAt:""});
 const [snapshotSaving,setSnapshotSaving]=useState(false);
 const [platformFilter,setPlatformFilter]=useState("all");
 const [statusFilter,setStatusFilter]=useState("all");
 const [monthFilter,setMonthFilter]=useState(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");});
 const [search,setSearch]=useState("");
 const [editing,setEditing]=useState<CampaignRecord|null>(null);
 const [editProjectId,setEditProjectId]=useState("");
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const rows=useMemo(()=>projects.flatMap(project=>{
  const source=project.data?.marketingCampaigns;
  const list=Array.isArray(source)?source as CampaignRecord[]:[];
  return list.filter(item=>item&&typeof item.id==="string"&&typeof item.title==="string").map(item=>({item,project}));
 }),[projects]);
 const editProject=projects.find(project=>project.id===editProjectId);
 const savedCampaign=rows.find(({item,project})=>item.id===editing?.id&&project.id===editProjectId)?.item;
 useUnsavedChanges(!!editing&&JSON.stringify(editing)!==JSON.stringify(savedCampaign??{...blank,contentIds:[],taskIds:[]}));
 const selectedProjectId=projectFilter||projects[0]?.id||"";
 const scoped=rows.filter(({item,project})=>project.id===selectedProjectId&&(platformFilter==="all"||item.platform===platformFilter)&&(statusFilter==="all"||item.status===statusFilter)&&(project.title+" "+(client(project)?.name??"")+" "+item.title+" "+item.objective).toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
 const dataFor=(item:CampaignRecord)=>{const reports=Array.isArray(item.snapshots)?item.snapshots:[];return reports.find(x=>x.month===monthFilter)??null;};
 const monthRows=scoped.filter(({item})=>(!item.startDate||item.startDate<=monthFilter+"-31")&&(!item.endDate||item.endDate>=monthFilter+"-01"));
 const reported=monthRows.filter(x=>dataFor(x.item)!==null);
 const total=(field:"spent"|"impressions"|"clicks"|"results"|"leads"|"appointments"|"sales"|"revenue")=>{const values=reported.map(x=>dataFor(x.item)?.[field]).filter((n):n is number=>typeof n==="number"&&Number.isFinite(n));return values.length?values.reduce((a,b)=>a+b,0):null;};
 const totals={spent:total("spent"),impressions:total("impressions"),clicks:total("clicks"),leads:total("leads"),appointments:total("appointments"),sales:total("sales"),revenue:total("revenue")};
 const monthlyBudget=monthRows.reduce((sum,x)=>sum+(typeof x.item.budget==="number"?x.item.budget:0),0);
 const hasBudget=monthRows.some(x=>typeof x.item.budget==="number");
 const cpc=totals.spent!==null&&totals.clicks!==null&&totals.clicks>0?totals.spent/totals.clicks:null;
 const ctr=totals.clicks!==null&&totals.impressions!==null&&totals.impressions>0?100*totals.clicks/totals.impressions:null;
 const cpl=totals.spent!==null&&totals.leads!==null&&totals.leads>0?totals.spent/totals.leads:null;
 const roas=totals.revenue!==null&&totals.spent!==null&&totals.spent>0?totals.revenue/totals.spent:null;
 const filtered=rows.filter(({item,project})=>
  project.id===selectedProjectId&&
  (platformFilter==="all"||item.platform===platformFilter)&&
  (statusFilter==="all"||item.status===statusFilter)&&
  (!monthFilter||(!item.startDate&&!item.endDate)||((!item.startDate||item.startDate<=monthFilter+"-31")&&(!item.endDate||item.endDate>=monthFilter+"-01")))&&
  (project.title+" "+(client(project)?.name??"")+" "+item.title+" "+item.objective).toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"))
 );
 
 const openNew=()=>{setEditing({...blank,contentIds:[],taskIds:[]});setEditProjectId(selectedProjectId);setError("");setNotice("");};
 const openEdit=(id:string,item:CampaignRecord)=>{setEditing({...item});setEditProjectId(id);setError("");setNotice("");};
 /* Menu Criar e Busca global: abrem o formulário/registro existente de campanha. */
 useEffect(()=>{if(!createRequest||!projects.length)return;const timer=window.setTimeout(()=>{openNew();onCreateHandled?.();},0);return()=>window.clearTimeout(timer);// eslint-disable-next-line react-hooks/exhaustive-deps
 },[createRequest?.nonce,projects.length]);
 useEffect(()=>{if(!openTarget)return;const timer=window.setTimeout(()=>{const project=projects.find(p=>p.id===openTarget.projectId);const item=(Array.isArray(project?.data?.marketingCampaigns)?project.data.marketingCampaigns as CampaignRecord[]:[]).find(c=>c.id===openTarget.campaignId);if(project&&item)openEdit(project.id,item);onTargetHandled?.();},0);return()=>window.clearTimeout(timer);// eslint-disable-next-line react-hooks/exhaustive-deps
 },[openTarget?.nonce]);
 const close=()=>{if(!saving){setEditing(null);setError("");}};
 const openSnapshot=(projectId:string,item:CampaignRecord)=>{
  const existing=(item.snapshots??[]).find(x=>x.month===monthFilter);
  setSnapshotCampaign({projectId,campaignId:item.id});
  setSnapshotDraft(existing?{...existing}:{id:crypto.randomUUID(),month:monthFilter,spent:null,impressions:null,clicks:null,results:null,leads:null,appointments:null,sales:null,revenue:null,notes:"",updatedAt:""});
  setError("");setNotice("");
 };
 async function saveSnapshot(){
  if(!snapshotCampaign||snapshotSaving)return;
  const project=projects.find(x=>x.id===snapshotCampaign.projectId);
  const current=project?.data?.marketingCampaigns;
  if(!project||!Array.isArray(current)){setError("Campanha indisponível para este projeto.");return;}
  const target=(current as CampaignRecord[]).find(x=>x.id===snapshotCampaign.campaignId);
  if(!target){setError("Campanha não localizada.");return;}
  const metrics=["spent","impressions","clicks","results","leads","appointments","sales","revenue"] as const;
  if(!/^\d{4}-\d{2}$/.test(snapshotDraft.month)||Number(snapshotDraft.month.slice(5))<1||Number(snapshotDraft.month.slice(5))>12){setError("Selecione um mês válido.");return;}
  if(metrics.some(key=>{const n=snapshotDraft[key];return n!==null&&(!Number.isFinite(n)||n<0||n>1e12||(key!=="spent"&&key!=="revenue"&&!Number.isInteger(n)));})||snapshotDraft.notes.length>1000){setError("Informe métricas não negativas e observações de até 1.000 caracteres.");return;}
  const before=target.snapshots??[];
  if(before.some(x=>x.month===snapshotDraft.month&&x.id!==snapshotDraft.id)){setError("Já existe um registro para esse mês. Edite o registro existente.");return;}
  const record={...snapshotDraft,updatedAt:new Date().toISOString()};
  const updated=(current as CampaignRecord[]).map(c=>c.id===target.id?{...c,snapshots:[...before.filter(x=>x.month!==record.month),record].sort((a,b)=>a.month.localeCompare(b.month))}:c);
  setSnapshotSaving(true);setError("");setNotice("");
  try{
   const {data:auth,error:authError}=await supabase.auth.getSession();
   if(authError||!auth.session?.access_token){setError("Sessão expirada. Entre novamente.");return;}
   const response=await fetch("/api/admin/project/update",{method:"PATCH",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+auth.session.access_token},body:JSON.stringify({projectId:project.id,expectedUpdatedAt:project.updated_at,data:{...(project.data??{}),marketingCampaigns:updated}})});
   if(response.status===409){setError("O projeto foi alterado em outra sessão. Recarregue antes de salvar.");return;}
   if(!response.ok){setError("Não foi possível salvar o desempenho. Confira suas permissões.");return;}
   const result=await response.json();
   if(!result?.project||typeof result.project.updated_at!=="string"){setError("Não foi possível confirmar a atualização.");return;}
   onChanged(project.id,result.project.data as Record<string,unknown>,result.project.updated_at);
   setSnapshotCampaign(null);setNotice("Indicadores mensais salvos no projeto.");
  }catch{setError("Erro de conexão ao registrar os indicadores.");}
  finally{setSnapshotSaving(false);}
 }

 async function save(){
  if(!editing||saving)return;
  const project=projects.find(p=>p.id===editProjectId);
  if(!project){setError("Selecione o cliente para registrar a campanha.");return;}
  if(editing.title.trim().length<3||editing.title.trim().length>140){setError("O nome da campanha deve ter entre 3 e 140 caracteres.");return;}
  if(editing.objective.length>220||editing.notes.length>1200||editing.resultLabel.length>60){setError("Reduza o texto do objetivo, indicador ou observações.");return;}
  if(!validDate(editing.startDate)||!validDate(editing.endDate)||editing.startDate&&editing.endDate&&editing.endDate<editing.startDate){setError("Confira as datas da campanha.");return;}
  if(!https(editing.dashboardUrl)){setError("Use um link HTTPS para o painel externo.");return;}
  if([editing.budget,editing.spent,editing.results].some(v=>v!==null&&(!Number.isFinite(v)||v<0||v>1e12))||(editing.results!==null&&!Number.isInteger(editing.results))){setError("Investimentos e resultados devem ser valores válidos e não negativos.");return;}
  const current=Array.isArray(project.data?.marketingCampaigns)?project.data.marketingCampaigns as CampaignRecord[]:[];
  const cleaned={...editing,actions:(editing.actions??[]).map(a=>a.trim()).filter(Boolean),id:editing.id||crypto.randomUUID(),title:editing.title.trim(),objective:editing.objective.trim(),resultLabel:editing.resultLabel.trim()||"Resultados",dashboardUrl:editing.dashboardUrl.trim(),notes:editing.notes.trim(),updatedAt:new Date().toISOString()};
  const next=editing.id?current.map(v=>v.id===editing.id?cleaned:v):[...current,cleaned];
  setSaving(true);setError("");setNotice("");
  try{
   const {data:session,error:sessionError}=await supabase.auth.getSession();
   if(sessionError||!session.session?.access_token){setError("Sessão expirada. Entre novamente.");return;}
   const response=await fetch("/api/admin/project/update",{method:"PATCH",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.session.access_token},body:JSON.stringify({projectId:project.id,expectedUpdatedAt:project.updated_at,data:{...(project.data??{}),marketingCampaigns:next}})});
   if(response.status===409){setError("O projeto foi atualizado em outra sessão. Recarregue a página antes de salvar.");return;}
   if(!response.ok){setError("Não foi possível salvar a campanha. Confira as permissões.");return;}
   const result=await response.json();
   if(!result?.project||typeof result.project.updated_at!=="string"){setError("Não foi possível confirmar o salvamento.");return;}
   onChanged(project.id,result.project.data as Record<string,unknown>,result.project.updated_at);
   setEditing(null);setNotice("Campanha salva no projeto.");
  }catch{setError("Falha de conexão. Tente novamente.");}
  finally{setSaving(false);}
 }
 return <div className="rv-ds-module rv-ui2-module rv-ui2-campaigns mt-5 space-y-4">
  <section className="rv-ui3-campaign-toolbar bg-white py-3">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="sr-only">Acompanhamento de campanhas</h2><p className="text-xs text-[#687487]">Dados informados manualmente. A Rotevo não altera anúncios nas plataformas externas.</p></div><button type="button" disabled={projects.length===0} onClick={openNew} className="rv-ds-action inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0073EA] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0060B9] disabled:cursor-not-allowed disabled:opacity-40"><RotevoTablerIcon name="square-rounded-plus" size={18}/> Nova campanha</button></div>
   <div className="mt-3 grid gap-2 border-b border-[#E3E6ED] pb-3 sm:grid-cols-2 xl:grid-cols-5">
    <label className="text-[11px] font-medium text-[#687487]">Cliente<select aria-label="Filtrar projeto de campanhas" value={selectedProjectId} onChange={e=>setProjectFilter(e.target.value)} className="rv-ds-admin-field mt-1 w-full rounded-lg border border-[#E3E7F0] bg-white px-2 py-2.5 text-sm">{projects.map(p=><option key={p.id} value={p.id}>{client(p)?.name??"Cliente"} · {p.title}</option>)}</select></label>
    <label className="text-xs font-semibold text-[#525B70]">Plataforma<select aria-label="Filtrar plataforma" value={platformFilter} onChange={e=>setPlatformFilter(e.target.value)} className="rv-ds-admin-field mt-1 w-full rounded-lg border border-[#E3E7F0] bg-white px-2 py-2.5 text-sm"><option value="all">Todas as plataformas</option><option>Google Ads</option><option>Meta Ads</option><option>Outro</option></select></label>
    <label className="text-xs font-semibold text-[#525B70]">Situação<select aria-label="Filtrar situação" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="rv-ds-admin-field mt-1 w-full rounded-lg border border-[#E3E7F0] bg-white px-2 py-2.5 text-sm"><option value="all">Todas as situações</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label className="text-xs font-semibold text-[#525B70]">Mês no período da campanha<input type="month" aria-label="Filtrar campanhas por mês ativo" value={monthFilter} onChange={e=>setMonthFilter(e.target.value)} className="rv-ds-admin-field mt-1 w-full rounded-lg border border-[#E3E7F0] bg-white px-2 py-2.5 text-sm"/></label>
    <label className="text-xs font-semibold text-[#525B70]">Buscar<input type="search" aria-label="Buscar campanhas" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Campanha ou cliente" className="rv-ds-admin-field mt-1 w-full rounded-lg border border-[#E3E7F0] bg-white px-2 py-2.5 text-sm"/></label>
   </div>
  </section>
  <section aria-label="Indicadores do cliente" className="rv-ui3-campaign-metrics border-b border-[#E3E6ED] py-3">
   <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
    {[
      {name:"Ativas",value:String(scoped.filter(x=>x.item.status==="active").length)},
      {name:"Orçamento cadastrado",value:hasBudget?money(monthlyBudget):"—"},
      {name:"Investimento no mês",value:totals.spent===null?"—":money(totals.spent)},
      {name:"Leads",value:totals.leads===null?"—":totals.leads.toLocaleString("pt-BR")},
      {name:"Custo por lead (CPL)",value:cpl===null?"—":money(cpl)}
    ].map(metric=><div key={metric.name} className="flex min-h-9 items-center gap-2 rounded-lg px-2"><span className="text-xs text-[#687487]">{metric.name}</span><strong className="text-[13px] font-semibold tabular-nums text-[#323647]">{metric.value}</strong></div>)}
    <details className="relative"><summary className="min-h-9 cursor-pointer rounded-lg px-3 py-2 text-xs font-medium text-[#0060B9] hover:bg-[#E5F1FF]">Mais indicadores</summary>
     <div className="mt-2 grid gap-3 rounded-lg border border-[#E3E6ED] bg-[#FAFBFD] p-3 sm:grid-cols-3">
      {[
       {name:"Agendamentos",value:totals.appointments===null?"—":totals.appointments.toLocaleString("pt-BR")},
       {name:"Vendas",value:totals.sales===null?"—":totals.sales.toLocaleString("pt-BR")},
       {name:"ROAS",value:roas===null?"—":roas.toLocaleString("pt-BR",{maximumFractionDigits:2})+"×"},
       {name:"Impressões",value:totals.impressions===null?"—":totals.impressions.toLocaleString("pt-BR")},
       {name:"Cliques",value:totals.clicks===null?"—":totals.clicks.toLocaleString("pt-BR")},
       {name:"CTR",value:ctr===null?"—":ctr.toLocaleString("pt-BR",{maximumFractionDigits:2})+"%"},
       {name:"CPC",value:cpc===null?"—":money(cpc)},
       {name:"Receita atribuída",value:totals.revenue===null?"—":money(totals.revenue)}
      ].map(metric=><div key={metric.name}><span className="block text-[11px] text-[#687487]">{metric.name}</span><strong className="text-sm font-semibold text-[#323647]">{metric.value}</strong></div>)}
     </div>
    </details>
   </div>
   <p className="mt-2 text-[11px] text-[#687487]">{reported.length} de {monthRows.length} campanhas com registros em {monthFilter.split("-").reverse().join("/")}. Ausência de dados não equivale a zero. O orçamento cadastrado não representa o gasto do mês. Alcance único não é somado entre campanhas. Resultados de tipos distintos também não são somados.</p>
  </section>
  <section aria-label="Lista de campanhas" className="rv-ui3-campaign-list bg-white py-3"><h2 className="sr-only">Campanhas do projeto</h2>
   <p className="mt-3 text-xs text-[#697386]">{filtered.length} campanha(s) no cliente e filtros selecionados. Os valores de desempenho são registrados por mês, sem duplicar históricos.</p>
   {filtered.length===0?<div className="mt-4 rounded-xl border border-dashed border-[#E3E7F0] p-6 text-center"><p className="text-sm font-semibold">Nenhuma campanha encontrada</p><p className="mt-2 text-xs text-[#697386]">{projects.length===0?"Cadastre um cliente antes de incluir campanhas.":"Cadastre sua primeira campanha ou ajuste os filtros."}</p></div>:
   <div className="mt-3 overflow-x-auto border-y border-[#E3E6ED]"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-[#F6F7FB] text-[#525B70]"><tr>{["Campanha / Cliente","Plataforma","Situação","Gasto do mês","Resultados do mês","Ação"].map(h=><th key={h} scope="col" className="border-b border-[#E3E7F0] px-3 py-3 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y divide-[#E3E7F0]">{filtered.map(({item,project})=><tr key={project.id+":"+item.id} className="hover:bg-[#F8F7FC]"><td className="px-3 py-3"><p className="font-semibold text-[#090D1C]">{item.title}</p><p className="mt-1 text-[#697386]">{client(project)?.name??"Cliente"} · {project.title}</p></td><td className="px-3 py-3">{item.platform}</td><td className="px-3 py-3"><span className={item.status==="active"?"rounded-lg bg-[#E0F5E8] px-2 py-1 text-[#176F40]":item.status==="paused"?"rounded-lg bg-[#FFF1D4] px-2 py-1 text-[#875400]":"rounded-lg bg-[#E5F1FF] px-2 py-1 text-[#0060B9]"}>{statuses[item.status]??item.status}</span></td><td className="px-3 py-3">{dataFor(item)?.spent==null?"—":money(dataFor(item)!.spent!)}</td><td className="px-3 py-3">{dataFor(item)?.results==null?"—":dataFor(item)!.results+" "+(item.resultLabel||"resultados")}{dataFor(item)?.results!=null&&dataFor(item)!.results!>0&&dataFor(item)?.spent!=null&&<span className="mt-1 block text-[#697386]">{money(dataFor(item)!.spent!/dataFor(item)!.results!)} por resultado</span>}</td><td className="px-3 py-3"><div className="flex gap-2"><button type="button" onClick={()=>openSnapshot(project.id,item)} className="min-h-9 cursor-pointer rounded-lg px-3 py-2 font-medium text-[#0060B9] hover:bg-[#E5F1FF]">Resultados do mês</button><button type="button" onClick={()=>openEdit(project.id,item)} className="min-h-9 cursor-pointer rounded-lg border border-[#E3E6ED] bg-white px-3 py-2 font-medium text-[#323647] hover:bg-[#F6F7FB]">Gerenciar</button></div></td></tr>)}</tbody></table></div>}
  </section>
  {snapshotCampaign&&<div className="fixed inset-0 z-[125] flex justify-end">
   <button type="button" aria-label="Fechar registro mensal" onClick={()=>{if(!snapshotSaving){setSnapshotCampaign(null);setError("");}}} className="absolute inset-0 bg-[#090D1C]/55"/>
   <aside role="dialog" aria-modal="true" aria-label="Resultados mensais da campanha" className="rv-ds-dialog relative z-10 h-full w-full max-w-[620px] overflow-y-auto bg-white p-5 shadow-2xl sm:p-7">
    <DialogFocus onClose={()=>{if(!snapshotSaving){setSnapshotCampaign(null);setError("");}}}/>
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-[#090D1C]">Resultados mensais</h2><p className="mt-1 text-xs text-[#697386]">Registro específico desta campanha. O histórico dos outros meses é preservado.</p></div><button type="button" aria-label="Fechar" disabled={snapshotSaving} onClick={()=>{setSnapshotCampaign(null);setError("");}} className="rounded-lg border border-[#E3E7F0] p-2"><RotevoTablerIcon name="x" size={19}/></button></div>
    {error&&<p role="alert" className="mt-4 rounded-lg bg-[#FFF0F1] p-3 text-sm text-[#A3223D]">{error}</p>}
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
     <label className="text-xs font-semibold sm:col-span-2">Mês de referência<input type="month" value={snapshotDraft.month} disabled={snapshotSaving} onChange={e=>{setSnapshotDraft({...snapshotDraft,month:e.target.value});setError("");}} className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
     {([
      ["spent","Investimento efetivo (R$)"],["impressions","Impressões"],["clicks","Cliques"],["results","Resultados do objetivo"],["leads","Leads"],["appointments","Agendamentos"],["sales","Vendas"],["revenue","Receita atribuída (R$)"]
     ] as const).map(([key,label])=><label key={key} className="text-xs font-semibold">{label}<input type="number" min={0} step={key==="spent"||key==="revenue"?"0.01":"1"} placeholder="Não informado" value={snapshotDraft[key]??""} onChange={e=>setSnapshotDraft(old=>({...old,[key]:e.target.value===""?null:Number(e.target.value)}))} className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>)}
     <label className="text-xs font-semibold sm:col-span-2">Observações do período<textarea rows={3} maxLength={1000} value={snapshotDraft.notes} onChange={e=>setSnapshotDraft({...snapshotDraft,notes:e.target.value})} placeholder="O que mudou, testes realizados e próximos passos" className="mt-1 w-full rounded-lg border border-[#E3E7F0] p-3 text-sm"/></label>
    </div>
    <p className="mt-4 text-xs leading-5 text-[#697386]">Preencha apenas o que foi medido. Dados em branco não viram zero. Evite incluir leads como resultados adicionais caso ambos representem o mesmo evento.</p>
    <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={snapshotSaving} onClick={()=>setSnapshotCampaign(null)} className="rounded-lg border border-[#E3E7F0] px-4 py-2.5 text-sm">Cancelar</button><button type="button" disabled={snapshotSaving} onClick={()=>void saveSnapshot()} className="rv-ds-action rounded-lg bg-[#0073EA] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0060B9] disabled:opacity-50">{snapshotSaving?"Salvando...":"Salvar resultados do mês"}</button></div>
   </aside>
  </div>}
  {editing&&<div className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-5"><button type="button" aria-label="Fechar cadastro de campanha" onClick={close} className="absolute inset-0 bg-[#090D1C]/55"/><section role="dialog" aria-modal="true" aria-label={editing.id?"Editar campanha":"Nova campanha"} className="rv-ds-dialog relative z-10 flex h-[min(94dvh,940px)] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl border border-[#E3E6ED] bg-white shadow-2xl"><div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-7">
   <DialogFocus onClose={close}/>
   <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-[#090D1C]">{editing.id?"Gerenciar campanha":"Nova campanha"}</h2><button type="button" disabled={saving} onClick={close} aria-label="Fechar" className="cursor-pointer rounded-lg border border-[#E3E7F0] p-2"><RotevoTablerIcon name="x" size={19}/></button></div>
   <p className="mt-2 text-xs text-[#697386]">Acompanhamento manual por cliente. A configuração real do anúncio continua na plataforma de mídia.</p>
   {error&&<p role="alert" className="mt-4 rounded-lg bg-[#FFF0F1] p-3 text-sm text-[#A3223D]">{error}</p>}
   <fieldset className="mt-5 grid gap-4 sm:grid-cols-2"><legend className="text-sm font-semibold">Visão Geral</legend>
    <label className="text-xs font-semibold sm:col-span-2">Cliente<select disabled={!!editing.id} value={editProjectId} onChange={e=>{setEditProjectId(e.target.value);setEditing({...editing,contentIds:[],taskIds:[]});}} className="mt-1 w-full rounded-lg border border-[#E3E7F0] bg-white px-3 py-2.5 text-sm"><option value="">Selecione o cliente</option>{projects.map(p=><option key={p.id} value={p.id}>{client(p)?.name??"Cliente"} · {p.title}</option>)}</select></label>
    <label className="text-xs font-semibold sm:col-span-2">Campanha *<input value={editing.title} maxLength={140} onChange={e=>setEditing({...editing,title:e.target.value})} placeholder="Nome usado no gerenciador de anúncios" className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
    <label className="text-xs font-semibold">Tipo de campanha<select value={editing.kind??"online"} onChange={e=>setEditing({...editing,kind:e.target.value as "online"|"offline"|"hybrid"})} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm"><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Híbrida</option></select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.visibleToClient===true} onChange={e=>setEditing({...editing,visibleToClient:e.target.checked})}/>Compartilhar campanha e resultados com o cliente</label>{([{key:"channels",label:"Canais e parceiros",max:600},{key:"resultSummary",label:"Resultados e aprendizados",max:2000},{key:"nextStep",label:"Próximo passo",max:1000}] as const).map(f=><label key={f.key} className="text-xs font-semibold sm:col-span-2">{f.label}<textarea rows={2} maxLength={f.max} value={editing[f.key]??""} onChange={e=>setEditing({...editing,[f.key]:e.target.value})} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>)}<label className="text-xs font-semibold sm:col-span-2">Ações da campanha (uma por linha)<textarea rows={3} maxLength={20000} value={(editing.actions??[]).join("\n")} onChange={e=>setEditing({...editing,actions:e.target.value.split("\n")})} className="mt-1 w-full rounded-lg border p-3 text-sm"/></label><label className="text-xs font-semibold">Plataforma<select value={editing.platform} onChange={e=>setEditing({...editing,platform:e.target.value as CampaignPlatform})} className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"><option>Google Ads</option><option>Meta Ads</option><option>Outro</option></select></label>
    <label className="text-xs font-semibold">Situação<select value={editing.status} onChange={e=>setEditing({...editing,status:e.target.value as CampaignStatus})} className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm">{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label className="text-xs font-semibold sm:col-span-2">Objetivo<input value={editing.objective} maxLength={220} onChange={e=>setEditing({...editing,objective:e.target.value})} placeholder="Ex.: captação de leads" className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
    {([{key:"owner",label:"Responsável",max:120},{key:"commercialObjective",label:"Objetivo comercial",max:220},{key:"offer",label:"Oferta ou produto",max:240},{key:"audience",label:"Público",max:300}] as const).map(field=><label key={field.key} className="text-xs font-semibold">{field.label}<input value={editing[field.key]??""} maxLength={field.max} onChange={e=>setEditing({...editing,[field.key]:e.target.value})} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm"/></label>)}
    <label className="text-xs font-semibold">Início<input type="date" value={editing.startDate} onChange={e=>setEditing({...editing,startDate:e.target.value})} className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
    <label className="text-xs font-semibold">Fim<input type="date" value={editing.endDate} onChange={e=>setEditing({...editing,endDate:e.target.value})} className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
    <label className="text-xs font-semibold">Orçamento planejado (R$)<input type="number" min={0} step="0.01" value={editing.budget??""} onChange={e=>setEditing({...editing,budget:numberOrNull(e.target.value)})} className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
    <label className="text-xs font-semibold sm:col-span-2">Tipo de resultado principal<input maxLength={60} value={editing.resultLabel} onChange={e=>setEditing({...editing,resultLabel:e.target.value})} placeholder="Leads, mensagens, vendas..." className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
    <label className="text-xs font-semibold sm:col-span-2">Link externo da campanha (HTTPS)<input type="url" value={editing.dashboardUrl} onChange={e=>setEditing({...editing,dashboardUrl:e.target.value})} placeholder="https://ads.google.com/..." className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
    {https(editing.dashboardUrl)&&editing.dashboardUrl&&<a href={editing.dashboardUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#0060B9] sm:col-span-2">Abrir painel externo ↗</a>}
    <label className="text-xs font-semibold sm:col-span-2">Observações<textarea rows={3} value={editing.notes} maxLength={1200} onChange={e=>setEditing({...editing,notes:e.target.value})} placeholder="Acompanhamento e próximos ajustes" className="mt-1 w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm"/></label>
   </fieldset>
   {editProject&&([
    {heading:"Criativos e Conteúdos",field:"contentIds",source:"editorialCalendar",open:onOpenContent},
    {heading:"Execução",field:"taskIds",source:"executionTimeline",open:onOpenTask},
   ] as const).map(group=>{
    const selected=editing[group.field]??[];
    const resources=campaignResources(editProject.data?.[group.source]);
    const missing=selected.filter(id=>!resources.some(resource=>resource.id===id));
    const update=(id:string,checked:boolean)=>setEditing({
     ...editing,[group.field]:checked?[...new Set([...selected,id])]:selected.filter(value=>value!==id)
    });
    return <fieldset key={group.field} className="mt-5 rounded-xl border p-4">
     <legend className="px-1 text-sm font-semibold">{group.heading}</legend>
     {resources.length===0&&!missing.length&&<p className="text-xs text-[#697386]">Nenhum registro ativo neste projeto.</p>}
     <ul className="max-h-56 divide-y overflow-y-auto">
      {resources.map(resource=><li key={resource.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
       <label className="inline-flex items-center gap-2"><input type="checkbox" checked={selected.includes(resource.id)} onChange={e=>update(resource.id,e.target.checked)}/>{resource.title}</label>
       <span className="text-xs text-[#697386]">{campaignResourceStatus[resource.status??""]??resource.status??"Pendente"}</span>
       {editing.id&&selected.includes(resource.id)&&<button type="button" className="text-xs font-semibold text-[#0060B9]" onClick={()=>group.open(editProject.id,resource.id)}>Abrir detalhes</button>}
      </li>)}
      {missing.map(id=><li key={id} className="flex justify-between gap-2 py-2 text-sm"><span>Registro arquivado ou indisponível</span><button type="button" className="text-xs font-semibold text-[#0060B9]" onClick={()=>update(id,false)}>Remover vínculo</button></li>)}
     </ul>
    </fieldset>;
   })}
   {editing.id&&<h3 className="mt-5 text-sm font-semibold">Resultados</h3>}
   {editing.id&&<details className="mt-5 rounded-xl border border-[#E3E7F0] bg-[#F6F7FB] p-4"><summary className="cursor-pointer text-sm font-semibold text-[#0060B9]">Histórico mensal ({(editing.snapshots??[]).length})</summary>
    {(editing.snapshots??[]).length===0?<p className="mt-3 text-xs text-[#697386]">Sem dados de desempenho registrados.</p>:<div className="mt-3 space-y-2">{[...(editing.snapshots??[])].sort((a,b)=>b.month.localeCompare(a.month)).map(snapshot=><div key={snapshot.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-xs"><div><strong>{snapshot.month.split("-").reverse().join("/")}</strong><p className="mt-1 text-[#697386]">Investimento: {snapshot.spent==null?"—":money(snapshot.spent)} · Leads: {snapshot.leads??"—"} · Vendas: {snapshot.sales??"—"}</p></div><button type="button" onClick={()=>{setMonthFilter(snapshot.month);openSnapshot(editProjectId,editing);setSnapshotDraft({...snapshot});setEditing(null);}} className="cursor-pointer rounded-lg border border-[#B8D7F8] px-3 py-2 font-semibold text-[#0060B9]">Editar mês</button></div>)}</div>}
   </details>}
   {editing.id&&<p className="mt-3 text-xs text-[#697386]">Os dados de investimento e resultados são preenchidos na opção “Resultados do mês” de cada campanha, preservando o histórico. As métricas antigas da campanha, quando existirem, não entram nos relatórios mensais.</p>}
   </div><div className="flex shrink-0 justify-end gap-2 border-t border-[#E3E6ED] bg-white px-4 py-3 sm:px-7"><button type="button" disabled={saving} onClick={close} className="cursor-pointer rounded-lg border border-[#E3E7F0] px-4 py-2.5 text-sm">Cancelar</button><button type="button" disabled={saving} onClick={()=>void save()} className="rv-ds-action cursor-pointer rounded-lg bg-[#0073EA] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0060B9] disabled:opacity-50">{saving?"Salvando...":"Salvar campanha"}</button></div>
   </section></div>}
  {notice&&<p role="status" className="text-xs text-[#21683F]">{notice}</p>}
 </div>;
}
