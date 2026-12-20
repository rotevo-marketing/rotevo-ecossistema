"use client";
import type {EditorialMedia} from "@/lib/editorial/media";
import {getEditorialChannel} from "@/lib/editorial/channels";

type Row={id:string;projectId:string;projectTitle:string;title:string;channel:string;format:string;publishDate:string;status:string;media?:EditorialMedia;visibleToClient?:boolean};
type Props={rows:Row[];mode:"kanban";statusOf:(row:Row)=>string;statusLabel:(status:string)=>string;onSelect:(key:string)=>void};

// Mesmo item, mesmo detalhe, mesmo motor de aprovacao: estas visoes apenas reorganizam os conteudos filtrados.
const stages:{id:string;label:string;statuses:string[]}[]=[
 {id:"ideas",label:"Ideias",statuses:["idea","idea_pending","idea_changes","idea_approved"]},
 {id:"production",label:"Em produção",statuses:["production","recording"]},
 {id:"review",label:"Em revisão e aprovação",statuses:["review","awaiting_client","changes_requested"]},
 {id:"approved",label:"Aprovados e agendados",statuses:["approved","scheduled"]},
 {id:"published",label:"Publicados",statuses:["published"]}
];
const known=new Set(stages.flatMap(s=>s.statuses));
const keyOf=(r:Row)=>r.projectId+":"+r.id;
const dateLabel=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v.slice(8)+"/"+v.slice(5,7):"Sem data";

export default function EditorialBoards({rows,statusOf,statusLabel,onSelect}:Props){
 return <Kanban rows={rows} statusOf={statusOf} statusLabel={statusLabel} onSelect={onSelect}/>;
}

function Kanban({rows,statusOf,statusLabel,onSelect}:Omit<Props,"mode">){
 const columns=stages.map(s=>({...s,rows:rows.filter(r=>s.statuses.includes(statusOf(r))).sort((a,b)=>(a.publishDate||"9").localeCompare(b.publishDate||"9"))}));
 const other=rows.filter(r=>!known.has(statusOf(r)));
 if(other.length)columns.push({id:"other",label:"Sem etapa definida",statuses:[],rows:other});
 const shown=columns.filter(c=>c.id!=="published"||c.rows.length);
 return <div className="mt-4 flex snap-x gap-3 overflow-x-auto pb-2" role="region" aria-label="Quadro de conteúdos por etapa" tabIndex={0}>
  {shown.map(c=><section key={c.id} aria-labelledby={"kb-"+c.id} className="min-w-[min(15rem,85vw)] flex-1 basis-0 snap-start rounded-lg border border-[#E3E7F0] bg-[#F7F8FC] p-2">
   <h3 id={"kb-"+c.id} className="flex items-center justify-between px-1 py-1 text-xs font-bold text-[#344054]">{c.label}<span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#586274]">{c.rows.length}</span></h3>
   <ul className="mt-1 space-y-2">
    {c.rows.map(r=>{const ch=getEditorialChannel(r.channel);return <li key={keyOf(r)}>
     <button type="button" onClick={()=>onSelect(keyOf(r))} className="min-h-11 w-full cursor-pointer rounded-lg border border-[#E3E7F0] bg-white p-3 text-left hover:border-[#0073EA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0073EA]">
      <span className="block text-sm font-semibold text-[#1F2A44]">{r.title}</span>
      <span className="mt-1 block text-[11px] text-[#586274]">{ch.label}{r.format?" · "+r.format:""} · {dateLabel(r.publishDate)}</span>
      <span className="mt-1 block text-[11px] text-[#586274]">{r.projectTitle}</span>
      <span className="mt-2 inline-block rounded-full bg-[#E5F1FF] px-2 py-0.5 text-[11px] font-semibold text-[#0060B9]">{statusLabel(statusOf(r))}</span>
     </button></li>;})}
    {!c.rows.length&&<li className="px-1 py-3 text-xs text-[#586274]">Nenhum conteúdo nesta etapa.</li>}
   </ul>
  </section>)}
 </div>;
}
