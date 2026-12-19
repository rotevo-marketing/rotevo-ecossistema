"use client";
import {useEffect,useState} from "react";
import {request} from "@/lib/operations/api";
import {editorialStatuses} from "@/Components/cliente/EditorialCalendar";

type Preview={client:{name:string};modules:string[];projects:{id:string;title:string;data:{editorialCalendar?:{id:string;title:string;channel:string;publishDate:string;status:string;version?:string}[];executionTimeline:{id:string;title:string;status:string;dueDate?:string}[]}}[]};

// Somente leitura: exatamente os itens que a projecao do Portal entrega ao cliente (nada interno, sem acoes de decisao).
export default function ClientPortalPreview({clientId}:{clientId:string}){
 const [data,setData]=useState<Preview|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{let alive=true;request<Preview>("/api/admin/client-preview?clientId="+encodeURIComponent(clientId)).then(r=>{if(alive){setData(r);setLoading(false);}}).catch(()=>{if(alive){setError("Não foi possível carregar a visão do cliente.");setLoading(false);}});return()=>{alive=false;};},[clientId]);
 if(loading)return <p role="status" className="text-sm text-[#525B70]">Carregando a visão do cliente…</p>;
 if(error||!data)return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error||"Sem dados."}</p>;
 return <div className="space-y-4">
  <p className="rounded-lg border border-[#B8D7F8] bg-[#E5F1FF] p-3 text-sm text-[#0B3A6B]">Visão somente leitura do que {data.client.name} enxerga no Portal. Aprovações e pedidos só podem ser feitos pelo próprio cliente.</p>
  {!data.projects.length&&<p className="text-sm text-[#525B70]">Nenhum projeto autorizado para você neste cliente.</p>}
  {data.projects.map(p=><section key={p.id} aria-labelledby={"pv-"+p.id} className="rounded-lg border border-[#E3E7F0] bg-white p-4">
   <h3 id={"pv-"+p.id} className="text-sm font-bold text-[#1F2A44]">{p.title}</h3>
   <div className="mt-3 grid gap-4 md:grid-cols-2">
    <div><h4 className="text-xs font-semibold text-[#344054]">Conteúdos compartilhados ({p.data.editorialCalendar?.length??0})</h4>
     <ul className="mt-2 space-y-1 text-sm">{(p.data.editorialCalendar??[]).map(c=><li key={c.id} className="flex justify-between gap-2"><span>{c.title}</span><span className="shrink-0 text-xs text-[#586274]">{editorialStatuses[c.status as keyof typeof editorialStatuses]??c.status}</span></li>)}{!(p.data.editorialCalendar??[]).length&&<li className="text-xs text-[#586274]">Nada compartilhado.</li>}</ul></div>
    <div><h4 className="text-xs font-semibold text-[#344054]">Tarefas compartilhadas ({p.data.executionTimeline.length})</h4>
     <ul className="mt-2 space-y-1 text-sm">{p.data.executionTimeline.map(t=><li key={t.id} className="flex justify-between gap-2"><span>{t.title}</span><span className="shrink-0 text-xs text-[#586274]">{t.dueDate??""}</span></li>)}{!p.data.executionTimeline.length&&<li className="text-xs text-[#586274]">Nada compartilhado.</li>}</ul></div>
   </div></section>)}
 </div>;
}
