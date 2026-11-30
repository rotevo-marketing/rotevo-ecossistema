import type {RotevoIconName} from "@/Components/RotevoTablerIcon";

export const PLANNING_V5 = 5 as const;

export function isPlanningV5(data: unknown): boolean {
  return typeof data === "object" && data !== null
    && "planningStructureVersion" in data && data.planningStructureVersion === PLANNING_V5;
}

// Notion Docs → Tipo: "Página estratégica" (13 pages, ordered 27–39).
// Source: Rotevo V5 / Estratégias / Docs, confirmed 2026-11-29 for
// Elania Piffer and Rosane Rubim. Internal studies (01 Investigar and
// detailed 02.xx research documents) are NOT presentation pages.
// Stable codes intentionally preserve pre-existing V5 document keys,
// avoiding any migration or destructive rewriting of client data.
export type PlanningPresentationPage = {code:string;title:string;icon:RotevoIconName};
export type PlanningPresentationStage = {code:string;title:string;icon:RotevoIconName;pages:readonly PlanningPresentationPage[]};

export const planningV5Stages: readonly PlanningPresentationStage[] = [
  {code:"02",title:"Diagnosticar",icon:"report",pages:[
    {code:"02.01",title:"Análise da Empresa",icon:"report"},
    {code:"02.05",title:"Mercado e Concorrência",icon:"search"},
    {code:"02.06",title:"Diagnóstico Estratégico",icon:"chart-dots-3"},
  ]},
  {code:"03",title:"Definir o Caminho",icon:"target-arrow",pages:[
    {code:"03.01",title:"Objetivos Estratégicos",icon:"target-arrow"},
    {code:"03.02",title:"DNA e Posicionamento",icon:"shape"},
    {code:"03.03",title:"Perfil de Cliente Ideal (ICP)",icon:"user-check"},
    {code:"03.04",title:"Produtos e Ofertas",icon:"shopping-bag"},
  ]},
  {code:"04",title:"Conectar com o Cliente",icon:"users",pages:[
    {code:"04.01",title:"Personas e Jornadas de Compra",icon:"users-group"},
    {code:"04.02",title:"DNA do Conteúdo",icon:"align-left"},
    {code:"04.03",title:"Canais e Conteúdo",icon:"device-analytics"},
    {code:"04.04",title:"Aquisição, Conversão e Relacionamento",icon:"chart-funnel"},
  ]},
  {code:"05",title:"Plano de Ação",icon:"calendar-week",pages:[
    {code:"05.01",title:"Linha do Tempo",icon:"timeline-event-text"},
    {code:"05.02",title:"Investimentos e Resultados",icon:"chart-bar"},
  ]},
] as const;

export const V5_TIMELINE_PAGE = "05.01";
