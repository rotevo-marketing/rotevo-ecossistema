/** Strict, environment-independent request validation for a future client-action API.
 * This module does not authorize users or touch the database. RPCs own authorization.
 */
import { taskPriorityFlag, type TaskPriority } from "../operations/taskPriority.ts";

export const clientActionTypes=["record_video","send_material","provide_information","review_material","custom"] as const;
export type ClientActionType=typeof clientActionTypes[number];
export type SubtaskMetadata={title:string;startDate:string|null;checklist:{id:string;text:string;done:boolean}[]};
export function validSubtaskMetadata(raw:unknown,dueDate:string|null):raw is SubtaskMetadata{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["title","startDate","checklist"].includes(k))||typeof x.title!=="string"||x.title!==x.title.trim()||x.title.length<3||x.title.length>140)return false;
 if(x.startDate!==null&&(typeof x.startDate!=="string"||!validClientActionDate(x.startDate)||(dueDate!==null&&x.startDate>dueDate)))return false;
 if(!Array.isArray(x.checklist)||x.checklist.length>50)return false;
 const ids=new Set<string>();
 return x.checklist.every(step=>{if(!step||typeof step!=="object"||Object.keys(step).some(k=>!["id","text","done"].includes(k))||!isClientActionId(step.id)||ids.has(step.id)||typeof step.text!=="string"||step.text.trim().length<1||step.text.length>240||typeof step.done!=="boolean")return false;ids.add(step.id);return true;});
}
export type PreparedClientAction={
 projectId:string;clientUserId:string;actionType:ClientActionType;
 instructions:string;dueDate:string;requestKey:string;priority?:TaskPriority;subtask?:SubtaskMetadata;
};
export type ClientResourceType="content"|"task";
export type CreateClientAction={
 projectId:string;resourceType:ClientResourceType;resourceId:string;
 resourceVersion:string|null;clientUserId:string;actionType:ClientActionType;
 instructions:string;dueDate:string|null;requestKey:string;
 expectedAuthorUserId:string;priority?:TaskPriority;subtask?:SubtaskMetadata;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isClientActionId=(value:unknown):value is string=>typeof value==="string"&&uuid.test(value);
const date=/^\d{4}-\d{2}-\d{2}$/;
export function validClientActionDate(x:string):boolean{
 if(!date.test(x))return false;
 const [y,m,d]=x.split("-").map(Number);
 const parsed=new Date(Date.UTC(y,m-1,d));
 return parsed.getUTCFullYear()===y&&parsed.getUTCMonth()===m-1&&parsed.getUTCDate()===d;
}
export function validPreparedClientAction(raw:unknown):raw is PreparedClientAction{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const x=raw as Record<string,unknown>;
 return Object.keys(x).every(key=>["projectId","clientUserId","actionType","instructions","dueDate","requestKey","priority","subtask"].includes(key))
  &&(x.priority===undefined||!!taskPriorityFlag(x.priority))&&typeof x.projectId==="string"&&uuid.test(x.projectId)
  &&typeof x.clientUserId==="string"&&uuid.test(x.clientUserId)
  &&clientActionTypes.some(action=>action===x.actionType)
  &&typeof x.instructions==="string"&&x.instructions.trim().length>=3&&x.instructions.length<=4000
  &&typeof x.dueDate==="string"&&validClientActionDate(x.dueDate)
  &&typeof x.requestKey==="string"&&uuid.test(x.requestKey)
  &&(x.subtask===undefined||validSubtaskMetadata(x.subtask,x.dueDate));
}
export function parseClientActionCreate(raw:unknown):CreateClientAction|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 const expectedKeys=["projectId","resourceType","resourceId","resourceVersion","clientUserId","actionType","instructions","dueDate","requestKey","expectedAuthorUserId","priority","subtask"];
 if(Object.keys(x).some(k=>!expectedKeys.includes(k)))return null;
 const projectId=x.projectId,clientUserId=x.clientUserId,expectedAuthorUserId=x.expectedAuthorUserId;
 if(typeof projectId!=="string"||!uuid.test(projectId)||typeof clientUserId!=="string"||!uuid.test(clientUserId)||typeof expectedAuthorUserId!=="string"||!uuid.test(expectedAuthorUserId))return null;
 const resourceType=x.resourceType;
 if(resourceType!=="content"&&resourceType!=="task")return null;
 const resourceId=x.resourceId;
 if(typeof resourceId!=="string"||!/^[a-zA-Z0-9_-]{1,180}$/.test(resourceId))return null;
 const version=x.resourceVersion;
 if(version!==undefined&&version!==null&&(typeof version!=="string"||version.trim().length<1||version.length>80))return null;
 if(resourceType==="content"&&(typeof version!=="string"||!version.trim()))return null;
 const actionType=x.actionType;
 if(typeof actionType!=="string"||!clientActionTypes.some(v=>v===actionType))return null;
 if(typeof x.instructions!=="string"||x.instructions.trim().length<3||x.instructions.length>4000)return null;
 const dueDate=x.dueDate;
 if(dueDate!==undefined&&dueDate!==null&&(typeof dueDate!=="string"||!validClientActionDate(dueDate)))return null;
 const requestKey=x.requestKey;
 if(typeof requestKey!=="string"||!/^[a-zA-Z0-9:_-]{8,250}$/.test(requestKey))return null;
 if(x.priority!==undefined&&!taskPriorityFlag(x.priority))return null;
 if(x.subtask!==undefined&&(!validSubtaskMetadata(x.subtask,typeof dueDate==="string"?dueDate:null)||x.subtask.checklist.some(step=>step.done)))return null;
 return {projectId,resourceType,resourceId,resourceVersion:typeof version==="string"?version.trim():null,
  clientUserId,actionType:actionType as ClientActionType,instructions:x.instructions.trim(),
  dueDate:typeof dueDate==="string"?dueDate:null,requestKey,expectedAuthorUserId,
  ...(x.priority!==undefined?{priority:x.priority as TaskPriority}:{}),...(x.subtask!==undefined?{subtask:x.subtask as SubtaskMetadata}:{})};
}
export function parseClientActionList(raw:unknown):{projectId:string;expectedAuthorUserId:string}|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["projectId","expectedAuthorUserId"].includes(k)))return null;
 return typeof x.projectId==="string"&&uuid.test(x.projectId)&&typeof x.expectedAuthorUserId==="string"&&uuid.test(x.expectedAuthorUserId)
 ?{projectId:x.projectId,expectedAuthorUserId:x.expectedAuthorUserId}:null;
}

