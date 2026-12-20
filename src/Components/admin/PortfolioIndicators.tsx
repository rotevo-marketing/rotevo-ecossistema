"use client";
import {useMemo} from "react";
import {balance,brl,todayInBrazil,type FinanceState} from "@/lib/finance/model";
import {matchesOverviewDeadline} from "@/lib/overview/model";
type P={id:string;status?:string;clients?:{id?:string;name:string}|{id?:string;name:string}[]|null;data:{executionTimeline?:{dueDate?:string;status?:string;archivedAt?:string;deletedAt?:string;completedAt?:string}[];editorialCalendar?:{status?:string;visibleToClient?:boolean;archivedAt?:string;deletedAt?:string}[]}|null};
const clientOf=(p:P)=>Array.isArray(p.clients)?p.clients[0]:p.clients;
/** Indicadores gerenciais da carteira de clientes: mesmos critérios dos módulos de origem (tarefas, conteúdo, financeiro). */
export default function PortfolioIndicators({projects,financial}:{projects:P[];financial:FinanceState|null}){
 const today=todayInBrazil();
 const rows=useMemo(()=>{
  const map=new Map<string,{name:string;overdue:number;approvals:number;late:number}>();
  for(const p of projects){
   if(p.status==="archived")continue;const c=clientOf(p);if(!c)continue;const key=c.id??c.name;
   const row=map.get(key)??{name:c.name,overdue:0,approvals:0,late:0};
   for(const t of p.data?.executionTimeline??[])if(!t.archivedAt&&!t.deletedAt&&matchesOverviewDeadline(t as never,"overdue",today))row.overdue++;
   for(const e of p.data?.editorialCalendar??[])if(!e.archivedAt&&!e.deletedAt&&e.visibleToClient===true&&e.status==="awaiting_client")row.approvals++;
   if(c.id&&financial)row.late+=financial.invoices.filter(i=>i.direction==="in"&&i.client_id===c.id&&!i.cancelled&&balance(i)>0&&i.due_date<today).reduce((n,i)=>n+balance(i),0);
   map.set(key,row);
  }
  return [...map.values()].sort((a,b)=>(b.overdue+b.approvals+(b.late>0?1:0))-(a.overdue+a.approvals+(a.late>0?1:0)));
 },[projects,financial,today]);
 if(!rows.length)return null;
 const attention=rows.filter(r=>r.overdue||r.approvals||r.late).length;
 return <section className="rv-overview-panel" aria-label="Carteira de clientes"><div className="flex items-center justify-between"><h3 className="font-semibold">Carteira de clientes</h3><span className="text-xs text-[#5B6578]">{rows.length} ativos · {attention} pedem atenção</span></div>
  <ul className="mt-3 divide-y divide-[#E3E7F0] text-sm">{rows.slice(0,8).map(r=><li key={r.name} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="font-medium text-[#1F2A44]">{r.name}</span><span className="flex flex-wrap gap-2 text-xs"><span className={r.overdue?"text-[#9B1C2C]":"text-[#5B6578]"}>{r.overdue} atrasada(s)</span><span className={r.approvals?"text-[#916000]":"text-[#5B6578]"}>{r.approvals} aprovação(ões)</span>{financial&&<span className={r.late?"text-[#9B1C2C]":"text-[#5B6578]"}>{r.late?brl(r.late)+" em atraso":"Financeiro em dia"}</span>}</span></li>)}</ul></section>;
}
