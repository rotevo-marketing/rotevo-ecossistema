type Item=Record<string,unknown>;
const item=(v:unknown):Item|null=>!!v&&typeof v==="object"&&!Array.isArray(v)?v as Item:null;
/** Operational task visibility is independent of a formal client responsibility.
 * Tarefas novas nascem "internal" (privadas por padrão, decisão de 19/12/2026). Somente "project" compartilha;
 * tarefas legadas sem o campo preservam o compartilhamento já existente, exceto quando marcadas visibleToClient=false (decisão de 19/12/2026). "confidential" e "internal" nunca saem. */
export function clientTaskVisible(value:unknown):boolean{
 const t=item(value);
 return !!t&&typeof t.id==="string"&&typeof t.title==="string"&&!t.deletedAt&&!t.archivedAt&&
  (t.kind==="task"?(t.clientVisibility===undefined?t.visibleToClient!==false:t.clientVisibility==="project"):t.visibleToClient===true);
}
export function clientResourceVisible(type:"task"|"content",value:unknown):boolean{
 const t=item(value);return type==="task"?clientTaskVisible(t):!!t&&t.visibleToClient===true&&!t.deletedAt&&!t.archivedAt;
}
export function projectClientTask(value:unknown){
 const t=item(value);if(!t||!clientTaskVisible(t))return null;
 const result:Item&{id:string;title:string;visibleToClient:true}={id:t.id as string,title:t.title as string,visibleToClient:true};
 if(t.visibleToClient===true)result.sharedResponsibilityOrigin=true;
 // Marcadores de acompanhamento: solicitacao do cliente e compartilhamento explicito (nunca o legado implicito).
 if(t.origin==="client")result.origin="client";
 if(t.clientVisibility==="project")result.explicitShare=true;
 if(t.origin==="client"&&typeof t.referenceUrl==="string"&&/^https:\/\//i.test(t.referenceUrl))result.referenceUrl=t.referenceUrl.slice(0,1000);
 for(const key of ["phase","status","kind","startDate","dueDate","completedAt","priority","owner"])
  if(typeof t[key]==="string")result[key]=t[key];
 // Existing explicitly shared descriptions retain their prior approval. Previously private
 // descriptions and new internal text never become public merely because tasks are mirrored.
 const description=t.clientDescriptionApproved===true?t.description:
  typeof t.clientSummary==="string"?t.clientSummary:
  t.clientProjectionVersion===undefined&&t.visibleToClient===true?t.description:undefined;
 if(typeof description==="string"&&description.trim())result.description=description.slice(0,2000);
 const checks=Array.isArray(t.checklist)?t.checklist.map(item).filter((v):v is Item=>!!v):[];
  // Sharing is per original step, never inferred from task visibility or a legacy flag.
 const shared=checks.filter(c=>c.visibleToClient===true&&typeof c.id==="string"&&typeof c.text==="string"&&c.text.trim()&&typeof c.done==="boolean")
  .slice(0,50).map(c=>({id:c.id,text:(c.text as string).slice(0,240),done:c.done}));
 // Progresso do cliente = somente etapas compartilhadas; nunca revela quantas etapas internas existem.
 if(shared.length)result.progress={completed:shared.filter(c=>c.done).length,total:shared.length};
 if(shared.length)result.checklist=shared;
 return result;
}
/** Server-owned privacy history. Caller cannot forge an author or silently rewrite history. */
export function recordTaskPrivacy(before:unknown,after:unknown,actor:string,now=new Date().toISOString()):boolean{
 const old=item(before)??{},next=item(after)??{};
 const prior=new Map((Array.isArray(old.executionTimeline)?old.executionTimeline:[]).map(item).filter((v):v is Item=>!!v).map(v=>[v.id,v]));
 for(const raw of Array.isArray(next.executionTimeline)?next.executionTimeline:[]){
  const t=item(raw);if(!t)continue;const p=prior.get(t.id);
  if(!p&&t.kind==="task"){t.clientProjectionVersion=1;t.clientSummary??="";t.visibleToClient=false;t.clientVisibility??="internal";}
  if(t.clientVisibility!==undefined&&!["project","confidential","internal"].includes(String(t.clientVisibility)))return false;
  if(t.clientSummary!==undefined&&(typeof t.clientSummary!=="string"||t.clientSummary.length>2000))return false;
  if(t.clientProjectionVersion!==undefined&&t.clientProjectionVersion!==1)return false;
  // Older releases must not expose new internal descriptions during rollback.
  if(t.kind==="task"&&(t.clientProjectionVersion===1||t.clientVisibility==="confidential"))t.visibleToClient=false;
  if(t.clientDescriptionApproved!==undefined&&typeof t.clientDescriptionApproved!=="boolean")return false;
  if(Array.isArray(t.checklist)&&t.checklist.some(raw=>{const c=item(raw);return c?.visibleToClient!==undefined&&typeof c.visibleToClient!=="boolean";}))return false;
  if(JSON.stringify(t.clientVisibilityAudit)!==JSON.stringify(p?.clientVisibilityAudit))return false;
  const confidential=t.clientVisibility==="confidential";
  const changed=(p?.clientVisibility??"project")!==(t.clientVisibility??"project")||p?.clientConfidentialReason!==t.clientConfidentialReason;
  if(confidential&&(typeof t.clientConfidentialReason!=="string"||t.clientConfidentialReason.trim().length<3||t.clientConfidentialReason.length>1000))return false;
  if(changed)t.clientVisibilityAudit=[...(Array.isArray(p?.clientVisibilityAudit)?p.clientVisibilityAudit:[]),{at:now,by:actor,visibility:String(t.clientVisibility??"project"),reason:confidential?t.clientConfidentialReason:""}];
 }
 return true;
}
