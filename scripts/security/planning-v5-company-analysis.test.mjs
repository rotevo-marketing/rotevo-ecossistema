import test from "node:test";
import assert from "node:assert/strict";
import {EMPTY_COMPANY_ANALYSIS,parseCompanyAnalysis,validCompanyAnalysis,publicCompanyAnalysis,companyAnalysisForEditing,validCompanyAnalysisTransition} from "../../src/lib/planning/companyAnalysis.ts";
import {companyLink,normalizeCompanyText,companyTextFromPlain} from "../../src/lib/planning/companyAnalysisRichText.ts";
import {projectForActivePresentation as projectForPresentation} from "../../src/lib/security/projectForPresentation.ts";

const identity={...EMPTY_COMPANY_ANALYSIS.identity,displayName:"Empresa Sintética",mainActivity:"Serviços de treinamento",founded:"2020",traits:[{id:"trait-1",title:"Atendimento online",description:"Entrega realizada à distância.",evidence:"Evidence strictly internal"}]};
const sample={...structuredClone(EMPTY_COMPANY_ANALYSIS),identity,history:{milestones:[{id:"m-1",title:"Início das atividades",description:"Atuação individual.",period:"2020"}],reading:"Trajetória baseada em informação declarada."}};

test("02.01 valida estrutura completa e preserva registros repetíveis",()=>{
 assert.equal(validCompanyAnalysis(sample),true);
 assert.equal(parseCompanyAnalysis(sample).identity.displayName,"Empresa Sintética");
 assert.equal(parseCompanyAnalysis(sample).history.milestones[0].period,"2020");
 assert.equal(validCompanyAnalysis({...sample,history:{milestones:[]}}),false);
 assert.equal(validCompanyAnalysis({...sample,identity:{...sample.identity,traits:Array.from({length:101},(_,i)=>({id:String(i),title:"X",description:"Y"}))}}),false);
});

test("02.01 preserva o legado completo e só reaproveita áreas classificadas como frentes",()=>{
 const old={...sample,organization:{...sample.organization,entries:[
  {id:"front",kind:"workstream",title:"Formação",description:"Cursos",evidence:"Anotação interna"},
  {id:"person",kind:"person",title:"Pessoa fictícia",description:"Equipe"},
 ]}};
 const draft=companyAnalysisForEditing(old);
 assert.deepEqual(draft.areas.map(({name,status})=>[name,status]),[["Formação",""]]);
 assert.deepEqual(draft.legacySnapshot,old);
 assert.equal(validCompanyAnalysisTransition(old,draft,null,null),true);
 assert.equal(validCompanyAnalysisTransition(old,{...draft,legacySnapshot:undefined},null,null),false);
 assert.doesNotMatch(JSON.stringify(publicCompanyAnalysis(draft)),/Anotação interna|Pessoa fictícia|legacySnapshot/);
});

test("02.01 mantém revisão, aprovação, snapshot e edições posteriores independentes",()=>{
 const draft={...companyAnalysisForEditing(null),about:companyTextFromPlain("Empresa sintética"),areas:[1,2,3].map(n=>({id:String(n),name:`Área ${n}`,description:companyTextFromPlain(`Descrição ${n}`),status:"paused"}))};
 const review={...draft,reviewStatus:"review"};
 const approved={...draft,reviewStatus:"approved"};
 const snapshot=publicCompanyAnalysis(approved);
 assert.equal(validCompanyAnalysisTransition(undefined,draft,undefined,undefined),true);
 assert.equal(validCompanyAnalysisTransition(draft,approved,null,null),false);
 assert.equal(validCompanyAnalysisTransition(draft,review,null,null),true);
 assert.equal(validCompanyAnalysisTransition(review,approved,null,null),true);
 assert.equal(validCompanyAnalysisTransition(review,approved,null,snapshot),false);
 assert.equal(validCompanyAnalysisTransition(review,review,null,snapshot),false);
 assert.equal(validCompanyAnalysisTransition(approved,approved,null,snapshot),true);
 const changed={...draft,areas:draft.areas.slice().reverse(),context:companyTextFromPlain("Próxima versão")};
 assert.equal(validCompanyAnalysisTransition(approved,changed,snapshot,snapshot),true);
 const row={id:"fixture",client_id:"fixture-client",title:"Sintético",slug:"fixture",description:null,status:"published",clients:null,
  data:{planningStructureVersion:5,portalModules:["planning"],companyAnalysis0201:changed,publishedCompanyAnalysis0201:snapshot}};
 const shown=projectForPresentation(row,false,["planning"]);
 assert.deepEqual(shown.data.companyAnalysis0201.areas.map(area=>area.name),["Área 1","Área 2","Área 3"]);
 assert.doesNotMatch(JSON.stringify(shown),/paused|Próxima versão|reviewStatus/);
});