/** A shared Google Drive/Docs URL, not a file upload or an access token. */
export function validGoogleDriveUrl(raw:unknown):raw is string{
 if(typeof raw!=="string"||raw.length>2048||!raw.trim()||raw!==raw.trim())return false;
 try{
  const url=new URL(raw);
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return false;
  if(url.hostname!=="drive.google.com"&&url.hostname!=="docs.google.com")return false;
  if(url.hostname==="drive.google.com"){
   if(/^\/(file\/d\/|drive\/folders\/|drive\/u\/\d+\/folders\/)[A-Za-z0-9_-]+/.test(url.pathname))return true;
   if(url.pathname==="/open"||url.pathname==="/uc")return Boolean(url.searchParams.get("id"));
   return false;
  }
  return /^\/(document|spreadsheets|presentation|forms|drawings|videos)\/d\/[A-Za-z0-9_-]+/.test(url.pathname);
 }catch{return false;}
}
export function parseClientActionSubmit(raw:unknown):{
 assignmentId:string;note:string;driveUrl:string|null;requestKey:string;expectedAuthorUserId:string
}|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["assignmentId","note","driveUrl","linkUrl","requestKey","expectedAuthorUserId"].includes(k)))return null;
 const link=x.linkUrl;
 if(typeof x.assignmentId!=="string"||!uuid.test(x.assignmentId)
 ||typeof x.expectedAuthorUserId!=="string"||!uuid.test(x.expectedAuthorUserId)
 ||(x.note!==undefined&&(typeof x.note!=="string"||x.note.length>4000))
 ||(x.driveUrl!==null&&!validGoogleDriveUrl(x.driveUrl))
 ||(link!==undefined&&(x.driveUrl!==null||typeof link!=="string"||!safeClientActionSupportUrl(link)||link.includes("@")))
 ||typeof x.requestKey!=="string"||!/^[a-zA-Z0-9:_-]{8,250}$/.test(x.requestKey))return null;
 return {assignmentId:x.assignmentId,note:typeof x.note==="string"?x.note.trim():"",
  driveUrl:typeof link==="string"?link:x.driveUrl,requestKey:x.requestKey,expectedAuthorUserId:x.expectedAuthorUserId};
}

