import test from "node:test";
import assert from "node:assert/strict";
import {taskPrerequisites} from "../../src/lib/operations/taskPrerequisites.ts";
const t=(id,extra={})=>({id,title:"Tarefa "+id,...extra});
test("pre-requisitos oferecidos excluem a propria tarefa, canceladas, arquivadas e excluidas",()=>{
 const list=[t("a"),t("b",{status:"cancelled"}),t("c",{archivedAt:"2026-12-01"}),t("d",{deletedAt:"2026-12-01"}),t("e"),{id:"semtitulo"}];
 assert.deepEqual(taskPrerequisites(list,"a").map(x=>x.id),["e"]);
});
test("pre-requisitos nunca permitem dependencia circular",()=>{
 const list=[t("a"),t("b",{dependencies:["a"]}),t("c",{dependencies:["b"]}),t("d")];
 // "a" depende (indiretamente) de b e c: oferecer b ou c para a criaria ciclo
 assert.deepEqual(taskPrerequisites(list,"a").map(x=>x.id),["d"]);
 // para "d" tudo e permitido
 assert.deepEqual(taskPrerequisites(list,"d").map(x=>x.id).sort(),["a","b","c"]);
});
test("ciclo ja existente nos dados nao trava a listagem",()=>{
 const list=[t("x",{dependencies:["y"]}),t("y",{dependencies:["x"]}),t("z")];
 assert.deepEqual(taskPrerequisites(list,"z").map(x=>x.id),[]);
});
