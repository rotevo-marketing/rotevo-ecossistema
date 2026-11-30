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

test("approved icons render identically in sidebar and page title, including structured 02.01",()=>{
 const approved={"02.01":"refresh","02.02":"briefcase","02.03":"tools","02.04":"users-group",
 "02.05":"stethoscope","02.06":"shopping-cart","02.07":"folder-open","02.08":"search",
 "02.09":"boxing-glove","02.10":"flexed-biceps","03.01":"target-arrow","03.02":"dna",
 "03.03":"user","03.04":"flag","03.05":"user-check","03.06":"package",
 "04.01":"user","04.02":"arrows-split","04.03":"dna","04.04":"device-analytics",
 "04.05":"list","04.06":"chart-funnel","04.07":"speakerphone","04.08":"chart-dots-3",
 "04.09":"bolt","05.01":"timeline-event-text","05.02":"currency-dollar"};
 for(const page of planningV5Stages.flatMap(stage=>stage.pages)){
  assert.equal(page.icon,approved[page.code],page.code);
 }
 const ui=readFileSync(new URL("../../src/Components/strategic-editor/PlanningV5.tsx",import.meta.url),"utf8");
 const company=readFileSync(new URL("../../src/Components/strategic-editor/CompanyAnalysis0201.tsx",import.meta.url),"utf8");
 const uiStyle=readFileSync(new URL("../../src/Components/strategic-editor/PlanningV5.module.css",import.meta.url),"utf8");
 const companyStyle=readFileSync(new URL("../../src/Components/strategic-editor/CompanyAnalysis0201.module.css",import.meta.url),"utf8");
 assert.match(ui,/name=\{candidate.icon\}/);
 assert.match(ui,/name=\{page.icon\}/);
 assert.match(ui,/className=\{styles.pageTitle\}/);
 assert.match(ui,/CompanyAnalysis0201 icon=\{page.icon\}/);
 assert.match(company,/RotevoTablerIcon name=\{icon\}/);
 assert.match(company,/className=\{styles.pageTitle\}/);
 assert.match(uiStyle,/\.pageTitle svg \{ flex: 0 0 auto; color: currentColor; \}/);
 assert.match(companyStyle,/\.pageTitle svg \{ flex:0 0 auto;color:currentColor; \}/);
});
