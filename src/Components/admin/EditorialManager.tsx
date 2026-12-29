"use client";
import {operationalOrange} from "@/lib/operations/taskPriority";
import {approvalReadiness} from "@/lib/editorial/media";
import EditorialMediaEditor from "@/Components/admin/EditorialMediaEditor";
import {useEffect,useMemo,useRef,useState} from "react";
import type {PreparedClientAction} from "@/lib/workflow/clientActionsContract";
import {useUnsavedChanges} from "@/hooks/useUnsavedChanges";
import {validateEditorialDates} from "@/lib/workflow/ui3OperationalContracts";
import DialogFocus from "@/Components/ui/DialogFocus";
import {supabase} from "@/lib/supabase";
import {validOperationalDate} from "@/lib/security/executionDependencyValidation";
import {request} from "@/lib/operations/api";
import {VisualSelect,PrioritySelect} from "@/Components/shared/TaskCenterCells";
import {TaskDropdown} from "@/Components/admin/TaskGridCells";
import {editorialChannels} from "@/lib/editorial/channels";
import {ContentDetailMaterials} from "@/Components/cliente/ContentDetailMetadata";
import {EditorialChannelIcon} from "@/Components/cliente/EditorialChannelIdentity";
import ClientActionCreate from "@/Components/admin/ClientActionCreate";
import EditorialApprovalsPanel from "@/Components/admin/EditorialApprovalsPanel";
import ScriptImportPanel from "./ScriptImportPanel";
import type {ExecutionItem} from "@/Components/cliente/ProjectTimeline";
import {OperationalRecordLayout,OperationalActivities,OperationalSection,SubtaskCreation,UnifiedSubtaskList} from "@/Components/shared/OperationalWorkspace";
import {resolveSocialProfile,profileLabel,cleanHandle,type SocialAccount} from "@/lib/editorial/profile";
import {registryOp,useClientRegistry,RegistryRequestError} from "@/lib/clientRegistry/client";
import type {RegistryAccount} from "@/lib/clientRegistry/model";
import {PublicationSimulation,PublicationLightbox} from "@/Components/cliente/PublicationExperience";
import ProjectConversation from "@/Components/shared/ProjectConversation";
import EditorialCalendar,{type EditorialItem,type EditorialProject,editorialStatuses,editorialStatusLabel} from "@/Components/cliente/EditorialCalendar";
type Client={id:string;name:string;slug:string;cover_image_url?:string|null};
type Project=Omit<EditorialProject,"data"> & {updated_at:string;clients:Client|Client[]|null;data:{editorialCalendar?:EditorialItem[];executionTimeline?:ExecutionItem[]}|null};
const nextVersion=(current?:string)=>{const value=(current??"01").trim()||"01";const match=/^(.*?)(\d+)$/.exec(value);return match?match[1]+String(Number(match[2])+1).padStart(match[2].length,"0"):value+"-2";};
const captionLimits:Record<string,number>={Instagram:2200,TikTok:4000,LinkedIn:3000,X:280,Threads:500,YouTube:5000,Pinterest:500,Bluesky:300};
const blank:EditorialItem={id:"",title:"",channel:"Instagram",format:"Reels",publishDate:"",caption:"",driveUrl:"",version:"01",status:"idea",visibleToClient:false};
function client(p:Project){return Array.isArray(p.clients)?p.clients[0]:p.clients;}
function safe(u:string){if(!u)return true;try{return new URL(u).protocol==="https:";}catch{return false;}}
export default function EditorialManager({projects,onChanged,notificationTarget,onOpenTask,createRequest,onCreateHandled}:{onOpenTask?:(projectId:string,taskId:string)=>void;projects:Project[];onChanged:(id:string,data:Project["data"],updatedAt:string)=>void;notificationTarget?:{projectId:string;contentId:string;nonce:number}|null;createRequest?:{nonce:number}|null;onCreateHandled?:()=>void}){
 const [projectId,setProjectId]=useState(""),[editing,setEditing]=useState<EditorialItem|null>(null);
 const [assignmentSaving,setAssignmentSaving]=useState(false);
 const persisting=useRef(false);
 const newContentId=useRef<string|null>(null);
 const [members,setMembers]=useState<{user_id:string;display_name:string;avatar_url?:string|null}[]>([]);
 const [clientPhotos,setClientPhotos]=useState<Record<string,string>>({});
 useEffect(()=>{let alive=true;void(async()=>{
  const team=await supabase.from("team_members").select("user_id,display_name").eq("active",true).order("display_name");
  if(!alive)return;setMembers(team.error?[]:(team.data??[]));
  try{const directory=await request<{members:{user_id:string;display_name:string;avatar_url:string|null}[]}>("/api/team/directory");if(alive&&directory.members?.length){const avatars=new Map(directory.members.map(m=>[m.user_id,m.avatar_url]));setMembers(prev=>prev.map(m=>({...m,avatar_url:avatars.get(m.user_id)??null})));}}catch{/* Photos unavailable: keep safe initials fallback. */}
  try{const response=await request<{clients:{id:string;cover_image_url:string|null}[]}>("/api/admin/clients");const photos:Record<string,string>={};const assets:{id:string;asset:string}[]=[];for(const row of response.clients){if(row.cover_image_url?.startsWith("https://"))photos[row.id]=row.cover_image_url;else if(row.cover_image_url?.startsWith("asset://"))assets.push({id:row.id,asset:row.cover_image_url.slice(8)});}if(assets.length){const resolved=await request<{links:Record<string,string>}>("/api/assets/resolve","POST",{ids:[...new Set(assets.map(x=>x.asset))]});for(const a of assets)if(resolved.links[a.asset])photos[a.id]=resolved.links[a.asset];}if(alive)setClientPhotos(photos);}catch{/* Keep photo fallback without widening permissions. */}
 })();return()=>{alive=false};},[]);
 const [previewOpen,setPreviewOpen]=useState(false);
 const [manualHandle,setManualHandle]=useState(""),[profileMsg,setProfileMsg]=useState(""),[profileBusy,setProfileBusy]=useState(false);
 const [saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [focusItem,setFocusItem]=useState<{projectId:string;contentId:string;channel:string;publishDate:string;nonce:number}|undefined>();
 useEffect(()=>{
  if(!notificationTarget)return;
  const target=projects.find(p=>p.id===notificationTarget.projectId);
  const item=target?.data?.editorialCalendar?.find(row=>row.id===notificationTarget.contentId&&!row.archivedAt&&!row.deletedAt);
  if(!item)return;
  setProjectId(target!.id);
  setFocusItem({projectId:target!.id,contentId:item.id,channel:item.channel,publishDate:item.publishDate,nonce:notificationTarget.nonce});
 },[notificationTarget,projects]);
 const project=projects.find(p=>p.id===projectId);
 const profileClientId=project?client(project)?.id:undefined;
 const {view:registryView,reload:reloadRegistry}=useClientRegistry(profileClientId);
 /* Menu Criar da barra superior: abre o formulário existente de novo conteúdo. */
 useEffect(()=>{if(!createRequest||!projects.length)return;const timer=window.setTimeout(()=>{if(!discard())return;setProjectId(current=>current&&projects.some(p=>p.id===current)?current:projects[0].id);newContentId.current=null;setEditing({...blank});setError("");setNotice("");onCreateHandled?.();},0);return()=>window.clearTimeout(timer);// eslint-disable-next-line react-hooks/exhaustive-deps
 },[createRequest?.nonce,projects.length]);
 const items=useMemo(()=>Array.isArray(project?.data?.editorialCalendar)?project.data.editorialCalendar:[],[project]);
 const baseline=editing?.id?items.find(item=>item.id===editing.id):blank;
 const dirty=!!editing&&JSON.stringify(editing)!==JSON.stringify(baseline);
 useUnsavedChanges(dirty);
 function discard(){return !saving&&!assignmentSaving&&(!dirty||window.confirm("Descartar as alterações não salvas do conteúdo?"));}
 function close(){if(discard())setEditing(null);}
 const [decisions,setDecisions]=useState<{content_id:string;content_version:string;decision:"approved"|"changes_requested"}[]>([]);
 const [ideaDecisions,setIdeaDecisions]=useState<typeof decisions>([]);
 const [approvalError,setApprovalError]=useState(false);
 useEffect(()=>{let mounted=true;async function load(){
  if(!projectId){setDecisions([]);setIdeaDecisions([]);setApprovalError(false);return;}
  const {data,error}=await supabase.from("editorial_approvals").select("content_id,content_version,decision").eq("project_id",projectId);
  const ideas=await supabase.from("editorial_idea_approvals").select("content_id,content_version,decision").eq("project_id",projectId);
  if(!mounted)return;
  setApprovalError(!!error||!!ideas.error);setDecisions(error?[]:(data??[]) as typeof decisions);setIdeaDecisions(ideas.error?[]:(ideas.data??[]) as typeof decisions);
 }void load();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},30000);return()=>{mounted=false;window.clearInterval(timer);};},[projectId]);
 function displayStatus(item:EditorialItem){
  const decision=decisions.find(x=>x.content_id===item.id&&x.content_version===(item.version??""));
  const idea=ideaDecisions.find(x=>x.content_id===item.id&&x.content_version===(item.version??""));
  return decision?editorialStatuses[decision.decision]:item.status==="idea_pending"&&idea?.decision==="approved"?"Ideia aprovada":item.status==="idea_pending"&&idea?.decision==="changes_requested"?"Ajustes solicitados na ideia":editorialStatusLabel(item.status);
 }

 async function persist(next:EditorialItem[],target=project,focus:boolean|"draft"=true){
  if(!target||persisting.current)return;
  persisting.current=true;
  if(focus!=="draft")setSaving(true);setError("");setNotice("");
  const payload={...(target.data??{}),editorialCalendar:next};
  try {
   const {data:session,error:authError}=await supabase.auth.getSession();
   const token=session.session?.access_token;
   if(authError||!token){setError("Sessão expirada. Entre novamente para salvar.");return;}
   const response=await fetch("/api/admin/project/update",{
    method:"PATCH",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},
    body:JSON.stringify({projectId:target.id,expectedUpdatedAt:target.updated_at,data:payload}),cache:"no-store"
   });
   if(response.status===409){setError("Esse projeto foi modificado em outra sessão. Atualize a página para evitar sobrescrever informações.");return;}
   if(!response.ok){setError("Não foi possível salvar o conteúdo. Confira as permissões.");return;}
   const result=await response.json();
   if(!result?.project||typeof result.project.updated_at!=="string"){setError("Não foi possível confirmar a atualização do conteúdo.");return;}
   onChanged(target.id,result.project.data as Project["data"],result.project.updated_at);
   if(focus===true){const saved=next.find(x=>x.id===editing?.id)??next[next.length-1];if(saved)setFocusItem(current=>({projectId:target.id,contentId:saved.id,channel:saved.channel,publishDate:saved.publishDate,nonce:(current?.nonce??0)+1}));setEditing(null);setNotice("Conteúdo atualizado. Canal e mês selecionados no calendário.");}
   else if(focus===false)setNotice("Conteúdo atualizado. As decisões anteriores foram preservadas.");
   return result.project.data as Project["data"];
  }catch{setError("Falha de conexão ao salvar o conteúdo.");}
  finally{persisting.current=false;setSaving(false);}
 }
 async function changeLifecycle(rows:{projectId:string;id:string}[],action:"archive"|"trash"|"restore"){
  const completed:string[]=[];
  if(saving)return completed;
  const grouped=new Map<string,Set<string>>();
  for(const row of rows){
   const ids=grouped.get(row.projectId)??new Set<string>();
   ids.add(row.id);grouped.set(row.projectId,ids);
  }
  for(const [id,ids] of grouped){
   const target=projects.find(p=>p.id===id);
   if(!target)break;
   const now=new Date().toISOString();
   const next=(target.data?.editorialCalendar??[]).map(row=>!ids.has(row.id)?row:action==="restore"?{...row,archivedAt:undefined,deletedAt:undefined}:action==="archive"?{...row,archivedAt:now,deletedAt:undefined}:{...row,deletedAt:now,archivedAt:undefined});
   if(!await persist(next,target,false))break;
   completed.push(...[...ids].map(itemId=>id+":"+itemId));
  }
  return completed;
 }
 async function save(preparedClientAction:PreparedClientAction|undefined=editing?.preparedClientAction,keepEditor=false,privateDraft=false){
  if(!editing||!project)return;
  setError("");
  if(editing.title.trim().length<3){setError("Informe o título do conteúdo.");document.getElementById("editor-content-title")?.focus();return;}
  if(!validOperationalDate(editing.publishDate)){setError("Informe uma data de publicação válida.");document.getElementById("editor-publish-date")?.focus();return;}
   const dateErrors=validateEditorialDates({deadlineDate:editing.deadlineDate,publishDate:editing.publishDate});
   if(dateErrors.length){setError("O prazo de conclusão deve ser uma data válida e não pode ocorrer depois da publicação.");return;}
  if((editing.owner??"").length>120||!["low","normal","high","urgent"].includes(editing.priority??"normal")){setError("Responsável ou prioridade inválidos.");return;}
   if(!safe(editing.driveUrl??"")||!safe(editing.briefUrl??"")){setError("Os links de roteiro e material precisam usar HTTPS.");return;}
   const refs=(editing.references??[]).filter(ref=>ref.url.trim()||ref.note.trim());
   if(refs.length>10||refs.some(ref=>!ref.url.trim()||ref.url.length>2048||!safe(ref.url.trim())||ref.note.length>400)){setError("Informe até 10 referências com links HTTPS válidos e observações de até 400 caracteres.");return;}
  if(!editorialChannels.some(channel=>channel.value===editing.channel)&&!(editing.id&&items.some(item=>item.id===editing.id&&item.channel===editing.channel))){setError("Selecione um canal da lista.");return;}
  const original=items.find(row=>row.id===editing.id);
  const decided=decisions.some(row=>row.content_id===editing.id&&row.content_version===(editing.version??""));
  const materialFields=["title","channel","format","publishDate","deadlineDate","caption","driveUrl","briefUrl","ideaSummary","objective","audience","funnelStage","keyMessage","cta","relatedTaskId"] as const;
   const referencesChanged=JSON.stringify(original?.references??[])!==JSON.stringify(refs.map(ref=>({url:ref.url.trim(),note:ref.note.trim()})));
   const mediaChanged=JSON.stringify(original?.media??null)!==JSON.stringify(editing.media??null);
  const ideaDecided=ideaDecisions.some(row=>row.content_id===editing.id&&row.content_version===(editing.version??""));
  if(original&&ideaDecided&&original.version===editing.version&&(referencesChanged||(["title","channel","format","ideaSummary","objective","audience","funnelStage","keyMessage","cta","briefUrl"] as const).some(field=>(original[field]??"")!==(editing[field]??"")))){setError("Esta ideia já recebeu uma decisão do cliente. Crie uma nova versão antes de alterar título, canal ou formato.");return;}
  if(original&&decided&&original.version===editing.version&&(referencesChanged||mediaChanged||materialFields.some(field=>(original[field]??"")!==(editing[field]??"")))){
   setError("Esta versão já recebeu uma decisão do cliente. Informe um novo número de versão antes de alterar o material.");
   return;
  }
  const notReady=approvalReadiness(editing);if(notReady){setError(notReady);return;}
  if(editing.relatedTaskId&&!project.data?.executionTimeline?.some(t=>t.id===editing.relatedTaskId)){setError("A tarefa vinculada precisa pertencer ao mesmo projeto.");return;}
  const versionChanged=!original||original.version!==editing.version;
  const keepProfile=editing.publicationProfile&&(!editing.publicationProfile.channel||editing.publicationProfile.channel===editing.channel)?editing.publicationProfile:undefined;
  const autoAccount=!keepProfile?.accountId&&!keepProfile?.handle&&accounts.length===1?accounts[0]:null;
  let profileSnapshot=autoAccount?{channel:editing.channel,accountId:autoAccount.id,displayName:autoAccount.displayName,handle:autoAccount.handle,url:autoAccount.url}:keepProfile;
  if(profileSnapshot&&!profileSnapshot.accountId&&profileSnapshot.handle&&profileClientId){
   // Perfil informado so por username: cadastra no cliente antes (o servidor exige conta cadastrada).
   const created=await ensureAccount(profileSnapshot.handle,editing.channel);
   if(!created){setError("Não foi possível cadastrar o perfil informado. Salve o perfil na ficha do cliente e selecione-o.");return;}
   profileSnapshot={channel:editing.channel,accountId:created.id,displayName:created.displayName,handle:created.handle,url:created.url??undefined};
  }
  const item={...editing,publicationProfile:profileSnapshot,versionHistory:versionChanged?[...(editing.versionHistory??[]),{version:editing.version??"",at:new Date().toISOString(),note:original?"Nova versão registrada":"Versão inicial"}].slice(-100):editing.versionHistory,channelCaptions:(()=>{const e=Object.entries(editing.channelCaptions??{}).filter(([,v])=>v.trim());return e.length?Object.fromEntries(e):undefined;})(),...(privateDraft?{visibleToClient:false}:{}),preparedClientAction:preparedClientAction?.projectId===project.id?preparedClientAction:undefined,id:editing.id||(newContentId.current??=crypto.randomUUID()),title:editing.title.trim(),driveUrl:editing.driveUrl?.trim(),references:refs.map(ref=>({url:ref.url.trim(),note:ref.note.trim()}))};
  if(keepEditor&&original&&JSON.stringify(original)===JSON.stringify(item))return {id:original.id,version:original.version};
  const data=await persist(editing.id?items.map(t=>t.id===editing.id?item:t):[...items,item],project,keepEditor?"draft":true);
  if(!keepEditor)return;
  const saved=data?.editorialCalendar?.find(content=>content.id===item.id);
  if(!data)return;
  if(!saved||!preparedClientAction||!saved.preparedClientAction||
   !Object.keys(preparedClientAction).every(key=>JSON.stringify(saved.preparedClientAction?.[key as keyof PreparedClientAction])===JSON.stringify(preparedClientAction[key as keyof PreparedClientAction]))){setError("O servidor não confirmou o rascunho.");return;}
  setEditing(privateDraft?{...saved,visibleToClient:editing.visibleToClient}:saved);
  return {id:saved.id,version:saved.version};
 }
 function assignmentSourceNeedsSave(item:EditorialItem,saved?:EditorialItem){
  if(!saved)return true;
  return JSON.stringify({...item,preparedClientAction:undefined})!==JSON.stringify({...saved,preparedClientAction:undefined});
 }
 async function saveParticipation(draft:PreparedClientAction,operation:"draft"|"assign"){
  if(!editing||!project)return;
  if(operation==="assign"){
   if(baseline?.id&&!assignmentSourceNeedsSave(editing,baseline))return {id:baseline.id,version:baseline.version};
   return save(draft,true);
  }
  if(!baseline?.id)return save(draft,true,true);
  function matchesDraft(stored?:PreparedClientAction){
   return !!stored&&Object.keys(stored).length===Object.keys(draft).length
    &&Object.keys(draft).every(key=>JSON.stringify(stored[key as keyof PreparedClientAction])===JSON.stringify(draft[key as keyof PreparedClientAction]));
  }
  if(matchesDraft(baseline.preparedClientAction))return {id:baseline.id,version:baseline.version};
  const data=await persist(items.map(row=>row.id===baseline.id?{...row,preparedClientAction:draft}:row),project,"draft");
  if(!data)return;
  const saved=data.editorialCalendar?.find(row=>row.id===baseline.id);
  if(!saved||!matchesDraft(saved.preparedClientAction)){
   setError("O servidor não confirmou o rascunho.");
   return;
  }
  setEditing(current=>current?{...current,preparedClientAction:saved.preparedClientAction}:current);
  return {id:saved.id,version:saved.version};
 }
 const versionInvalid=!!editing&&(!editing.version?.trim()||editing.version!==editing.version.trim()||editing.version.length>80);
 const assignmentBlock=!editing?"":editing.title.trim().length<3?"Informe o título do conteúdo.":
  versionInvalid?"Informe uma versão válida.":!validOperationalDate(editing.publishDate)?"Informe a data de publicação.":
  editing.visibleToClient!==true?"Confirme o compartilhamento do conteúdo para atribuir ao cliente.":"";
 const sharingControl=editing&&<label className="mt-2 mb-3 flex items-center gap-2 text-sm">
  <input type="checkbox" disabled={saving||assignmentSaving} checked={editing.visibleToClient===true}
   onChange={e=>setEditing({...editing,visibleToClient:e.target.checked})} className="h-4 w-4 accent-[#0073EA]"/>
  Compartilhar conteúdo no Portal do Cliente
 </label>;
  const accounts:SocialAccount[]=editing&&registryView?registryView.accounts.filter(a=>a.channel===editing.channel&&(a.active||a.id===editing.publicationProfile?.accountId||a.legacyIds.includes(editing.publicationProfile?.accountId??"\u0000"))).map(a=>({id:a.id,displayName:a.displayName,handle:a.handle,url:a.url??""})):[];
  const snap=editing?.publicationProfile;
  const selectedAccount=accounts.find(a=>a.id===snap?.accountId);
  const setProfile=(p:{accountId?:string;displayName?:string;handle?:string;url?:string}|undefined)=>setEditing(cur=>cur?{...cur,publicationProfile:p?{channel:cur.channel,...p}:undefined}:cur);
  async function ensureAccount(handleInput:string,channel:string):Promise<RegistryAccount|null>{
   if(!profileClientId)return null;const handle=cleanHandle(handleInput);if(!handle)return null;
   try{const r=await registryOp<{account:RegistryAccount}>(profileClientId,{op:"account.add",account:{channel,displayName:"",handle,url:null}});await reloadRegistry();return r.account;}
   catch(e){
    if(e instanceof RegistryRequestError&&e.status===409){const dup=e.body?.account as RegistryAccount|undefined;if(dup&&dup.active)return dup;setProfileMsg("Este perfil existe, mas está inativo. Reative-o na ficha do cliente.");}
    return null;
   }
  }
  async function saveProfile(){
   if(!project||!editing)return;const handle=cleanHandle(manualHandle);if(!handle){setProfileMsg("Informe o username.");return;}
   setProfileBusy(true);setProfileMsg("");
   try{const acc=await ensureAccount(handle,editing.channel);
    if(acc){setProfile({accountId:acc.id,displayName:acc.displayName,handle:acc.handle,url:acc.url??undefined});setManualHandle("");setProfileMsg("Perfil salvo para reutilização.");}
    else setProfileMsg(p=>p||"Não foi possível salvar o perfil.");
   }finally{setProfileBusy(false);}
  }
  function PublicationProfileField(){
   if(!editing)return null;
   const auto=accounts.length===1&&!snap?.accountId&&!snap?.handle?accounts[0]:null;
   return <div className="text-xs font-medium">Perfil da publicação
    {accounts.length>0&&<select aria-label="Perfil da publicação" value={snap?.accountId??auto?.id??(snap?.handle?"__manual":"")} onChange={e=>{const v=e.target.value;if(v==="__manual"||v===""){setProfile(v==="__manual"?{handle:snap?.handle??""}:undefined);return;}const a=accounts.find(x=>x.id===v);if(a)setProfile({accountId:a.id,displayName:a.displayName,handle:a.handle,url:a.url});}} className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm">
     {accounts.length>1&&<option value="">Selecione o perfil</option>}
     {accounts.map(a=><option key={a.id} value={a.id}>{profileLabel(a)||a.displayName}{a.handle&&a.displayName?" · "+a.displayName:""}</option>)}
     <option value="__manual">Outro perfil (informar username)</option>
    </select>}
    {(accounts.length===0||(snap&&!snap.accountId&&snap.handle!==undefined))&&<div className="mt-1 flex gap-2"><input aria-label="Username do perfil" placeholder="@usuario" maxLength={60} value={manualHandle||snap?.handle||""} onChange={e=>{setManualHandle(e.target.value);setProfile({handle:cleanHandle(e.target.value)});}} className="min-w-0 flex-1 rounded-lg border px-3 py-2.5 text-sm"/><button type="button" disabled={profileBusy||!cleanHandle(manualHandle||snap?.handle)} onClick={()=>{setManualHandle(manualHandle||snap?.handle||"");void saveProfile();}} className="shrink-0 rounded-lg border border-[#B8D7F8] px-3 text-xs font-semibold text-[#0060B9] disabled:opacity-50">Salvar perfil</button></div>}
    {accounts.length===0&&!snap?.handle&&<span className="mt-1 block text-[11px] text-[#697386]">Sem perfil cadastrado neste canal: aparece o nome do cliente.</span>}
    {profileMsg&&<span role="status" className="mt-1 block text-[11px] text-[#586274]">{profileMsg}</span>}
   </div>;
  }
 return <div className="rv-ds-module rv-ui2-module rv-ui2-editorial rv-ui3-editorial mt-3 space-y-3">
  {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
  <EditorialCalendar projects={projects} members={members} clientPhotos={clientPhotos} focusItem={focusItem} saving={saving} onBulkLifecycle={changeLifecycle} onLifecycleChange={(id,item,action)=>{void changeLifecycle([{projectId:id,id:item.id}],action);}} onOwnerChange={(id,item,ownerUserId,owner)=>{const target=projects.find(p=>p.id===id);if(!target||saving)return;void persist((target.data?.editorialCalendar??[]).map(row=>row.id===item.id?{...row,ownerUserId,owner}:row),target,false);}} onPriorityChange={(id,item,priority)=>{const target=projects.find(p=>p.id===id);if(!target||saving)return;void persist((target.data?.editorialCalendar??[]).map(row=>row.id===item.id?{...row,priority}:row),target,false);}} onStatusChange={(id,item,status)=>{if(["approved","changes_requested","idea_approved","idea_changes","idea_pending"].includes(status)){setError("A aprovação formal exige uma decisão registrada no fluxo do cliente.");return false;}const target=projects.find(p=>p.id===id);if(!target)return false;const existing=target.data?.editorialCalendar??[];return persist(existing.map(row=>row.id===item.id?{...row,status}:row),target,false).then(saved=>!!saved);}} onNew={id=>{if(!discard())return;setProjectId(id||projects[0]?.id||"");newContentId.current=null;setEditing({...blank});setError("");setNotice("");}} onEdit={(id,item)=>{if(!discard())return;const source=projects.find(project=>project.id===id)?.data?.editorialCalendar?.find(row=>row.id===item.id);if(!source)return;setProjectId(id);setEditing({...source});setError("");setNotice("");}}/>
  {project&&<details className="rv-ui3-editorial-approval-history border-t border-[#E3E6ED] py-3">
   <summary className="min-h-9 cursor-pointer rounded-lg px-2 py-2 text-xs font-medium text-[#0060B9] hover:bg-[#E5F1FF]">Consultar histórico de aprovações do projeto</summary>
   <EditorialApprovalsPanel key={project.id} projectId={project.id} contentTitles={Object.fromEntries(items.map(item=>[item.id,item.title]))}/>
  </details>}
  {project&&<ScriptImportPanel existing={items} disabled={saving} onConfirm={async novos=>{const merged=[...items,...novos.map(n=>({...n,status:"idea" as const}))];const data=await persist(merged,project,false);if(!data)return false;setNotice("Roteiros importados como ideias privadas. Revise e compartilhe individualmente.");return true;}}/>}
  {project&&editing&&<div className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-5"><button type="button" aria-label="Fechar editor de conteúdo" onClick={close} className="absolute inset-0 bg-[#090D1C]/55"/><section role="dialog" aria-modal="true" aria-label="Editor de conteúdo" className="rv-ds-dialog rv-work-dialog relative z-10 flex h-[min(94dvh,940px)] w-full max-w-[1480px] flex-col overflow-hidden rounded-2xl border border-[#E3E6ED] bg-white shadow-2xl"><DialogFocus onClose={close}/>
    <header className="rv-work-dialog-header"><h3>{editing.id?"Editar conteúdo":"Novo conteúdo"}</h3><span className="flex items-center gap-2">{editing.id&&!dirty&&<button type="button" className="rv-work-button" title="Cria um novo rascunho com os mesmos campos estratégicos, sem versão aprovada nem envio ao cliente" onClick={()=>{setEditing({...editing,id:"",title:editing.title+" (cópia)",status:"idea",version:"01",visibleToClient:false,relatedTaskId:undefined,media:undefined,preparedClientAction:undefined,reviewNotes:"",archivedAt:undefined,deletedAt:undefined,publishDate:"",deadlineDate:""});setError("");setNotice("Cópia criada como ideia. Ajuste a data e salve para registrar.");}}>Duplicar</button>}<button type="button" className="rv-work-button" onClick={close}>Fechar</button></span></header>
    <OperationalRecordLayout key={editing.id||"new"} conversation={process.env.NEXT_PUBLIC_ROTEVO_COLLABORATION_ENABLED==="true"&&editing.id&&items.some(item=>item.id===editing.id&&item.visibleToClient===true)?<ProjectConversation key={project.id+":"+editing.id} projectId={project.id} resourceType="content" resourceId={editing.id}/>:undefined}>
 {dirty&&!error&&<p role="status" className="rv-unsaved">Alterações não salvas no conteúdo</p>}
    {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {approvalError&&<p className="mt-3 text-xs text-[#916000]">A sincronização de aprovações depende da configuração do banco.</p>}
    <div className="rv-editor-grid">
    <div className="rv-editor-ident"><section className="rv-editor-block" aria-label="Identificação e propriedades"><h4>Identificação e propriedades</h4>    {!editing.id&&<label className="mb-3 block text-xs font-medium">Cliente *<select disabled={saving||assignmentSaving} value={projectId} onChange={e=>{if(e.target.value===projectId)return;setProjectId(e.target.value);setEditing({...editing,preparedClientAction:undefined,relatedTaskId:undefined});setError("");}} className="mt-1 block w-full rounded-lg border border-[#E3E7F0] px-3 py-2.5 text-sm">{projects.map(p=><option key={p.id} value={p.id}>{(client(p)?.name??"Cliente")+(projects.filter(x=>client(x)?.id===client(p)?.id).length>1?" · "+p.title:"")}</option>)}</select></label>}<fieldset disabled={saving||assignmentSaving} className="rv-ui3-editorial-form min-w-0"><div className="grid min-w-0 gap-3 grid-cols-1">
     <label className="text-xs font-medium">Título *<input id="editor-content-title" value={editing.title} maxLength={150} onChange={e=>setEditing({...editing,title:e.target.value})} className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/></label>
     <div className="text-xs font-medium">Responsável<div className="mt-1"><TaskDropdown presentation="detail" kind="people" label="Responsável pelo conteúdo" value={editing.ownerUserId??""} options={[{value:"",label:"Não atribuído"},...members.map(m=>({value:m.user_id,label:m.display_name,photo:m.avatar_url}))]} avatar={{name:editing.owner||"Não atribuído",src:members.find(m=>m.user_id===editing.ownerUserId)?.avatar_url}} onChange={id=>{const person=members.find(m=>m.user_id===id);setEditing({...editing,ownerUserId:id,owner:person?.display_name??""});}}/></div></div>
     <div className="text-xs font-medium">Canal *<VisualSelect label="Canal do conteúdo" value={editing.channel} options={editorialChannels.map(channel=>({value:channel.value,label:channel.label,icon:<EditorialChannelIcon value={channel.value} size={20}/>}))} disabled={saving||assignmentSaving} onChange={channel=>setEditing({...editing,channel})}/></div>
     <div className="text-xs font-medium">Formato<VisualSelect label="Formato" value={editing.format??""} options={["","Reels","Carrossel","Imagem estática","Vídeo","Stories","Artigo","Live","Podcast","Texto","E-mail"].map(value=>({value,label:value||"Não especificado"}))} disabled={saving||assignmentSaving} onChange={format=>setEditing({...editing,format})}/></div>
     {PublicationProfileField()}
      {editing.id?<div className="text-xs font-medium">Versão<div className="mt-1 flex items-center gap-2"><span className="inline-flex min-h-10 items-center rounded-lg bg-[#F3F5F9] px-3 text-sm font-semibold text-[#344054]">{editing.version||"01"}</span><button type="button" title="Cria a próxima versão: a anterior permanece no histórico e a aprovação do cliente passa a valer para a nova versão" onClick={()=>setEditing({...editing,version:nextVersion(editing.version)})} className="cursor-pointer rounded-lg border border-[#B8D7F8] px-3 py-2 text-xs font-semibold text-[#0060B9]">Nova versão</button></div></div>:null}
     <label className="text-xs font-medium">Data de publicação *<input id="editor-publish-date" type="date" value={editing.publishDate} onChange={e=>setEditing({...editing,publishDate:e.target.value})} className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/></label>
     <label className="text-xs font-medium">Prazo de conclusão<input type="date" value={editing.deadlineDate??""} onChange={e=>setEditing({...editing,deadlineDate:e.target.value||undefined})} className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/><span className="mt-1 block text-[11px] text-[#697386]">Opcional. Deve ser igual ou anterior à publicação.</span></label>
     <label className="text-xs font-medium">Status<select value={editing.status} onChange={e=>setEditing({...editing,status:e.target.value as EditorialItem["status"]})} className="mt-1 block w-full cursor-pointer rounded-lg border px-3 py-2.5 text-sm">{Object.entries(editorialStatuses).filter(([key])=>!["idea_pending","idea_changes","idea_approved","changes_requested","approved"].includes(key)||key===editing.status).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
           <div className="text-xs font-medium">Etapa do funil<VisualSelect label="Etapa do funil" value={editing.funnelStage??""} disabled={saving||assignmentSaving} options={[{value:"",color:"#676879"},{value:"Atração",color:"#0073EA"},{value:"Consideração",color:"#6941C6"},{value:"Conversão",color:"#00854D"},{value:"Relacionamento",color:operationalOrange},{value:"Retenção",color:"#0F766E"}].map(stage=>({value:stage.value,label:stage.value||"Não especificada",icon:<span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-full" style={{backgroundColor:stage.color}}/>}))} onChange={funnelStage=>setEditing({...editing,funnelStage})}/></div>
     <div className="text-xs font-medium">Prioridade<PrioritySelect value={editing.priority??"normal"} disabled={saving||assignmentSaving} onChange={priority=>setEditing({...editing,priority})}/></div>

          {(editing.ideaSummary||editing.objective||editing.audience||editing.keyMessage||editing.cta)&&<details className="rounded-lg border border-[#E3E7F0] bg-[#F9FAFD] p-3"><summary className="cursor-pointer text-xs font-semibold text-[#344054]">Registro estratégico anterior (histórico)</summary><p className="mt-2 text-[11px] text-[#586274]">O desenvolvimento estratégico agora é feito nos documentos externos. Estes campos foram preservados.</p><div className="mt-3 grid gap-3">
      {([["ideaSummary","Resumo da ideia"],["objective","Objetivo do conteúdo"],["audience","Público"],["keyMessage","Mensagem principal"],["cta","CTA"]] as const).filter(([key])=>editing[key]).map(([key,label])=><label key={key} className="text-xs font-medium">{label}<textarea rows={2} value={editing[key]??""} onChange={e=>setEditing({...editing,[key]:e.target.value})} className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm"/></label>)}
     </div></details>}
     </div></fieldset></section></div>
    <div className="rv-editor-comp">
     <fieldset disabled={saving||assignmentSaving} className="rv-ui3-editorial-form min-w-0"><section className="rv-editor-block" aria-label="Mídia e legenda"><h4>Legenda e mídia</h4><div className="grid gap-3">
     <label className="block text-xs font-medium">Legenda<textarea rows={12} aria-describedby="caption-count" placeholder="Escreva a legenda da publicação…" value={editing.caption??""} onChange={e=>setEditing({...editing,caption:e.target.value})} className="mt-1 block w-full resize-y rounded-lg border px-3 py-2.5 text-sm leading-6"/><span id="caption-count" className="mt-1 flex justify-between text-[11px] text-[#697386]"><span>{(editing.caption??"").length.toLocaleString("pt-BR")} caracteres</span>{captionLimits[editing.channel]&&<span className={(editing.caption??"").length>captionLimits[editing.channel]?"font-semibold text-[#A83E3E]":""}>limite do canal: {captionLimits[editing.channel].toLocaleString("pt-BR")}</span>}</span></label>
     <div className="text-xs font-medium">Mídia e capa<div className="mt-1"><EditorialMediaEditor projectId={projectId} format={editing.format} channel={editing.channel} value={editing.media} disabled={saving||assignmentSaving} onChange={media=>setEditing({...editing,media})}/></div></div>
     <details className="rounded-lg border border-[#E3E7F0] p-3"><summary className="cursor-pointer text-xs font-semibold text-[#344054]">Legendas por canal{Object.values(editing.channelCaptions??{}).some(v=>v.trim())?" (preenchidas)":""}</summary><div className="mt-3 grid gap-3">{editorialChannels.filter(c=>c.value!==editing.channel).slice(0,6).map(c=><label key={c.value} className="text-xs font-medium">{c.label}<textarea rows={2} maxLength={5000} value={editing.channelCaptions?.[c.value]??""} onChange={e=>setEditing({...editing,channelCaptions:{...(editing.channelCaptions??{}),[c.value]:e.target.value}})} className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm"/></label>)}</div><p className="mt-2 text-[11px] text-[#586274]">Use quando o mesmo conteúdo sai com texto diferente em outro canal. A legenda principal acima continua sendo a do canal escolhido.</p></details>
     {!!editing.versionHistory?.length&&<details className="rounded-lg border border-[#E3E7F0] p-3"><summary className="cursor-pointer text-xs font-semibold text-[#344054]">Histórico de versões ({editing.versionHistory.length})</summary><ol className="mt-2 space-y-1 text-xs text-[#586274]">{[...editing.versionHistory].reverse().map((v,i)=><li key={i}>Versão {v.version||"—"} · {new Date(v.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}{v.note?" · "+v.note:""}</li>)}</ol></details>}
     <label className="text-xs font-medium">Observações de revisão<textarea rows={2} value={editing.reviewNotes??""} onChange={e=>setEditing({...editing,reviewNotes:e.target.value})} className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/></label>
     </div></section></fieldset>
     <section className="rv-editor-block" aria-label="Produção"><h4>Produção e subtarefas</h4>
     {(()=>{const timeline=project.data?.executionTimeline??[];const linked=timeline.find(t=>t.id===editing.relatedTaskId);return <div className="space-y-3">
      {linked&&<div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-[#E3E7F0] bg-[#F9FAFD] p-3 text-xs text-[#525B70]"><span className="font-semibold text-[#344054]">Tarefa vinculada</span><strong className="min-w-0 flex-1 text-[13px] font-medium text-[#252B3A]">{linked.title}</strong><span>{linked.owner||"Sem responsável"}</span><span>{({planned:"Pendente",in_progress:"Em andamento",blocked:"Aguardando",completed:"Concluída",cancelled:"Cancelada"} as Record<string,string>)[linked.status??"planned"]??"Pendente"}</span>{linked.dueDate&&<span>prazo {linked.dueDate.split("-").reverse().join("/")}</span>}<button type="button" disabled={saving||assignmentSaving} onClick={()=>setEditing({...editing,relatedTaskId:undefined})} className="cursor-pointer font-semibold text-[#7B4775]">Desvincular</button></div>}
      <div className="flex flex-wrap items-center gap-2">
       <details className="relative"><summary className="inline-flex min-h-9 cursor-pointer list-none items-center rounded-lg border border-[#B8D7F8] bg-white px-3 text-xs font-semibold text-[#0060B9] hover:border-[#0073EA]">Vincular tarefa existente</summary><div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-lg border border-[#DDE2EC] bg-white p-2 shadow-xl"><select aria-label="Tarefa existente para vincular" disabled={saving||assignmentSaving} value={editing.relatedTaskId??""} onChange={e=>setEditing({...editing,relatedTaskId:e.target.value||undefined})} className="block w-full rounded-lg border px-3 py-2 text-xs"><option value="">Nenhuma tarefa vinculada</option>{timeline.filter(t=>!t.archivedAt&&!t.deletedAt&&t.status!=="cancelled").map(task=><option key={task.id} value={task.id}>{task.title}</option>)}</select><p className="mt-2 text-[11px] text-[#697386]">Permite consultar a decisão do cliente na Central de Tarefas. Não conclui a tarefa automaticamente.</p></div></details>
      </div></div>;})()}
     <div className="mt-3 border-t border-dashed border-[#DDE3EE] pt-3">
     {!editing.id&&<p className="mb-2 text-[11px] text-[#697386]">Salve o conteúdo para adicionar subtarefas. Assim nenhuma tarefa fica sem conteúdo de origem se você cancelar.</p>}
     {editing.id&&<UnifiedSubtaskList project={project} parent={{type:"content",id:editing.id}} version={editing.version} clientEnabled={process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"&&process.env.NEXT_PUBLIC_ROTEVO_STRATEGIST_ASSIGNMENTS_ENABLED==="true"} onOpen={onOpenTask?taskId=>{if(discard()){setEditing(null);onOpenTask(project.id,taskId);}}:undefined}/> }
     <SubtaskCreation key={project.id+":"+editing.id} teamAllowed={!!editing.id&&!!baseline?.id&&!baseline.archivedAt&&!baseline.deletedAt} clientAllowed={process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"} team={(open,close)=><>
     {editing.id&&baseline?.id&&!baseline.archivedAt&&!baseline.deletedAt&&<OperationalActivities inline hideList creationMode={open} onCloseCreation={close} key={project.id+":"+editing.id} project={project}
     parent={{type:"content",id:editing.id}} members={members} onChanged={onChanged} busy={saving||assignmentSaving}
     onOpen={onOpenTask?taskId=>{if(discard()){setEditing(null);onOpenTask(project.id,taskId);}}:undefined}/>}</>} client={(open,close)=><>
    
    {process.env.NEXT_PUBLIC_ROTEVO_CLIENT_ACTIONS_ENABLED==="true"?<ClientActionCreate creationMode={open} onCloseCreation={close}
     key={project.id} clientId={client(project)?.id} projectId={project.id} resourceType="content" resourceId={editing.id||undefined}
     resourceVersion={editing.version} prepared={editing.preparedClientAction} busy={saving} onBusyChange={setAssignmentSaving}
     eligible={!assignmentBlock&&!editing.archivedAt&&!editing.deletedAt}
     eligibilityReason={assignmentBlock} sourceNeedsSave={assignmentSourceNeedsSave(editing,baseline)}
     onSaveDraft={saveParticipation}/>:null}</>}/></div></section>
     <fieldset disabled={saving||assignmentSaving} className="rv-ui3-editorial-form min-w-0"><section className="rv-editor-block" aria-label="Documentos e materiais"><h4>Documentos e materiais</h4><div className="grid gap-3">
     <label className="text-xs font-medium">Link do roteiro e briefing<input type="url" value={editing.briefUrl??""} onChange={e=>setEditing({...editing,briefUrl:e.target.value})} placeholder="https://drive.google.com/..." className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/></label>
     <label className="text-xs font-medium">Link da pasta de materiais<input type="url" value={editing.driveUrl??""} onChange={e=>setEditing({...editing,driveUrl:e.target.value})} placeholder="https://drive.google.com/..." className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/></label>
     {baseline?.id&&<ContentDetailMaterials briefUrl={baseline.briefUrl} driveUrl={baseline.driveUrl} references={baseline.references} safeLink={url=>url&&safe(url)?url:null}/> }
     <details className="rounded-lg border border-[#E3E7F0] p-3"><summary className="cursor-pointer text-xs font-semibold text-[#344054]">Referências adicionais (opcional)</summary><div>
      <div className="flex items-center justify-between gap-2"><div><p className="mt-1 text-xs text-[#697386]">Links de inspiração e o que aproveitar de cada referência. Campo opcional.</p></div><button type="button" disabled={(editing.references??[]).length>=10} onClick={()=>setEditing({...editing,references:[...(editing.references??[]),{url:"",note:""}]})} className="cursor-pointer rounded-lg border border-[#B8D7F8] px-3 py-2 text-xs font-semibold text-[#0060B9] disabled:opacity-40">+ Adicionar</button></div>
      {(editing.references??[]).map((ref,i)=><div key={i} className="mt-3 rounded-lg bg-[#F7F8FB] p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">Referência {i+1}</span><button type="button" onClick={()=>setEditing({...editing,references:(editing.references??[]).filter((_,j)=>j!==i)})} className="cursor-pointer text-xs font-semibold text-[#7B4775]">Remover</button></div>
       <label className="mt-2 block text-xs font-medium">URL<input type="url" maxLength={2048} placeholder="https://..." value={ref.url} onChange={e=>setEditing({...editing,references:(editing.references??[]).map((r,j)=>j===i?{...r,url:e.target.value}:r)})} className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/></label>
       <label className="mt-2 block text-xs font-medium">O que aproveitar desta referência?<input maxLength={400} value={ref.note} onChange={e=>setEditing({...editing,references:(editing.references??[]).map((r,j)=>j===i?{...r,note:e.target.value}:r)})} placeholder="Ex.: ritmo de edição, narrativa, estilo visual..." className="mt-1 block w-full rounded-lg border px-3 py-2.5 text-sm"/></label>
      </div>)}
     </div>
</details>
     </div></section></fieldset>
    </div>
    <aside className="rv-editor-preview" aria-label="Prévia da publicação em tempo real"><PublicationSimulation item={{channel:editing.channel,format:editing.format,title:editing.title||"Título do conteúdo",caption:editing.caption,version:editing.version,media:editing.media}} profileName={resolveSocialProfile(project.data,editing.channel,client(project)?.name??"Perfil",editing.publicationProfile,registryView?accounts.filter(a=>registryView.accounts.find(r=>r.id===a.id)?.active):undefined)} profilePhoto={clientPhotos[client(project)?.id??""]} onExpand={()=>setPreviewOpen(true)}/>{previewOpen&&<PublicationLightbox item={{channel:editing.channel,format:editing.format,title:editing.title||"Título do conteúdo",caption:editing.caption,version:editing.version,media:editing.media}} profileName={resolveSocialProfile(project.data,editing.channel,client(project)?.name??"Perfil",editing.publicationProfile,registryView?accounts.filter(a=>registryView.accounts.find(r=>r.id===a.id)?.active):undefined)} profilePhoto={clientPhotos[client(project)?.id??""]} onClose={()=>setPreviewOpen(false)}/>}</aside>
    </div>
    <section className="rv-editor-share" aria-label="Compartilhamento"><h4>Compartilhamento com o cliente</h4>{sharingControl}</section>
 </OperationalRecordLayout><footer className="flex shrink-0 justify-end gap-2 border-t border-[#E3E6ED] bg-white px-4 py-3 sm:px-7"><button type="button" onClick={close} disabled={saving||assignmentSaving} className="cursor-pointer rounded-lg border px-4 py-2.5 text-sm">Cancelar</button><button type="button" disabled={saving||assignmentSaving} onClick={()=>void save()} className="rv-ds-action cursor-pointer rounded-lg bg-[#0073EA] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0060B9] disabled:opacity-40">{saving?"Salvando conteúdo…":"Salvar conteúdo"}</button></footer></section></div>}
 </div>;
}
