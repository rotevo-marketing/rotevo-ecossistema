import test from "node:test";
import assert from "node:assert/strict";
import {clientActionColor,parseClientActionPriority,validPreparedClientAction} from "../../src/lib/workflow/clientActionsContract.ts";
import {readFileSync} from "node:fs";
import {taskPriorityFlags} from "../../src/lib/operations/taskPriority.ts";
import {parseClientActionCreate,parseClientActionList,parseClientActionSubmit,parseClientActionReview,validGoogleDriveUrl,splitClientActionInstructions,formatClientActionInstructions,safeClientActionSupportUrl,matchingClientAction,parseClientActionMove,clientJourneyLabels,teamJourneyLabels,isClientActionOverdue} from "../../src/lib/workflow/clientActionsContract.ts";

const base={
 projectId:"00000000-0000-4000-8000-000000000011",
 resourceType:"content",resourceId:"content-1",resourceVersion:"01",
 clientUserId:"00000000-0000-4000-8000-000000000012",
 actionType:"record_video",instructions:"Gravar vídeo de apresentação",
 dueDate:"2026-11-20",requestKey:"assignment-synthetic-001",
 expectedAuthorUserId:"00000000-0000-4000-8000-000000000013"
};
test("priority stays optional for legacy drafts and accepts the four Rotevo levels",()=>{
 const draft={projectId:base.projectId,clientUserId:base.clientUserId,actionType:base.actionType,
  instructions:base.instructions,dueDate:base.dueDate,requestKey:base.projectId};
 assert.equal(validPreparedClientAction(draft),true);
 for(const priority of Object.keys(taskPriorityFlags)){
  assert.equal(validPreparedClientAction({...draft,priority}),true);
  assert.equal(parseClientActionCreate({...base,priority})?.priority,priority);
  assert.equal(parseClientActionPriority({assignmentId:base.projectId,expectedAuthorUserId:base.expectedAuthorUserId,expectedPriority:null,priority})?.priority,priority);
 }
 assert.equal(validPreparedClientAction({...draft,priority:"invalid"}),false);
 assert.equal(parseClientActionCreate({...base,priority:"invalid"}),null);
 assert.equal(parseClientActionPriority({assignmentId:base.projectId,expectedAuthorUserId:base.expectedAuthorUserId,expectedPriority:"invalid",priority:"high"}),null);
});
test("status palette keeps pending neutral and distinguishes team review",()=>{
 assert.equal(clientActionColor("pending"),"#C4C4C4");
 assert.equal(clientActionColor("pending",true),"#C4C4C4");
 assert.equal(clientActionColor("in_review"),clientActionColor("submitted"));
 assert.notEqual(clientActionColor("in_review",true),clientActionColor("submitted",true));
 assert.notEqual(clientActionColor("correction_requested",true),clientActionColor("in_progress",true));
});

test("create contract accepts explicit project/resource/user/version with calendar-valid date",()=>{
 assert.equal(parseClientActionCreate(base)?.resourceVersion,"01");
 assert.equal(parseClientActionCreate({...base,dueDate:null})?.dueDate,null);
 assert.equal(parseClientActionCreate({...base,dueDate:"2026-02-30"}),null);
 assert.equal(parseClientActionCreate({...base,dueDate:"2028-02-29"})?.dueDate,"2028-02-29");
});
test("create rejects unknown fields, invalid types and content without version",()=>{
 for(const data of [
  {...base,resourceType:"other"}, {...base,actionType:"publish_content"},
  {...base,resourceVersion:null},{...base,clientUserId:"not-uuid"},
  {...base,expectedAuthorUserId:""},{...base,requestKey:"bad"},
  {...base,privateStoragePath:"tenant/file"},{...base,instructions:""}
 ]) assert.equal(parseClientActionCreate(data),null);
 assert.equal(parseClientActionCreate({...base,resourceType:"task",resourceVersion:null})?.resourceType,"task");
});
test("list query rejects tenantless or userless requests",()=>{
 assert.equal(parseClientActionList({projectId:base.projectId,expectedAuthorUserId:base.expectedAuthorUserId})?.projectId,base.projectId);
 assert.equal(parseClientActionList({projectId:base.projectId}),null);
 assert.equal(parseClientActionList({projectId:base.projectId,expectedAuthorUserId:base.expectedAuthorUserId,all:true}),null);
});
test("API fails closed by default and relies on SQL authorization, not service role",()=>{
 const source=readFileSync(new URL("../../src/app/api/workflow/client-actions/route.ts",import.meta.url),"utf8");
 assert.match(source,/ROTEVO_CLIENT_ACTIONS_ENABLED!=="true"/);
 assert.match(source,/client\.auth\.getUser\(token\)/);
 assert.match(source,/data\.user\.id!==expectedUserId/);
 assert.match(source,/rotevo_client_action_create/);
 assert.match(source,/rotevo_client_subtask_list/);
 assert.match(source,/rotevo_client_subtask_details/);
 assert.match(source,/rotevo_client_subtask_checklist/);
 const sql=readFileSync(new URL("../../docs/security/sql/ui3-client-subtask-metadata-PROPOSAL-ONLY.sql",import.meta.url),"utf8");
 assert.match(sql,/allowed:=public\.rotevo_client_action_list\(p_project_id\)/);
 assert.match(sql,/client_action_journey_access\(p_assignment_id,'client',true\)/);
 assert.doesNotMatch(source,/SUPABASE_SERVICE_ROLE_KEY/);
});

