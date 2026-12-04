import test from "node:test";
import assert from "node:assert/strict";
import {validSubtaskMetadata,parseSubtaskChecklistChange,parseClientActionCreate,clientActionIdentity} from "../../src/lib/workflow/clientActionsContract.ts";
const id="00000000-0000-4000-8000-000000000011";
const subtask={title:"Gravar vídeo",startDate:"2026-12-04",checklist:[{id,text:"Preparar roteiro",done:false}]};
test("metadata validates dates, unique steps and limits",()=>{
 assert.equal(validSubtaskMetadata(subtask,"2026-12-05"),true);
 assert.equal(validSubtaskMetadata(subtask,"2026-12-03"),false);
 assert.equal(validSubtaskMetadata({...subtask,checklist:[...subtask.checklist,...subtask.checklist]},null),false);
 assert.equal(validSubtaskMetadata({...subtask,title:" "},null),false);
});
test("legacy create and structured create remain distinct; checklist progress does not change identity",()=>{
 const base={projectId:id,resourceType:"task",resourceId:"task-1",resourceVersion:null,clientUserId:id,actionType:"custom",instructions:"Executar atividade",dueDate:"2026-12-05",requestKey:"synthetic-123",expectedAuthorUserId:id};
 assert.ok(parseClientActionCreate(base));
 assert.ok(parseClientActionCreate({...base,subtask}));
 assert.notEqual(clientActionIdentity(base),clientActionIdentity({...base,subtask}));
 assert.equal(clientActionIdentity({...base,subtask}),clientActionIdentity({...base,subtask:{...subtask,checklist:[{...subtask.checklist[0],done:true}]}}));
 assert.equal(parseClientActionCreate({...base,subtask:{...subtask,checklist:[{...subtask.checklist[0],done:true}]}}),null);
});
test("checklist mutation accepts only step state and actor identity",()=>{
 const change={assignmentId:id,projectId:id,expectedAuthorUserId:id,stepId:id,expectedDone:false,done:true};
 assert.deepEqual(parseSubtaskChecklistChange(change),change);
 assert.equal(parseSubtaskChecklistChange({...change,title:"Override"}),null);
 assert.equal(parseSubtaskChecklistChange({...change,done:"true"}),null);
});
