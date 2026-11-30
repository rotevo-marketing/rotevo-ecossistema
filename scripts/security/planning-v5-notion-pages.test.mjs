import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {planningV5Stages,V5_TIMELINE_PAGE} from "../../src/lib/planning/v5.ts";

const expected=[
 ["Diagnosticar",["Análise da Empresa","Mercado e Concorrência","Diagnóstico Estratégico"]],
 ["Definir o Caminho",["Objetivos Estratégicos","DNA e Posicionamento","Perfil de Cliente Ideal (ICP)","Produtos e Ofertas"]],
 ["Conectar com o Cliente",["Personas e Jornadas de Compra","DNA do Conteúdo","Canais e Conteúdo","Aquisição, Conversão e Relacionamento"]],
 ["Plano de Ação",["Linha do Tempo","Investimentos e Resultados"]],
];

test("13 strategic presentation pages match approved Notion Docs order and names",()=>{
 assert.equal(planningV5Stages.length,4);
 assert.deepEqual(planningV5Stages.map(s=>[s.title,s.pages.map(p=>p.title)]),expected);
 assert.equal(planningV5Stages.reduce((n,s)=>n+s.pages.length,0),13);
 assert.equal(planningV5Stages.some(s=>s.title==="Investigar"),false);
 assert.equal(planningV5Stages.flatMap(s=>s.pages).some(p=>/Base Consolidada|Diagnóstico Inicial/.test(p.title)),false);
});

test("existing document codes are preserved without renumbering persisted content",()=>{
 assert.deepEqual(planningV5Stages.flatMap(s=>s.pages.map(p=>p.code)),
 ["02.01","02.05","02.06","03.01","03.02","03.03","03.04","04.01","04.02","04.03","04.04","05.01","05.02"]);
 assert.equal(V5_TIMELINE_PAGE,"05.01");
 assert.equal(new Set(planningV5Stages.flatMap(s=>s.pages.map(p=>p.code))).size,13);
});

test("presentation uses Tabler icons, not numeric navigation, in preview and edit",()=>{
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
