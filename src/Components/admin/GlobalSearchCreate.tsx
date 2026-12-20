"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";

export type SearchEntry={id:string;kind:"Cliente"|"Tarefa"|"Conteúdo"|"Campanha";title:string;context:string;href:string};
const norm=(v:string)=>v.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu,"");
/** Busca global (clientes, tarefas, conteúdos, campanhas) e criação rápida contextual, sobre os dados já carregados. */
export default function GlobalSearchCreate({entries,quick}:{entries:SearchEntry[];quick:{label:string;href:string}[]}){
 const [q,setQ]=useState("");const [menu,setMenu]=useState(false);
 const results=useMemo(()=>{const n=norm(q.trim());if(n.length<2)return [];return entries.filter(e=>norm(e.title+" "+e.context).includes(n)).slice(0,8);},[q,entries]);
 return <div className="relative hidden items-center gap-2 md:flex">
  <div className="relative">
   <label className="sr-only" htmlFor="rv-global-search">Buscar clientes, tarefas, conteúdos e campanhas</label>
   <input id="rv-global-search" type="search" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setQ("");}} placeholder="Buscar em tudo" autoComplete="off" className="h-8 w-56 rounded-md border border-[#DCE1EB] bg-white px-3 text-xs text-[#1F2A44] focus:border-[#0060B9]"/>
   {results.length>0&&<ul role="listbox" aria-label="Resultados da busca" className="absolute right-0 top-9 z-50 w-80 rounded-lg border border-[#DCE2EB] bg-white p-1 shadow-xl">
    {results.map(r=><li key={r.kind+r.id} role="option" aria-selected="false"><Link href={r.href} onClick={()=>setQ("")} className="flex flex-col rounded-md px-3 py-2 text-xs hover:bg-[#F1F6FD]"><span className="font-semibold text-[#1F2A44]">{r.title}</span><span className="text-[#586274]">{r.kind} · {r.context}</span></Link></li>)}
   </ul>}
   {q.trim().length>=2&&results.length===0&&<p role="status" className="absolute right-0 top-9 z-50 w-80 rounded-lg border border-[#DCE2EB] bg-white p-3 text-xs text-[#586274] shadow-xl">Nenhum resultado para “{q.trim()}”.</p>}
  </div>
  <div className="relative">
   <button type="button" aria-haspopup="menu" aria-expanded={menu} onClick={()=>setMenu(v=>!v)} className="inline-flex h-8 items-center gap-1 rounded-md bg-[#0060B9] px-3 text-xs font-medium text-white"><RotevoTablerIcon name="square-rounded-plus" size={16} stroke={1.7}/>Criar</button>
   {menu&&<div role="menu" className="absolute right-0 top-9 z-50 w-52 rounded-lg border border-[#DCE2EB] bg-white p-1 shadow-xl">
    {quick.map(a=><Link key={a.label} role="menuitem" href={a.href} onClick={()=>setMenu(false)} className="block rounded-md px-3 py-2 text-xs text-[#1F2A44] hover:bg-[#F1F6FD]">{a.label}</Link>)}
   </div>}
  </div>
 </div>;
}
