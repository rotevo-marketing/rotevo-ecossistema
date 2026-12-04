export type OperationalParent = {type:"task"|"content";id:string};
type RecordValue=Record<string,unknown>;
const record=(value:unknown):RecordValue|undefined=>value&&typeof value==="object"&&!Array.isArray(value)?value as RecordValue:undefined;
const rows=(value:unknown)=>(Array.isArray(value)?value:[]).flatMap(row=>{const item=record(row);return item&&typeof item.id==="string"?[item]:[];});
const live=(row:RecordValue|undefined)=>!!row&&!row.archivedAt&&!row.deletedAt&&row.status!=="cancelled";

export function validOperationalParentChanges(before:unknown,after:unknown):boolean{
 const previous=record(before),next=record(after);
 const previousTasks=new Map(rows(previous?.executionTimeline).map(row=>[row.id,row]));
 const nextTasks=rows(next?.executionTimeline),nextTasksById=new Map(nextTasks.map(row=>[row.id,row]));
 const previousContent=new Map(rows(previous?.editorialCalendar).map(row=>[row.id,row]));
 const nextContent=new Map(rows(next?.editorialCalendar).map(row=>[row.id,row]));

 for(const task of nextTasks){
  const old=previousTasks.get(task.id);
  const raw=task.operationalParent;
  if(old){
   if(JSON.stringify(raw)!==JSON.stringify(old.operationalParent))return false;
   continue;
  }
  if(raw===undefined)continue;
  const parent=record(raw);
  if(!parent||Object.keys(parent).length!==2||typeof parent.id!=="string"||
   !parent.id.trim()||parent.id.length>128||task.kind!=="task"||task.visibleToClient!==false||
   task.clientVisibility!=="confidential"||task.preparedClientAction!==undefined)return false;
  // The parent must already exist in the same project. New references cannot form a cycle.
  if(parent.type==="task"){
   if(task.id===parent.id||!live(previousTasks.get(parent.id))||!live(nextTasksById.get(parent.id)))return false;
  }else if(parent.type==="content"){
   if(!live(previousContent.get(parent.id))||!live(nextContent.get(parent.id)))return false;
  }else return false;
 }
 return true;
}
