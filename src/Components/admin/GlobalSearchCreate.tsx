"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {clientEnvironmentHref} from "@/Components/admin/ClientEnvironmentShell";
import {request} from "@/lib/operations/api";

export type SearchKind="Cliente"|"Tarefa"|"Conteúdo"|"Campanha";
export type SearchResult={kind:SearchKind;id:string;title:string;context:string;clientSlug:string;projectId:string;recordId?:string};
export type CreateKind="task"|"content"|"campaign"|"meeting";
export const CREATE_OPTIONS:{kind:CreateKind;label:string}[]=[{kind:"task",label:"Nova tarefa"},{kind:"content",label:"Novo conteúdo"},{kind:"campaign",label:"Nova campanha"},{kind:"meeting",label:"Nova reunião"}];
const icons:Record<SearchKind,"user"|"list-check"|"calendar-week"|"rocket">={Cliente:"user",Tarefa:"list-check",Conteúdo:"calendar-week",Campanha:"rocket"};
type State={status:"idle"|"loading"|"ready"|"error";results:SearchResult[];query:string};

/** Busca global no servidor (clientes, tarefas, conteúdos e campanhas do escopo do estrategista) e menu Criar. */
export default function GlobalSearchCreate({onSelect,onCreate}:{onSelect:(result:SearchResult)=>void;onCreate:(kind:CreateKind)=>void}){
 const [q,setQ]=useState("");const [menu,setMenu]=useState(false);
 const [state,setState]=useState<State>({status:"idle",results:[],query:""});
 const [retry,setRetry]=useState(0);
 const cache=useRef(new Map<string,SearchResult[]>());
 const seq=useRef(0);
 const term=q.trim();
 useEffect(()=>{
  if(term.length<2)return;
  const key=term.toLocaleLowerCase("pt-BR");
  const hit=cache.current.get(key);
  if(hit&&!retry){const t=window.setTimeout(()=>setState({status:"ready",results:hit,query:term}),0);return()=>window.clearTimeout(t);}
  const mine=++seq.current;
  const timer=window.setTimeout(()=>{
   setState(s=>({...s,status:"loading",query:term}));
   request<{results:SearchResult[]}>("/api/admin/search?q="+encodeURIComponent(term)).then(r=>{
    if(mine!==seq.current)return;
    cache.current.set(key,r.results);if(cache.current.size>30)cache.current.delete(cache.current.keys().next().value as string);
    setState({status:"ready",results:r.results,query:term});
   }).catch(()=>{if(mine===seq.current)setState({status:"error",results:[],query:term});});
  },300);
  return()=>window.clearTimeout(timer);
 },[term,retry]);
 const active=term.length>=2;
 const clear=()=>{setQ("");seq.current++;};
 const grouped=(["Cliente","Tarefa","Conteúdo","Campanha"] as SearchKind[]).map(kind=>({kind,rows:state.results.filter(r=>r.kind===kind)})).filter(g=>g.rows.length);
 return <div className="relative hidden items-center gap-2 md:flex">
  <div className="relative">
   <label className="sr-only" htmlFor="rv-global-search">Buscar clientes, tarefas, conteúdos e campanhas</label>
   <input id="rv-global-search" type="search" value={q} onChange={e=>{setQ(e.target.value);setRetry(0);}} onKeyDown={e=>{if(e.key==="Escape")clear();}} placeholder="Buscar em tudo" autoComplete="off" className="h-8 w-56 rounded-md border border-[#DCE1EB] bg-white px-3 text-xs text-[#1F2A44] focus:border-[#0060B9]"/>
   {active&&<div className="absolute right-0 top-9 z-50 w-96 max-w-[90vw] rounded-lg border border-[#DCE2EB] bg-white p-1 shadow-xl">
    {(state.status==="loading"||state.query!==term)&&state.status!=="error"&&<p role="status" className="p-3 text-xs text-[#586274]">Buscando…</p>}
    {state.status==="error"&&<div role="alert" className="p-3 text-xs text-[#A83E3E]">Não foi possível buscar agora. <button type="button" className="font-semibold underline" onClick={()=>setRetry(v=>v+1)}>Tentar novamente</button></div>}
    {state.status==="ready"&&state.query===term&&(grouped.length===0?<p role="status" className="p-3 text-xs text-[#586274]">Nenhum resultado para “{term}”.</p>:<div role="listbox" aria-label="Resultados da busca" className="max-h-[70vh] overflow-y-auto">
     {grouped.map(g=><div key={g.kind} role="group" aria-label={g.kind}><p className="px-3 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[#8A93A6]">{g.kind==="Cliente"?"Clientes":g.kind==="Tarefa"?"Tarefas":g.kind==="Conteúdo"?"Conteúdos":"Campanhas"}</p>
      {g.rows.map(r=>{const body=<><RotevoTablerIcon name={icons[r.kind]} size={16} stroke={1.7}/><span className="flex min-w-0 flex-col"><span className="truncate font-semibold text-[#1F2A44]">{r.title}</span><span className="truncate text-[#586274]">{r.kind} · {r.context}</span></span></>;
       const cls="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-[#4A5266] hover:bg-[#F1F6FD]";
       return r.kind==="Cliente"
        ?<Link key={r.kind+r.id} role="option" aria-selected="false" href={clientEnvironmentHref(r.clientSlug,"summary")} onClick={clear} className={cls}>{body}</Link>
        :<button key={r.kind+r.id} type="button" role="option" aria-selected="false" onClick={()=>{clear();onSelect(r);}} className={cls}>{body}</button>;})}
     </div>)}
    </div>)}
   </div>}
  </div>
  <div className="relative">
   <button type="button" aria-haspopup="menu" aria-expanded={menu} onClick={()=>setMenu(v=>!v)} onKeyDown={e=>{if(e.key==="Escape")setMenu(false);}} className="inline-flex h-8 items-center gap-1 rounded-md bg-[#0060B9] px-3 text-xs font-medium text-white"><RotevoTablerIcon name="square-rounded-plus" size={16} stroke={1.7}/>Criar</button>
   {menu&&<div role="menu" className="absolute right-0 top-9 z-50 w-52 rounded-lg border border-[#DCE2EB] bg-white p-1 shadow-xl">
    {CREATE_OPTIONS.map(a=><button key={a.kind} type="button" role="menuitem" onClick={()=>{setMenu(false);onCreate(a.kind);}} className="block w-full rounded-md px-3 py-2 text-left text-xs text-[#1F2A44] hover:bg-[#F1F6FD]">{a.label}</button>)}
   </div>}
  </div>
 </div>;
}