test("client submission requires Google Drive URL, not a file upload",()=>{
 const good={assignmentId:base.projectId,expectedAuthorUserId:base.expectedAuthorUserId,
  requestKey:"submission-request-001",note:"",driveUrl:"https://drive.google.com/file/d/synthetic-file/view"};
 assert.equal(parseClientActionSubmit(good)?.driveUrl,good.driveUrl);
 assert.equal(parseClientActionSubmit({...good,driveUrl:"https://docs.google.com/document/d/synthetic-file/edit"})?.note,"");
 for(const bad of [
  {...good,driveUrl:"http://drive.google.com/file/d/synthetic-file/view"},
  {...good,driveUrl:"https://drive.google.com.evil.com/file/d/synthetic-file/view"},
  {...good,driveUrl:"https://example.com/test"},
  {...good,driveUrl:"javascript:alert(1)"},
  {...good,driveUrl:"https://drive.google.com/"},
  {...good,driveUrl:"https://drive.google.com/file/d/synthetic-file/view#fragment"},
  {...good,driveUrl:"https://user:secret@drive.google.com/file/d/synthetic-file/view"},
  {...good,driveUrl:"https://drive.google.com:8443/file/d/synthetic-file/view"},
  {...good,privateStoragePath:"file.pdf"}
 ]) assert.equal(parseClientActionSubmit(bad),null);
 assert.equal(validGoogleDriveUrl("https://drive.google.com/drive/folders/synthetic-folder"),true);
 const route=readFileSync(new URL("../../src/app/api/workflow/client-actions/submit/route.ts",import.meta.url),"utf8");
 assert.match(route,/p_drive_url:args.driveUrl/);
 assert.match(route,/ROTEVO_CLIENT_ACTIONS_ENABLED!=="true"/);
 assert.ok(route.includes("client.auth.getUser(token)"));
 assert.doesNotMatch(route,/SUPABASE_SERVICE_ROLE_KEY/);
});

test("review contract permits only formal validation or reasoned correction",()=>{
 const valid={assignmentId:base.projectId,submissionId:base.clientUserId,
  expectedAuthorUserId:base.expectedAuthorUserId,decision:"correction_requested",
  feedback:"Solicitar uma versão com áudio mais claro"};
 assert.equal(parseClientActionReview(valid)?.decision,"correction_requested");
 assert.equal(parseClientActionReview({...valid,feedback:""}),null);
 assert.equal(parseClientActionReview({...valid,decision:"publish"}),null);
 assert.equal(parseClientActionReview({...valid,submissionId:"not-uuid"}),null);
 assert.equal(parseClientActionReview({...valid,reviewedBy:"someone"}),null);
 assert.equal(parseClientActionReview({...valid,decision:"validated",feedback:""})?.decision,"validated");
 const route=readFileSync(new URL("../../src/app/api/workflow/client-actions/review/route.ts",import.meta.url),"utf8");
 assert.match(route,/ROTEVO_CLIENT_ACTIONS_ENABLED!=="true"/);
 assert.match(route,/client\.auth\.getUser\(token\)/);
 assert.match(route,/identity\.user\.id!==args\.expectedAuthorUserId/);
 assert.match(route,/rotevo_client_action_review/);
 assert.doesNotMatch(route,/SUPABASE_SERVICE_ROLE_KEY/);
});

test("pending review queue remains team-gated and does not use service-role credentials",()=>{
 const route=readFileSync(new URL("../../src/app/api/workflow/client-actions/review-queue/route.ts",import.meta.url),"utf8");
 assert.match(route,/ROTEVO_CLIENT_ACTIONS_ENABLED!=="true"/);
 assert.match(route,/client\.auth\.getUser\(token\)/);
 assert.match(route,/identity\.user\.id!==args\.expectedAuthorUserId/);
 assert.match(route,/rotevo_client_action_review_queue/);
 assert.doesNotMatch(route,/SUPABASE_SERVICE_ROLE_KEY/);
});