export const clientJourneyLabels:Record<string,string>={
 pending:"Pendente",in_progress:"Em andamento",submitted:"Feito",in_review:"Feito",
 correction_requested:"Em andamento",validated:"Validado",cancelled:"Cancelado"
};
export const teamJourneyLabels:Record<string,string>={
 ...clientJourneyLabels,submitted:"Aguardando validação",in_review:"Em revisão",correction_requested:"Ajustes solicitados"
};
const journeyColors:Record<string,string>={
 pending:"#C4C4C4",in_progress:"#FDAB3D",submitted:"#579BFC",in_review:"#A25DDC",
 correction_requested:"#D97706",validated:"#00C875",cancelled:"#838B98"
};
export function clientActionColor(status:string,team=false){
 const presentedStatus=team?status:status==="in_review"?"submitted":status==="correction_requested"?"in_progress":status;
 return journeyColors[presentedStatus]??journeyColors.cancelled;
}
export const canDeliverClientAction=(status:string)=>["pending","in_progress","correction_requested"].includes(status);
export const isClientActionOverdue=(status:string,due:string|null|undefined,day:string)=>Boolean(due&&due<day&&canDeliverClientAction(status));

export type ClientActionDetails={
 subtask?:SubtaskMetadata|null;
 status:string;
 priority?:TaskPriority|null;
 history:{kind:string;at:string;author:string;stepId?:string;stepText?:string;previousDone?:boolean;done?:boolean;previousPriority?:TaskPriority|null;priority?:TaskPriority|null}[];
 deliveries:{id:string;url:string|null;note:string;attempt:number;createdAt:string;reviewedAt:string|null;feedback:string|null;status:string}[];
};

export function parseClientActionPriority(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const {assignmentId,expectedAuthorUserId,priority,expectedPriority}=raw as Record<string,unknown>;
 if(!isClientActionId(assignmentId)||!isClientActionId(expectedAuthorUserId)||!taskPriorityFlag(priority)
  ||(expectedPriority!==null&&!taskPriorityFlag(expectedPriority)))return null;
 return {assignmentId,expectedAuthorUserId,priority:priority as TaskPriority,expectedPriority:expectedPriority as TaskPriority|null};
}

export function parseClientActionMove(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const {assignmentId,expectedAuthorUserId,expectedStatus,status}=raw as Record<string,unknown>;
 if(!isClientActionId(assignmentId)||!isClientActionId(expectedAuthorUserId)
  ||typeof expectedStatus!=="string"||!Object.hasOwn(teamJourneyLabels,expectedStatus)
  ||(status!=="in_progress"&&status!=="in_review"&&status!=="cancelled"))return null;
 return {assignmentId,expectedAuthorUserId,expectedStatus,status};
}

