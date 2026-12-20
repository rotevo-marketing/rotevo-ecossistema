"use client";
import {useEffect,useState} from "react";
import {brl,displayDate,balance,type ClientFinanceState} from "@/lib/finance/model";
const labels={active:"Vigente",paused:"Pausado",closed:"Encerrado"} as const;
/** Contratos do próprio cliente vindos do Financeiro (somente leitura); só aparece quando o módulo está conectado e autorizado. */
export default function ClientFinanceContracts({emptyFallback=null}:{emptyFallback?:React.ReactNode}){
 const [data,setData]=useState<ClientFinanceState|null>(null),[done,setDone]=useState(!["local","connected"].includes(process.env.NEXT_PUBLIC_ROTEVO_FINANCE_MODE??""));
 useEffect(()=>{if(!["local","connected"].includes(process.env.NEXT_PUBLIC_ROTEVO_FINANCE_MODE??""))return;let live=true;import("@/lib/finance/api").then(m=>m.financeRequest(true)).then(r=>{if(live)setData(r);}).catch(()=>{}).finally(()=>{if(live)setDone(true);});return()=>{live=false;};},[]);
 const contracts=data?.contracts??[];if(!done)return <p role="status" className="text-sm text-[#697386]">Consultando seus contratos…</p>;
 if(!data||!contracts.length)return <>{emptyFallback}</>;
 return <section aria-label="Contratos e mensalidades" className="space-y-3">{contracts.map(c=>{
  const next=data.invoices.filter(i=>!i.cancelled&&balance(i)>0).sort((a,b)=>a.due_date.localeCompare(b.due_date)).slice(0,3);
  return <article key={c.id} className="rounded-xl border border-[#E3E6ED] bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-[#323647]">{c.title}</h2><p className="mt-1 text-sm text-[#606D82]">Rotevo Estratégia &amp; Consultoria</p></div><span className="rounded-full bg-[#E0F5E8] px-3 py-1.5 text-xs font-semibold text-[#176F40]">{labels[c.status]}</span></div>
  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4"><div><dt className="text-[#606D82]">Início</dt><dd className="font-medium">{displayDate(c.start_date)}</dd></div><div><dt className="text-[#606D82]">Término</dt><dd className="font-medium">{c.end_date?displayDate(c.end_date):"Prazo indeterminado"}</dd></div><div><dt className="text-[#606D82]">Mensalidade</dt><dd className="font-medium">{brl(c.monthly_cents)}</dd></div><div><dt className="text-[#606D82]">Vencimento</dt><dd className="font-medium">Todo dia {c.due_day}</dd></div></dl>
  {!!next.length&&<div className="mt-4 border-t border-[#E3E7F0] pt-3"><h3 className="text-sm font-semibold">Próximas parcelas</h3><ul className="mt-2 space-y-1 text-sm">{next.map(i=><li key={i.id} className="flex justify-between"><span>Vencimento {displayDate(i.due_date)}</span><span className="font-medium">{brl(balance(i))}</span></li>)}</ul></div>}</article>;})}</section>;
}
