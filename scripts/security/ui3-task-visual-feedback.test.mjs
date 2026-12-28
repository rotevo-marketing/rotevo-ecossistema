import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const task=readFileSync(new URL("../../src/Components/admin/CentralTarefas.tsx",import.meta.url),"utf8");
const cells=readFileSync(new URL("../../src/Components/admin/TaskGridCells.tsx",import.meta.url),"utf8");
const icons=readFileSync(new URL("../../src/Components/RotevoTablerIcon.tsx",import.meta.url),"utf8");
test("successful task creation locates item across clients and pages",()=>{
 assert.match(task,/setQuery\(task\.title\);setShowSearch\(true\);setPage\(1\)/);
 assert.match(task,/setQuery\(title\);setShowSearch\(true\);setPage\(1\)/);
 assert.match(task,/onChanged\(project\.id,result\.project\.data/);
});
test("archive is reversible and its controls are accessible",()=>{
 assert.match(task,/aria-label=\{\`Ações da tarefa/);
 assert.match(task,/window\.confirm\(labels\[action\]\+" "\+wanted\.length\+" tarefa\(s\)\?"\)/); // arquivar/restaurar sempre pedem confirmacao
 assert.match(task,/action==="restoreArchive"\?\{\.\.\.task,archivedAt:undefined\}/);
 assert.match(task,/archivedAt:task\.archivedAt\?undefined:new Date\(\)\.toISOString\(\)/);
 assert.match(icons,/"archive":/);
 assert.match(icons,/"restore":/);
});
test("table separators, compact project avatar and orange overdue state",()=>{
 assert.match(task,/scope="col" data-task-column=\{key\}/);
 assert.match(task,/aria-label=\{`Abrir o ambiente de/);assert.match(task,/const showClientColumn=visibleColumns\.project&&groupMode!=="client"/);
 assert.match(task,/const columnSpan=4\+columnKeys/);
 assert.match(task,/scope\.deadline==="overdue"\?"var\(--rv3-orange,#FDAB3D\)"/); // atraso usa o laranja operacional aprovado
});
test("Kanban offers smaller editable badges instead of duplicate priority labels",()=>{
 assert.match(task,/<TaskPriorityCell label=\{"Prioridade de "\+task\.title\}[^>]*compact=\{compact\}/);
 assert.match(cells,/presentation\?:"cell"\|"detail"\|"board"/);
 assert.match(cells,/isBoard\?"min-h-8 justify-between/);
});
