import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {planningV5Stages,V5_TIMELINE_PAGE} from "../../src/lib/planning/v5.ts";

const expected=[
 ["Diagnosticar",[
  "Análise da Empresa","Modelo de Negócio","Análise Operacional","Recursos e Capacidade",
  "Diagnóstico de Marketing","Diagnóstico Comercial","Diagnóstico do Portfólio Atual",
  "Pesquisa de Mercado e Demanda","Concorrência e Benchmarking","Análise SWOT e SWOT Cruzada (TOWS)"]],
 ["Definir o Caminho",[
  "Objetivos Estratégicos","DNA da Empresa","DNA do Especialista (condicional)",
  "Posicionamento Estratégico","Perfil de Cliente Ideal (ICP)",
  "Produtos, Ofertas, Arquitetura e Precificação"]],
 ["Conectar com o Cliente",[
  "Personas","Jornada de Compra por Persona","DNA do Conteúdo e Tom de Voz",
  "Estratégia Individual dos Canais","Linhas Editoriais","Funil de Conteúdo",
  "Campanhas e Captação","Funil Comercial e CRM","Automações e Relacionamento"]],
 ["Plano de Ação",["Linha do Tempo","Investimentos, Metas e Indicadores"]],
];

test("27 Notion study Docs become 27 independent pages in original order",()=>{
 assert.equal(planningV5Stages.length,4);
 assert.deepEqual(planningV5Stages.map(s=>[s.title,s.pages.map(p=>p.title)]),expected);
 assert.deepEqual(planningV5Stages.map(s=>s.pages.length),[10,6,9,2]);
 assert.equal(planningV5Stages.reduce((n,s)=>n+s.pages.length,0),27);
 assert.equal(planningV5Stages.some(s=>s.title==="Investigar"),false);
 assert.equal(planningV5Stages.flatMap(s=>s.pages).some(p=>/Base Consolidada|Diagnóstico Inicial/.test(p.title)),false);
});

test("Notion study document codes remain mapped one-to-one, no data migration",()=>{
 assert.deepEqual(planningV5Stages.flatMap(s=>s.pages.map(p=>p.code)),
 ["02.01","02.02","02.03","02.04","02.05","02.06","02.07","02.08","02.09","02.10",
 "03.01","03.02","03.03","03.04","03.05","03.06",
 "04.01","04.02","04.03","04.04","04.05","04.06","04.07","04.08","04.09","05.01","05.02"]);
 assert.equal(V5_TIMELINE_PAGE,"05.01");
 assert.equal(new Set(planningV5Stages.flatMap(s=>s.pages.map(p=>p.code))).size,27);
});

test("presentations show Tabler icons in both preview and editor, not numbering",()=>{
 const ui=readFileSync(new URL("../../src/Components/strategic-editor/PlanningV5.tsx",import.meta.url),"utf8");
 const icons=readFileSync(new URL("../../src/Components/RotevoTablerIcon.tsx",import.meta.url),"utf8");
 for(const stage of planningV5Stages){
  assert.match(icons,new RegExp('"' + stage.icon + '":'));
  for(const page of stage.pages)assert.match(icons,new RegExp('"' + page.icon + '":'));
 }
 assert.match(ui,/const stages = planningV5Stages;/);
 assert.match(ui,/useState<string>\("02\.01"\)/);
 assert.match(ui,/name=\{item.icon\}/);
 assert.match(ui,/name=\{candidate.icon\}/);
 assert.doesNotMatch(ui,/\{item.code\} \| \{item.title\}/);
 assert.doesNotMatch(ui,/<span[^>]*>\{candidate.code\}<\/span>/);
 assert.match(ui,/key=\{candidate.code\}/);
 assert.doesNotMatch(ui,/visibleStages|preview \? visibleStages/);
 assert.match(ui,/activeTimeline && preview && timeline/);
 assert.match(ui,/showCompanyAnalysis/);
});