export type ClientReviewDecision="validated"|"correction_requested";
export function parseClientActionReview(raw:unknown):{
 assignmentId:string;submissionId:string;decision:ClientReviewDecision;
 feedback:string;expectedAuthorUserId:string
}|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["assignmentId","submissionId","decision","feedback","expectedAuthorUserId"].includes(k)))return null;
 if(typeof x.assignmentId!=="string"||!uuid.test(x.assignmentId)
 ||typeof x.submissionId!=="string"||!uuid.test(x.submissionId)
 ||typeof x.expectedAuthorUserId!=="string"||!uuid.test(x.expectedAuthorUserId)
 ||(x.decision!=="validated"&&x.decision!=="correction_requested")
 ||typeof x.feedback!=="string"||x.feedback.length>4000
 ||(x.decision==="correction_requested"&&x.feedback.trim().length<3))return null;
 return {assignmentId:x.assignmentId,submissionId:x.submissionId,
   decision:x.decision,feedback:x.feedback.trim(),expectedAuthorUserId:x.expectedAuthorUserId};
}


export type ClientActionInstructions = {instructions:string;reference:string;script:string};

export function safeClientActionSupportUrl(url:string):string|null{
 if(!/^https:\/\//i.test(url)||url.length>2048||/[\u0000-\u0020\u007f\\]/.test(url))return null;
 try{
  const parsed=new URL(url);
  return parsed.protocol==="https:"&&!parsed.username&&!parsed.password?url:null;
 }catch{return null;}
}

/** The assignment RPC stores instructions as text. Only the legacy trailing
 * labels produced by the form are recognized as explicitly shared materials. */
export function splitClientActionInstructions(note:string):ClientActionInstructions{
 const lines=note.trimEnd().split(/\r?\n/);
 let reference="",script="";
 while(lines.length>1){
  const match=/^(Referência|Roteiro): (.+)$/.exec(lines[lines.length-1]);
  if(!match||!safeClientActionSupportUrl(match[2]))break;
  if(match[1]==="Referência"){if(reference)break;reference=match[2];}
  else{if(script)break;script=match[2];}
  lines.pop();
 }
 return {instructions:lines.join("\n").trim(),reference,script};
}

export function formatClientActionInstructions({instructions,reference,script}:ClientActionInstructions):string{
 return [instructions.trim(),...(reference?["Referência: "+reference]:[]),...(script?["Roteiro: "+script]:[])].join("\n");
}

type AssignmentIdentity=Pick<CreateClientAction,"projectId"|"resourceType"|"resourceId"|"resourceVersion"|"clientUserId"|"actionType"|"instructions"|"dueDate"|"subtask">;
export function clientActionIdentity(action:AssignmentIdentity):string{
 const {instructions,reference,script}=splitClientActionInstructions(action.instructions);
 const base=[action.projectId,action.resourceType,action.resourceId,action.resourceVersion??null,
  action.clientUserId,action.actionType,instructions,reference,script,action.dueDate??null];
 return JSON.stringify(action.subtask?[...base,action.subtask.title,action.subtask.startDate,action.subtask.checklist.map(step=>[step.id,step.text])]:base);
}

export function matchingClientAction(items:unknown,action:AssignmentIdentity):{id:string;status:string}|undefined{
 if(!Array.isArray(items))return undefined;
 const identity=clientActionIdentity(action);
 return items.find(item=>item&&typeof item.id==="string"&&typeof item.status==="string"&&item.status!=="cancelled"
  &&typeof item.instructions==="string"&&clientActionIdentity(item)===identity);
}

export function parseSubtaskChecklistChange(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["assignmentId","projectId","expectedAuthorUserId","stepId","expectedDone","done"].includes(k)))return null;
 if(!isClientActionId(x.assignmentId)||!isClientActionId(x.projectId)||!isClientActionId(x.expectedAuthorUserId)||!isClientActionId(x.stepId)||typeof x.expectedDone!=="boolean"||typeof x.done!=="boolean")return null;
 return {assignmentId:x.assignmentId,projectId:x.projectId,expectedAuthorUserId:x.expectedAuthorUserId,stepId:x.stepId,expectedDone:x.expectedDone,done:x.done};
}