test("internal delivery review UI is disabled by default and does not bypass server authorization",()=>{
 const tasks=readFileSync(new URL("../../src/Components/admin/CentralTarefas.tsx",import.meta.url),"utf8");
 const panel=readFileSync(new URL("../../src/Components/admin/ClientActionReviewPanel.tsx",import.meta.url),"utf8");
 assert.match(tasks,/NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"/);
 assert.match(tasks,/ClientActionReviewPanel/);
 assert.match(panel,/rotevo_client_action_review_queue|review-queue/);
 assert.match(panel,/supabase\.auth\.getUser\(\)/);
 assert.match(panel,/expectedAuthorUserId:data\.user\.id/);
 assert.match(panel,/decision==="correction_requested"&&note\.length<3/);
 assert.match(panel,/onAuthStateChange/);
 assert.match(panel,/session\.user\.id!==loadedUserId/);
 assert.match(panel,/alive=false;setItems\(\[\]\)/);
 assert.doesNotMatch(panel,/SUPABASE_SERVICE_ROLE_KEY/);
});

test("approver designation cannot run without G2-protected RPC and server flag",()=>{
 const api=readFileSync(new URL("../../src/app/api/workflow/editorial/designate-approver/route.ts",import.meta.url),"utf8");
 const sql=readFileSync(new URL("../../docs/security/sql/ui3-editorial-designate-approver-rpc-PROPOSAL-ONLY.sql",import.meta.url),"utf8");
 assert.match(api,/ROTEVO_DESIGNATED_APPROVAL_ENABLED!=="true"/);
 assert.match(api,/db\.auth\.getUser\(token\)/);
 assert.match(api,/identity\.user\.id!==data\.expectedAuthorUserId/);
 assert.match(sql,/p\.role='strategist' and m\.active and m\.role='admin'/);
 assert.match(sql,/public\.client_users cu join public\.profiles p/);
 assert.match(sql,/revoked_at=clock_timestamp\(\),revocation_reason/);
 assert.doesNotMatch(api,/SUPABASE_SERVICE_ROLE_KEY/);
});
test("client action notifications use existing private workflow events with explicit recipient",()=>{
 const sql=readFileSync(new URL("../../docs/security/sql/ui3-client-action-notifications-PROPOSAL-ONLY.sql",import.meta.url),"utf8");
 const bell=readFileSync(new URL("../../src/Components/shared/WorkflowNotificationBell.tsx",import.meta.url),"utf8");
 assert.match(sql,/if p_actor is null or p_recipient is null or p_actor=p_recipient then return/);
 assert.match(sql,/on conflict\(event_id,recipient_user_id\) do nothing/);
 assert.match(sql,/client_action_review_notice/);
 assert.match(bell,/n\.event_type==="assignment_changed"/);
 assert.match(bell,/n\.event_phase==="task"\?onOpenTask:onOpenContent/);
});

test("client panel accepts Drive URLs without file upload or download",()=>{
 const panel=readFileSync(new URL("../../src/Components/cliente/ClientActionDeliveryPanel.tsx",import.meta.url),"utf8");
 const overview=readFileSync(new URL("../../src/Components/cliente/ClientOverview.tsx",import.meta.url),"utf8");
 const review=readFileSync(new URL("../../src/Components/admin/ClientActionReviewPanel.tsx",import.meta.url),"utf8");
 // The assigned-client delivery pilot is mounted in Tasks, not the overview,
 // and remains gated by the build flag and the server-side Auth/RLS checks.
 const portal=readFileSync(new URL("../../src/app/cliente/page.tsx",import.meta.url),"utf8");
 assert.doesNotMatch(overview,/ClientActionDeliveryPanel/);
 assert.match(portal,/NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"/);
 const tasks=readFileSync(new URL("../../src/Components/cliente/ProjectTimeline.tsx",import.meta.url),"utf8");
 assert.match(portal,/assignmentUserId=\{clientActionEnabled\?/);
 assert.doesNotMatch(portal,/Atribuídas a mim/);
 assert.match(tasks,/<ClientResponsibilityDialog/);
 const dialog=readFileSync(new URL("../../src/Components/cliente/ClientResponsibilityDialog.tsx",import.meta.url),"utf8");
 assert.match(dialog,/<ClientActionDeliveryPanel/);
 assert.doesNotMatch(portal,/showSharedTasks=/);
 assert.match(tasks,/for\(const assignment of assignments\?\?\[\]\)/);
 assert.ok(panel.includes("validGoogleDriveUrl(link)"));
 assert.ok(panel.includes('type="url"'));
 assert.ok(panel.includes("driveUrl:video?link:null"));
 assert.ok(review.includes("safeClientActionSupportUrl(item.driveUrl)"));
 for(const forbidden of ['type="file"','.storage.','.upload(','.download(','createSignedUrl','getPublicUrl'])
  assert.ok(!panel.includes(forbidden),"Unexpected file transfer in client panel: "+forbidden);
 assert.ok(!review.includes("createSignedUrl"));
});

test("delivery contract accepts written responses, confirmation and optional HTTPS without weakening legacy Drive validation",()=>{
 const item={assignmentId:base.projectId,expectedAuthorUserId:base.expectedAuthorUserId,requestKey:"submission-request-002"};
 assert.equal(parseClientActionSubmit({...item,driveUrl:null})?.driveUrl,null);
 assert.equal(parseClientActionSubmit({...item,driveUrl:null,note:" resposta "})?.note,"resposta");
 assert.equal(parseClientActionSubmit({...item,driveUrl:null,linkUrl:"https://example.test/apendice"})?.driveUrl,"https://example.test/apendice");
 assert.equal(parseClientActionSubmit({...item,driveUrl:null,linkUrl:"javascript:alert(1)"}),null);
});

test("formal status changes and overdue indicators respect both portal projections",()=>{
 const move={assignmentId:base.projectId,expectedAuthorUserId:base.expectedAuthorUserId,expectedStatus:"pending",status:"in_progress"};
 assert.deepEqual(parseClientActionMove(move),move);
 assert.equal(parseClientActionMove({...move,status:"validated"}),null);
 assert.equal(parseClientActionMove({...move,expectedStatus:"constructor"}),null);
 assert.equal(clientJourneyLabels.submitted,"Feito");
 assert.equal(clientJourneyLabels.in_review,"Feito");
 assert.equal(clientJourneyLabels.correction_requested,"Em andamento");
 assert.equal(teamJourneyLabels.in_review,"Em revisão");
 assert.equal(isClientActionOverdue("pending","2026-12-01","2026-12-02"),true);
 for(const status of ["submitted","in_review","validated","cancelled"])assert.equal(isClientActionOverdue(status,"2026-12-01","2026-12-02"),false);
});

test("support links round-trip through the existing instructions field and legacy labels",()=>{
 const note={instructions:"Grave um vídeo.\nConfira o enquadramento.",reference:"https://example.test/referencia",script:"https://docs.google.com/document/d/script/edit"};
 assert.deepEqual(splitClientActionInstructions(formatClientActionInstructions(note)),note);
 assert.deepEqual(splitClientActionInstructions("Enviar material"),{instructions:"Enviar material",reference:"",script:""});
 assert.deepEqual(splitClientActionInstructions("Explique a origem.\r\nRoteiro: "+note.script),{instructions:"Explique a origem.",reference:"",script:note.script});
 const duplicate="Instruções originais\nReferência: https://example.test/anterior\nReferência: "+note.reference;
 assert.equal(splitClientActionInstructions(duplicate).reference,note.reference);
 assert.match(splitClientActionInstructions(duplicate).instructions,/https:\/\/example\.test\/anterior/);
 for(const link of ["javascript:alert(1)","http://example.test","https://user@example.test","https://ex ample.test","https://example.test\\bad"]){
  assert.equal(safeClientActionSupportUrl(link),null);
  assert.equal(splitClientActionInstructions("Enviar material\nRoteiro: "+link).script,"");
 }
});

test("deduplication requires the same resource, version, recipient, materials, action and deadline",()=>{
 const target=parseClientActionCreate({...base,instructions:"Enviar arquivo\nReferência: https://example.test/ref"});
 assert.ok(target);
 const persisted={...target,id:"assignment",status:"pending",instructions:"Enviar arquivo\r\nReferência: https://example.test/ref"};
 assert.equal(matchingClientAction([persisted],target)?.id,"assignment");
 for(const patch of [{resourceVersion:"02"},{clientUserId:"another"},{resourceId:"another"},{dueDate:"2027-12-03"},{actionType:"send_material"},{status:"cancelled"},{instructions:"Enviar arquivo\nReferência: https://example.test/other"}]){
  assert.equal(matchingClientAction([{...persisted,...patch}],target),undefined);
 }
});
