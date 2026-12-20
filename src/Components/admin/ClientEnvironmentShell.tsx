"use client";
import type {ReactNode} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";

export const clientEnvironmentTabs=[
 {id:"summary",label:"Resumo"},{id:"register",label:"Cadastro"},{id:"onboarding",label:"Onboarding"},{id:"planning",label:"Planejamento"},
 {id:"content",label:"Conteúdo"},{id:"tasks",label:"Tarefas"},{id:"campaigns",label:"Campanhas"},{id:"meetings",label:"Reuniões"},{id:"finance",label:"Financeiro"},{id:"files",label:"Arquivos"},{id:"history",label:"Histórico"},{id:"portal",label:"Ver como cliente"}
] as const;
export type ClientEnvironmentTab=typeof clientEnvironmentTabs[number]["id"];
export const readClientEnvironmentTab=(value:string|null):ClientEnvironmentTab=>clientEnvironmentTabs.some(t=>t.id===value)?value as ClientEnvironmentTab:"summary";
/** Endereco estavel do ambiente: /admin?section=clients&client=<slug>&tab=<aba>. */
export const clientEnvironmentHref=(slug:string,tab:ClientEnvironmentTab="summary")=>"/admin?section=clients&client="+encodeURIComponent(slug)+"&tab="+tab;

// O Ambiente do Cliente centraliza, por URL, as areas ja existentes filtradas pelo cliente. Nao cria dados nem fluxos novos.
export default function ClientEnvironmentShell({name,slug,tab,onTab,children}:{name:string;slug:string;tab:ClientEnvironmentTab;onTab:(tab:ClientEnvironmentTab)=>void;children:ReactNode}){
 return <div className="rv-ds-module mt-5 space-y-4">
  <nav aria-label="Navegação do cliente" className="flex flex-wrap items-center gap-2 text-sm">
   <a href="/admin?section=clients" className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-semibold text-[#0060B9] hover:bg-[#E5F1FF]"><RotevoTablerIcon name="chevron-left" size={16}/>Clientes</a>
   <span aria-hidden="true" className="text-[#586274]">/</span><h2 className="text-base font-bold text-[#344054]">{name}</h2>
  </nav>
  <div role="tablist" aria-label={"Ambiente de "+name} className="flex gap-1 overflow-x-auto border-b border-[#E3E7F0]">
   {clientEnvironmentTabs.map(t=><button key={t.id} role="tab" id={"cenv-tab-"+t.id} aria-selected={tab===t.id} aria-controls="cenv-panel" tabIndex={tab===t.id?0:-1} type="button" onClick={()=>onTab(t.id)}
    onKeyDown={e=>{if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft")return;e.preventDefault();const i=clientEnvironmentTabs.findIndex(x=>x.id===tab),n=clientEnvironmentTabs[(i+(e.key==="ArrowRight"?1:clientEnvironmentTabs.length-1))%clientEnvironmentTabs.length];onTab(n.id);requestAnimationFrame(()=>document.getElementById("cenv-tab-"+n.id)?.focus());}}
    className={"min-h-11 shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-3 text-sm font-semibold "+(tab===t.id?"border-[#0073EA] text-[#0060B9]":"border-transparent text-[#586274] hover:text-[#1F2A44]")}>{t.label}</button>)}
  </div>
  <div role="tabpanel" id="cenv-panel" aria-labelledby={"cenv-tab-"+tab} data-client-slug={slug}>{children}</div>
 </div>;
}
