import type {RotevoIconName} from "@/Components/RotevoTablerIcon";

export const PLANNING_V5 = 5 as const;

export function isPlanningV5(data: unknown): boolean {
  return typeof data === "object" && data !== null
    && "planningStructureVersion" in data && data.planningStructureVersion === PLANNING_V5;
}

// Source: Notion / Rotevo V5 / Estratégias / Docs — Tipo "Estudo interno".
// Ordered by "Ordem", verified 2026-11-29 with Elania Piffer.
// The internal 01 Investigar / Base Consolidada is deliberately excluded.
// 27 studies in phases 02–05 become 27 individual platform pages.
// Persisted codes are immutable and remain the same; numbering is hidden only in the UI.
export type PlanningPresentationPage = {code:string;title:string;icon:RotevoIconName};
export type PlanningPresentationStage = {code:string;title:string;icon:RotevoIconName;pages:readonly PlanningPresentationPage[]};

export const planningV5Stages: readonly PlanningPresentationStage[] = [
  {code:"02",title:"Diagnosticar",icon:"report",pages:[
    {code:"02.01",title:"Análise da Empresa",icon:"report"},
    {code:"02.02",title:"Modelo de Negócio",icon:"shape"},
    {code:"02.03",title:"Análise Operacional",icon:"list-check"},
    {code:"02.04",title:"Recursos e Capacidade",icon:"users-group"},
    {code:"02.05",title:"Diagnóstico de Marketing",icon:"speakerphone"},
    {code:"02.06",title:"Diagnóstico Comercial",icon:"shopping-bag"},
    {code:"02.07",title:"Diagnóstico do Portfólio Atual",icon:"folder-open"},
    {code:"02.08",title:"Pesquisa de Mercado e Demanda",icon:"search"},
    {code:"02.09",title:"Concorrência e Benchmarking",icon:"chart-bar"},
    {code:"02.10",title:"Análise SWOT e SWOT Cruzada (TOWS)",icon:"arrows-split"},
  ]},
  {code:"03",title:"Definir o Caminho",icon:"target-arrow",pages:[
    {code:"03.01",title:"Objetivos Estratégicos",icon:"target-arrow"},
    {code:"03.02",title:"DNA da Empresa",icon:"shape"},
    {code:"03.03",title:"DNA do Especialista (condicional)",icon:"user"},
    {code:"03.04",title:"Posicionamento Estratégico",icon:"flag"},
    {code:"03.05",title:"Perfil de Cliente Ideal (ICP)",icon:"user-check"},
    {code:"03.06",title:"Produtos, Ofertas, Arquitetura e Precificação",icon:"shopping-bag"},
  ]},
  {code:"04",title:"Conectar com o Cliente",icon:"users",pages:[
    {code:"04.01",title:"Personas",icon:"users-group"},
    {code:"04.02",title:"Jornada de Compra por Persona",icon:"arrows-split"},
    {code:"04.03",title:"DNA do Conteúdo e Tom de Voz",icon:"align-left"},
    {code:"04.04",title:"Estratégia Individual dos Canais",icon:"device-analytics"},
    {code:"04.05",title:"Linhas Editoriais",icon:"list"},
    {code:"04.06",title:"Funil de Conteúdo",icon:"chart-funnel"},
    {code:"04.07",title:"Campanhas e Captação",icon:"speakerphone"},
    {code:"04.08",title:"Funil Comercial e CRM",icon:"chart-dots-3"},
    {code:"04.09",title:"Automações e Relacionamento",icon:"bolt"},
  ]},
  {code:"05",title:"Plano de Ação",icon:"calendar-week",pages:[
    {code:"05.01",title:"Linha do Tempo",icon:"timeline-event-text"},
    {code:"05.02",title:"Investimentos, Metas e Indicadores",icon:"chart-bar"},
  ]},
] as const;

export const V5_TIMELINE_PAGE = "05.01";