test("02.01 preserva o documento rico por JSON e valida formas, atributos e links",()=>{
 const text={type:"text",text:"Trecho",marks:[{type:"bold"},{type:"italic"},{type:"underline"},{type:"link",attrs:{href:"https://example.org/"}}]};
 const paragraph={type:"paragraph",content:[text]};
 const doc={type:"doc",content:[paragraph,{type:"bulletList",content:[{type:"listItem",content:[paragraph]}]},
  {type:"orderedList",attrs:{start:3},content:[{type:"listItem",content:[paragraph]}]}]};
 assert.deepEqual(normalizeCompanyText(JSON.parse(JSON.stringify(doc))),doc);
 assert.equal(normalizeCompanyText({type:"doc",content:[{type:"script"}]}),null);
 assert.equal(companyLink("http://example.org/"),null);
 assert.equal(companyLink("https://user@example.org/"),null);
 const enriched={...doc,style:"arbitrary",onClick:"arbitrary"};
 assert.deepEqual(normalizeCompanyText(enriched),doc);
 assert.equal(validCompanyAnalysis({...companyAnalysisForEditing(null),about:enriched}),false);
});
test("02.01 não publica evidências internas",()=>{
 const visible=publicCompanyAnalysis(sample);
 assert.equal(visible?.identity.traits[0].title,"Atendimento online");
 assert.equal(JSON.stringify(visible).includes("Evidence strictly internal"),false);
});
test("02.01 separa rascunho, página disponibilizada e publicação do projeto",()=>{
 const base={id:"synthetic",client_id:"client",title:"Sintético",slug:"synthetic",description:null,clients:null,status:"draft",
 data:{planningStructureVersion:5,companyAnalysis0201:sample,portalModules:["planning"]}};
 assert.equal(projectForPresentation(base,false,["planning"]),null);
 const publishedProject={...base,status:"published"};
 assert.equal(projectForPresentation(publishedProject,false,["planning"]).data.companyAnalysis0201,null);
 const publishedPage={...publishedProject,data:{...base.data,publishedCompanyAnalysis0201:publicCompanyAnalysis(sample)}};
 const p=projectForPresentation(publishedPage,false,["planning"]);
 assert.equal(p.data.companyAnalysis0201.identity.displayName,"Empresa Sintética");
 assert.equal(JSON.stringify(p).includes("Evidence strictly internal"),false);
 const hidden={...publishedPage,data:{...publishedPage.data,portalModules:["content"]}};
 assert.equal(projectForPresentation(hidden,false,["planning"]),null);
});


test("existing planning renders the V5 shell without copying or projecting historical documents",()=>{
 const historical={id:"synthetic",client_id:"client",title:"Sintético",slug:"synthetic",description:null,clients:null,status:"published",
 data:{ecosystem2027:{documents:{"02.01":{publishedContent:"HISTORICAL",content:"PRIVATE"}}},
 companyAnalysis0201:sample,executionTimeline:[{id:"shared",title:"Compartilhado",visibleToClient:true},{id:"internal",title:"Interno"}]}};
 const original=structuredClone(historical);
 const view=projectForPresentation(historical,false,["planning","execution"]);
 assert.equal(view.data.planningStructureVersion,5);
 assert.equal(view.data.companyAnalysis0201,null);
 assert.deepEqual(view.data.timeline.executionTimeline.map(item=>item.id),["shared"]);
 assert.doesNotMatch(JSON.stringify(view),/HISTORICAL|PRIVATE|ecosystem2027|Empresa Sintética/);
 assert.deepEqual(historical,original);
 assert.equal(projectForPresentation(historical,false,["execution"]),null);
 const draft={...historical,status:"draft",data:{...historical.data,publishedCompanyAnalysis0201:publicCompanyAnalysis(sample)}};
 assert.equal(projectForPresentation(draft,false,["planning","execution"]).data.timeline,null);
 assert.equal(projectForPresentation(draft,false,["planning"]).data.companyAnalysis0201,null);
 assert.equal(projectForPresentation({...draft,data:{...draft.data,planningClientAccessEnabled:true}},false,["planning"]).data.companyAnalysis0201.identity.displayName,"Empresa Sintética");
 assert.equal(publicCompanyAnalysis(EMPTY_COMPANY_ANALYSIS),null);
});
