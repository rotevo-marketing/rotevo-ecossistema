"use client";
import {useMemo} from "react";
import {editorialStatusLabel} from "@/Components/cliente/EditorialCalendar";
import {readMedia} from "@/lib/editorial/media";
import {readPlanningLink} from "@/lib/planning/externalLink";

type Item={id:string;title:string;driveUrl?:string;referenceUrl?:string;activityLog?:{at:string;summary:string}[];completedAt?:string;dueDate?:string;archivedAt?:string;deletedAt?:string;status?:string;channel?:string;publishDate?:string;version?:string;media?:unknown};
export type RegistryProject={id:string;title:string;slug:string;status:string;created_at:string;updated_at:string;description:string|null;data:{executionTimeline?:Item[];editorialCalendar?:Item[];[k:string]:unknown}|null};
const fmt=(d:string)=>{const t=new Date(d);return Number.isNaN(t.getTime())?"—":new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(t);};
const safe=(u?:string)=>{try{const x=new URL(u??"");return x.protocol==="https:"?x.href:null;}catch{return null;}};
const Empty=({text}:{text:string})=><p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">{text}</p>;
const Card=({title,children}:{title:string;children:React.ReactNode})=><section className="rounded-lg border border-[#E3E7F0] bg-white p-4"><h3 className="text-sm font-semibold text-[#1F2A44]">{title}</h3><div className="mt-3">{children}</div></section>;

/** Visões de leitura do ambiente do cliente (Cadastro, Arquivos, Histórico): só agregam dados já existentes dos projetos do cliente. */
export default function ClientRegistryPanel({mode,clientName,clientSlug,projects}:{mode:"register"|"files"|"history";clientName:string;clientSlug:string;projects:RegistryProject[]}){
 const files=useMemo(()=>{
  const out:{id:string;name:string;origin:string;url:string|null;note?:string}[]=[];
  for(const p of projects){
   const pl=readPlanningLink(p.data);if(pl)out.push({id:p.id+"pl",name:pl.title||"Planejamento estratégico",origin:"Planejamento",url:safe(pl.url)});
   for(const t of p.data?.executionTimeline??[]){if(t.archivedAt||t.deletedAt)continue;for(const u of [t.driveUrl,t.referenceUrl])if(u)out.push({id:p.id+t.id+u,name:t.title,origin:"Tarefa",url:safe(u)});}
   for(const e of p.data?.editorialCalendar??[]){if(e.archivedAt||e.deletedAt)continue;if(e.driveUrl)out.push({id:p.id+e.id+"d",name:e.title,origin:"Conteúdo",url:safe(e.driveUrl)});
    const m=readMedia(e.media);if(m)for(const s of m.slides)out.push({id:p.id+e.id+s.id,name:e.title,origin:"Conteúdo",url:s.kind==="link"?safe(s.url):null,note:s.kind==="link"?"Link externo":(s.kind==="video"?"Vídeo":"Imagem")+" no armazenamento privado"});}
  }
  return out;
 },[projects]);
 const history=useMemo(()=>{
  const out:{at:string;text:string;scope:string}[]=[];
  for(const p of projects){
   out.push({at:p.created_at,text:"Projeto “"+p.title+"” criado",scope:"Cadastro"});
   for(const t of p.data?.executionTimeline??[]){for(const a of t.activityLog??[])out.push({at:a.at,text:t.title+" — "+a.summary,scope:"Tarefa"});if(t.completedAt)out.push({at:t.completedAt,text:"Tarefa concluída: "+t.title,scope:"Tarefa"});}
   for(const e of p.data?.editorialCalendar??[])if(e.publishDate&&!e.deletedAt)out.push({at:e.publishDate,text:"Conteúdo “"+e.title+"” — "+editorialStatusLabel(String(e.status??"")),scope:"Conteúdo"});
  }
  return out.filter(x=>x.at).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,60);
 },[projects]);
 if(mode==="register")return <div className="grid gap-3 lg:grid-cols-2">
  <Card title="Dados do cliente"><dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm"><dt className="text-[#586274]">Nome</dt><dd className="font-medium text-[#1F2A44]">{clientName}</dd><dt className="text-[#586274]">Identificador</dt><dd>{clientSlug}</dd><dt className="text-[#586274]">Frentes de trabalho</dt><dd>{projects.length}</dd><dt className="text-[#586274]">Última atualização</dt><dd>{projects.length?fmt(projects.map(p=>p.updated_at).sort().at(-1)!):"—"}</dd></dl></Card>
  <Card title="Serviços e frentes"><ul className="space-y-2 text-sm">{projects.map(p=><li key={p.id} className="flex items-center justify-between gap-2 rounded-md border border-[#E3E7F0] px-3 py-2"><span className="font-medium text-[#1F2A44]">{p.title}</span><span className="rounded-full bg-[#E8F1FB] px-2 py-0.5 text-xs text-[#0B4A8F]">{p.status==="in_progress"?"Em andamento":p.status==="published"?"Publicado":p.status==="archived"?"Arquivado":"Rascunho"}</span></li>)}{!projects.length&&<Empty text="Nenhuma frente cadastrada."/>}</ul></Card>
  <Card title="Contratos e Financeiro"><Empty text="Contratos e parcelas aparecem aqui quando o módulo Financeiro estiver conectado e houver contratos cadastrados para este cliente."/></Card>
 </div>;
 if(mode==="files")return <Card title={"Arquivos de "+clientName}>{files.length?<ul className="divide-y divide-[#E3E7F0] text-sm">{files.map(f=><li key={f.id} className="flex items-center justify-between gap-3 py-2"><span><span className="font-medium text-[#1F2A44]">{f.name}</span><span className="ml-2 text-xs text-[#586274]">{f.origin}{f.note?" · "+f.note:""}</span></span>{f.url?<a href={f.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-[#0060B9] hover:underline">Abrir</a>:<span className="text-xs text-[#586274]">Abrir pelo conteúdo</span>}</li>)}</ul>:<Empty text="Nenhum arquivo ou link vinculado ainda. Materiais enviados em conteúdos e tarefas aparecem aqui."/>}</Card>;
 return <Card title={"Histórico de "+clientName}>{history.length?<ol className="space-y-2 border-l-2 border-[#E3E7F0] pl-4 text-sm">{history.map((h,i)=><li key={i}><span className="text-xs text-[#586274]">{fmt(h.at)} · {h.scope}</span><p className="text-[#1F2A44]">{h.text}</p></li>)}</ol>:<Empty text="Sem registros de histórico ainda."/>}</Card>;
}
