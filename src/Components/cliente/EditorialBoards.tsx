"use client";
import {useEffect,useMemo,useState} from "react";
import {request} from "@/lib/operations/api";
import {readMedia,previewSpec,type EditorialMedia} from "@/lib/editorial/media";
import {getEditorialChannel} from "@/lib/editorial/channels";

type Row={id:string;projectId:string;projectTitle:string;title:string;channel:string;format:string;publishDate:string;status:string;media?:EditorialMedia;visibleToClient?:boolean};
type Props={rows:Row[];mode:"kanban"|"feed";statusOf:(row:Row)=>string;statusLabel:(status:string)=>string;onSelect:(key:string)=>void};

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

export default function EditorialBoards({rows,mode,statusOf,statusLabel,onSelect}:Props){
 return mode==="kanban"?<Kanban rows={rows} statusOf={statusOf} statusLabel={statusLabel} onSelect={onSelect}/>:<Feed rows={rows} statusLabel={statusLabel} statusOf={statusOf} onSelect={onSelect}/>;
}

function Kanban({rows,statusOf,statusLabel,onSelect}:Omit<Props,"mode">){
 const columns=stages.map(s=>({...s,rows:rows.filter(r=>s.statuses.includes(statusOf(r))).sort((a,b)=>(a.publishDate||"9").localeCompare(b.publishDate||"9"))}));
 const other=rows.filter(r=>!known.has(statusOf(r)));
 if(other.length)columns.push({id:"other",label:"Sem etapa definida",statuses:[],rows:other});
 const shown=columns.filter(c=>c.id!=="published"||c.rows.length);
 return <div className="mt-4 flex snap-x gap-3 overflow-x-auto pb-2" role="region" aria-label="Quadro de conteúdos por etapa" tabIndex={0}>
  {shown.map(c=><section key={c.id} aria-labelledby={"kb-"+c.id} className="w-[min(18rem,85vw)] shrink-0 snap-start rounded-lg border border-[#E3E7F0] bg-[#F7F8FC] p-2">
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

function Feed({rows,statusOf,statusLabel,onSelect}:Omit<Props,"mode">){
 const ordered=useMemo(()=>[...rows].sort((a,b)=>(a.publishDate||"9").localeCompare(b.publishDate||"9")),[rows]);
 const coverOf=(r:Row)=>{const m=readMedia(r.media);if(!m)return null;const s=m.slides.find(x=>x.id===m.coverId)??m.slides[0];return s?(s.kind==="video"?s.poster:s.kind==="image"?s.asset:undefined)??null:null;};
 const ids=useMemo(()=>[...new Set(ordered.slice(0,48).map(coverOf).filter((v):v is string=>!!v).map(a=>a.slice(8)))],[ordered]); // eslint-disable-line react-hooks/exhaustive-deps
 const [links,setLinks]=useState<Record<string,string>>({});
 useEffect(()=>{let alive=true;if(!ids.length){Promise.resolve().then(()=>alive&&setLinks({}));return()=>{alive=false;};}
  request<{links:Record<string,string>}>("/api/assets/resolve","POST",{ids}).then(r=>alive&&setLinks(r.links??{})).catch(()=>alive&&setLinks({}));return()=>{alive=false;};},[ids]);
 if(!ordered.length)return <p className="mt-4 text-center text-xs text-[#586274]">Nenhum conteúdo para simular o feed.</p>;
 return <div className="mt-4"><p className="mb-2 text-xs text-[#586274]">Simulação da grade na ordem de publicação. É uma visão de planejamento da Rotevo, não uma cópia da rede social.</p>
  <ul className="mx-auto grid max-w-[640px] grid-cols-3 gap-1" aria-label="Feed simulado">
   {ordered.map(r=>{const cover=coverOf(r),src=cover?links[cover.slice(8)]:undefined,ch=getEditorialChannel(r.channel),spec=previewSpec(r.channel,r.format);
    return <li key={keyOf(r)}>
     <button type="button" onClick={()=>onSelect(keyOf(r))} aria-label={r.title+", "+dateLabel(r.publishDate)+", "+statusLabel(statusOf(r))} className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden bg-[#0B142A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0073EA]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src?<img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover"/>:<span className="flex h-full w-full items-center justify-center p-2 text-center text-[11px] font-semibold text-white">{r.title}</span>}
      <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">{spec.kind==="carousel"?"Carrossel":spec.kind==="reel"?"Reel":spec.kind==="story"?"Story":spec.kind==="video"?"Vídeo":ch.label}</span>
      <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">{dateLabel(r.publishDate)}</span>
     </button></li>;})}
  </ul></div>;
}
