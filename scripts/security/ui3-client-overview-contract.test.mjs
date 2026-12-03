import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {editorialCandidates,matchesOverviewDeadline} from "../../src/lib/overview/model.ts";
import {taskPrerequisites} from "../../src/lib/operations/taskPrerequisites.ts";
const source=path=>readFileSync(new URL("../../src/"+path,import.meta.url),"utf8");

test("client overview is operational and preserves the meetings module outside the dashboard",()=>{
 const client=source("Components/cliente/ClientOverview.tsx");
 const admin=source("Components/admin/AdminOperationsOverview.tsx");
 const timeline=source("Components/cliente/ProjectTimeline.tsx");
 assert.match(client,/<DailyClientTaskCenters/);
 assert.doesNotMatch(client,/ClientMeetings|embeddedCalendar/);
 assert.match(source("app/cliente/page.tsx"),/<ClientMeetings/);
 assert.match(admin,/<DailyTaskCenters approvals=/);
 assert.match(admin,/<AdminMeetingsHub[^\n]+embeddedCalendar/);
 assert.doesNotMatch(timeline,/Atribuídos a mim|columns\.project/);
 assert.match(timeline,/canDeliverClientAction\(item.status\)&&item.dueDate===day/);
 for(const view of [client,admin])assert.doesNotMatch(view,/<table/);
});

test("fixed day scopes exclude closed, archived, deleted and invalid tasks",()=>{
 const today="2026-11-23";
 const active={id:"valid",title:"Tarefa",dueDate:today};
 assert.equal(matchesOverviewDeadline(active,"today",today),true);
 assert.equal(matchesOverviewDeadline({...active,dueDate:"2026-11-22"},"overdue",today),true);
 for(const patch of [{deletedAt:today},{archivedAt:today},{status:"completed"},{status:"cancelled"},{dueDate:"2026-02-30"},{dueDate:"2026-11-24"}]){
  assert.equal(matchesOverviewDeadline({...active,...patch},"today",today),false);
  assert.equal(matchesOverviewDeadline({...active,...patch},"overdue",today),false);
 }
});

test("editorial approval candidates exclude tombstones but preserve the live request even if a title matches",()=>{
 const entry={id:"live",title:"DEMONSTRAÇÃO",visibleToClient:true,status:"idea_pending"};
 const record=(id,patch)=>({...entry,id,...patch});
 const project={id:"p1",status:"draft",data:{editorialCalendar:[
  entry,record("deleted",{deletedAt:"2026-11-23"}),record("archive",{archivedAt:"2026-11-23"}),
  record("draft",{status:"idea"}),record("private",{visibleToClient:false})
 ]}};
 assert.deepEqual(editorialCandidates([project,{...project,id:"p2",status:"archived"}]).map(x=>[x.project.id,x.item.id]),[["p1","live"]]);
});

test("prerequisites use one project's eligible records and reject direct and indirect cycles",()=>{
 const task=(id,extra={})=>({id,title:id,...extra});
 const own=[task("self"),task("valid",{status:"completed"}),task("trash",{deletedAt:"today"}),task("archive",{archivedAt:"today"}),task("cancel",{status:"cancelled"}),task("back",{dependencies:["self"]}),task("indirect",{dependencies:["back"]}),task("loop",{dependencies:["loop"]})];
 assert.deepEqual(taskPrerequisites(own,"self").map(x=>x.id),["valid"]);
 assert.equal(own.length,8);
 assert.match(source("Components/admin/CentralTarefas.tsx"),/setDraft\(\{\.\.\.blankDraft\(\),projectId:/);
 assert.match(source("Components/admin/CentralTarefas.tsx"),/checklist:\[\] as ExecutionChecklistItem\[\]/);
});

test("client task center derives responsibilities only from formal assignments",()=>{
 const timeline=source("Components/cliente/ProjectTimeline.tsx");
 assert.match(timeline,/for\(const assignment of assignments\?\?\[\]\)/);
 assert.match(timeline,/const id="client-action:"\+assignment\.id/);
 assert.match(timeline,/virtualAssignment:true,title:action/);
 assert.match(timeline,/dueDate:assignment\.dueDate\?\?undefined/);
 assert.match(timeline,/status:assignmentStatus\[assignment\.status\]/);
 assert.doesNotMatch(timeline,/if\(showSharedTasks\)for\(const task/);
 assert.doesNotMatch(timeline,/title:sharedTask\?\.title/);
 assert.doesNotMatch(timeline,/dueDate:scope\?sharedTask\?\.dueDate/);
});

test("formal client assignee avatars use existing authenticated photo or the scoped client photo",()=>{
 const timeline=source("Components/cliente/ProjectTimeline.tsx");
 const overview=source("Components/cliente/ClientOverview.tsx");
 const page=source("app/cliente/page.tsx");
 const strategist=source("Components/admin/CentralTarefas.tsx");
 assert.match(timeline,/ownerAvatarUrl:assigneeAvatarUrl\|\|undefined/);
 assert.match(overview,/assigneeAvatarUrl=\{personAvatarUrl\}/);
 assert.match(page,/personAvatarUrl=\{account\.avatar\|\|clientAvatar\|\|undefined\}/);
 assert.match(page,/assigneeAvatarUrl=\{account\.avatar\|\|clientAvatar\|\|undefined\}/);
 assert.match(strategist,/assigned\?\.clientUserId===task\.ownerUserId\?clientPhotos\[client\?\.id\?\?""\]/);
 assert.match(strategist,/x\.assignments\?\.some\(item=>item\.clientUserId===x\.task\.ownerUserId\)\?clientPhotos\[x\.client\?\.id\?\?""\]/);
});
