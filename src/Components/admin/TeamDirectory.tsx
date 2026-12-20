"use client";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
import {request} from "@/lib/operations/api";
import TeamMemberControls,{type TeamCapabilities,type TeamProject} from "./TeamMemberControls";
import TeamMemberProfileEditor from "./TeamMemberProfileEditor";
import TeamInviteForm from "./TeamInviteForm";
import {teamPermissionLabel} from "@/lib/team-permissions";
import TeamAdminTransferForm from "./TeamAdminTransferForm";
import DialogFocus from "@/Components/ui/DialogFocus";
type Assignment={user_id:string;project_id:string};
type Permission={user_id:string;permission:string};
type Member={user_id:string;display_name:string;job_title:string|null;avatar_url:string|null;avatar_ref:string;profile_updated_at:string|null;role:string;active:boolean};
const roles:Record<string,string>={admin:"Administrador",strategist:"Estrategista",project_manager:"Gestor de projetos",producer:"Produção",finance:"Financeiro"};
export default function TeamDirectory(){
 const [assignments,setAssignments]=useState<Assignment[]>([]),[permissions,setPermissions]=useState<Permission[]>([]);
 const [expanded,setExpanded]=useState<string|null>(null);
 const [menuOpen,setMenuOpen]=useState<string|null>(null);
 const [projects,setProjects]=useState<TeamProject[]>([]),[capabilities,setCapabilities]=useState<TeamCapabilities>({invites:false,permissions:false,assignments:false,memberStatus:false,adminTransfer:false});
 const [refresh,setRefresh]=useState(0);
 const [showCreate,setShowCreate]=useState(false);
 const [editing,setEditing]=useState<string|null>(null);
 const [removingPhoto,setRemovingPhoto]=useState<string|null>(null);
 const [photoError,setPhotoError]=useState("");
 async function removeMemberPhoto(member:Member){
  if(removingPhoto||!window.confirm(`Remover a fotografia de ${member.display_name}?`))return;
  setRemovingPhoto(member.user_id);setPhotoError("");
  try{await request("/api/team/members/profile","PATCH",{userId:member.user_id,displayName:member.display_name,avatarRef:"",expectedUpdatedAt:member.profile_updated_at});setRefresh(v=>v+1);}
  catch(e){setPhotoError(e instanceof Error?e.message:"Não foi possível remover a foto.");}
  finally{setRemovingPhoto(null);}
 }

 const [members,setMembers]=useState<Member[]>([]),[loading,setLoading]=useState(true),[unavailable,setUnavailable]=useState(false);
 useEffect(()=>{const updated=()=>setRefresh(n=>n+1);window.addEventListener("rotevo-profile-updated",updated);window.addEventListener("focus",updated);const timer=setInterval(updated,15*60*1000);return()=>{window.removeEventListener("rotevo-profile-updated",updated);window.removeEventListener("focus",updated);clearInterval(timer);};},[]);
 useEffect(()=>{let active=true;async function load(){
   let next:Member[]=[];let nextAssignments:Assignment[]=[];let nextPermissions:Permission[]=[];let failed=false;
   try{
    const {data:session,error:sessionError}=await supabase.auth.getSession();
    const token=session.session?.access_token;
    if(sessionError||!token)throw new Error("Sessão indisponível");
    const response=await fetch("/api/team/directory",{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
    if(!response.ok)throw new Error("Equipe não autorizada");
    const data=await response.json();
    if(!Array.isArray(data?.members)||!Array.isArray(data?.assignments)||!Array.isArray(data?.permissions)||!Array.isArray(data?.projects)||!data.capabilities)throw new Error("Resposta inválida");
    next=data.members as Member[];nextAssignments=data.assignments as Assignment[];nextPermissions=data.permissions as Permission[];
    if(active){setProjects(data.projects as TeamProject[]);setCapabilities(data.capabilities as TeamCapabilities)}
   }catch{failed=true}
   if(!active)return;setLoading(false);setUnavailable(failed);setMembers(next);setAssignments(nextAssignments);setPermissions(nextPermissions);
 }void load();return()=>{active=false};},[refresh]);
 const selectedMember=members.find(m=>m.user_id===(editing??expanded));
 return <section className="rv-ds-module rv-ui2-module rv-ui2-team rv-ui2-section mt-5 rounded-xl border border-[#E3E6ED] bg-white p-5 sm:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold tracking-tight">Equipe Rotevo</h2><p className="mt-2 text-sm text-[#525B70]">Colaboradores, funções e responsabilidades, com controle de acesso por projeto.</p></div>{capabilities.invites?<button type="button" onClick={()=>setShowCreate(v=>!v)} className="rv-ds-action rounded-lg bg-[#0073EA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0060B9]">{showCreate?"Fechar cadastro":"Convidar colaborador"}</button>:<p role="note" className="inline-flex items-center gap-2 rounded-lg border border-[#E3E7F0] bg-[#F6F7FB] px-3 py-2 text-xs text-[#525B70]"><RotevoTablerIcon name="lock" size={14}/>O cadastro de novos colaboradores será liberado após a ativação segura.</p>}</div>
  {capabilities.adminTransfer&&<TeamAdminTransferForm members={members} onTransferred={async()=>{setRefresh(n=>n+1)}}/>}
  {capabilities.invites&&showCreate&&<div className="fixed inset-0 z-[130] flex items-center justify-center p-3"><button type="button" aria-label="Fechar cadastro" onClick={()=>setShowCreate(false)} className="absolute inset-0 bg-[#101828]/45"/><div role="dialog" aria-modal="true" aria-label="Adicionar colaborador" className="rv-ds-dialog relative z-10 max-h-[92vh] w-full max-w-[640px] overflow-y-auto rounded-xl bg-white p-5 shadow-xl sm:p-6"><DialogFocus onClose={()=>setShowCreate(false)}/><div className="flex items-center justify-between gap-3"><h3 className="text-base font-semibold">Adicionar colaborador</h3><button type="button" onClick={()=>setShowCreate(false)} className="min-h-9 rounded-lg border px-3 text-xs">Fechar</button></div><TeamInviteForm onInvited={async()=>{setShowCreate(false);setRefresh(n=>n+1)}}/></div></div>}
  {photoError&&<p role="alert" className="mt-4 text-sm text-red-700">{photoError}</p>}
  {loading?<p className="mt-5 text-sm text-[#697386]">Carregando equipe...</p>:unavailable?
   <p className="mt-5 rounded-xl bg-[#F6F7FB] p-4 text-sm text-[#697386]">Não foi possível consultar o diretório da equipe. O acesso exige um administrador ativo e a estrutura de permissões homologada; nenhum cadastro foi alterado.</p>:
   members.length===0?<p className="mt-5 rounded-xl bg-[#F6F7FB] p-4 text-sm text-[#697386]">Nenhum membro cadastrado na nova estrutura. Os usuários e logins atuais permanecem inalterados.</p>:
   <div className="mt-5 divide-y divide-[#E3E7F0]">{members.map(m=>{
    const projectCount=assignments.filter(a=>a.user_id===m.user_id).length;
    const permissionCount=permissions.filter(p=>p.user_id===m.user_id).length;
    const optionsDisabled=editing!==null||removingPhoto!==null;
    return <div key={m.user_id} className="rounded-lg px-2 py-3.5 transition-colors hover:bg-[#FAFAFE]">
     <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5F1FF] font-semibold text-[#0060B9]">{m.avatar_url&&(m.avatar_ref||m.avatar_url.startsWith("https://"))?<img src={m.avatar_url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover"/>:m.display_name.slice(0,1).toUpperCase()}</div>
      <div className="min-w-0 flex-1">
       <p className="truncate text-sm font-semibold text-[#0B142A]">{m.display_name}</p>
       <p className="mt-0.5 text-xs text-[#697386]">{m.job_title||roles[m.role]||m.role}</p>
       <p className="mt-1.5 text-xs text-[#697386]">{projectCount} {projectCount===1?"projeto":"projetos"} · {permissionCount} {permissionCount===1?"permissão específica":"permissões específicas"}</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
       <span className={`rounded-md px-2.5 py-1 text-xs ${m.active?"bg-[#E6F6EA] text-[#176B3C]":"bg-[#ECEEF2] text-[#677084]"}`}>{m.active?"Ativo":"Inativo"}</span>
       <details open={menuOpen===m.user_id} onToggle={undefined} className="relative">
        <summary aria-label={`Ações de ${m.display_name}`} aria-expanded={menuOpen===m.user_id} onClick={event=>{event.preventDefault();setMenuOpen(menuOpen===m.user_id?null:m.user_id)}} className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg border border-[#DDE1EA] text-xl font-semibold text-[#525B70] hover:bg-[#F6F7FB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0073EA] [&::-webkit-details-marker]:hidden">⋯</summary>
        {menuOpen===m.user_id&&<div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-xl border border-[#E3E7F0] bg-white p-1.5 shadow-lg">
         <button type="button" disabled={optionsDisabled} onClick={()=>{setEditing(m.user_id);setExpanded(null);setMenuOpen(null)}} className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F6F7FB] disabled:opacity-40">Editar usuário</button>
         <button type="button" disabled={optionsDisabled} onClick={()=>{setEditing(m.user_id);setMenuOpen(null)}} className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F6F7FB] disabled:opacity-40">Alterar fotografia</button>
         <button type="button" onClick={()=>{setExpanded(expanded===m.user_id?null:m.user_id);setEditing(null);setMenuOpen(null)}} className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F6F7FB]">{expanded===m.user_id?"Ocultar projetos e permissões":"Projetos e permissões"}</button>
         {!!m.avatar_ref&&<><div className="my-1 border-t border-[#E3E7F0]"/><button type="button" disabled={optionsDisabled} onClick={()=>{setMenuOpen(null);void removeMemberPhoto(m)}} className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-40">Remover fotografia</button></>}
        </div>}
       </details>
      </div>
     </div>

    </div>;
   })}</div>}
  {selectedMember&&<div className="fixed inset-0 z-[115] flex justify-end">
   <button type="button" aria-label="Fechar detalhes" onClick={()=>{setEditing(null);setExpanded(null)}} className="absolute inset-0 bg-[#101828]/45"/>
   <aside role="dialog" aria-modal="true" aria-label={`Colaborador ${selectedMember.display_name}`} className="rv-ds-dialog relative z-10 h-full w-full max-w-[610px] overflow-y-auto bg-white p-5 shadow-xl sm:p-6">
    <DialogFocus onClose={()=>{setEditing(null);setExpanded(null)}}/>
    <div className="flex items-start justify-between gap-3 border-b border-[#E3E6ED] pb-4"><div><h3 className="text-lg font-semibold">{selectedMember.display_name}</h3><p className="text-sm text-[#687487]">{selectedMember.job_title||roles[selectedMember.role]||selectedMember.role}</p></div><button type="button" onClick={()=>{setEditing(null);setExpanded(null)}} className="min-h-10 rounded-lg border border-[#E3E6ED] px-3 text-xs">Fechar</button></div>
    {editing===selectedMember.user_id&&<TeamMemberProfileEditor key={selectedMember.user_id} member={selectedMember} onCancel={()=>setEditing(null)} onSaved={()=>{setEditing(null);setRefresh(n=>n+1)}}/>}
    {expanded===selectedMember.user_id&&<div className="mt-5 space-y-4 text-sm"><div><h4 className="text-sm font-semibold">Projetos vinculados</h4><p className="mt-2 text-[#687487]">{assignments.filter(a=>a.user_id===selectedMember.user_id).map(a=>projects.find(p=>p.id===a.project_id)?.title||"Projeto indisponível").join(", ")||"Nenhum vínculo"}</p></div><div><h4 className="text-sm font-semibold">Permissões específicas</h4><p className="mt-2 text-[#687487]">{permissions.filter(p=>p.user_id===selectedMember.user_id).map(p=>teamPermissionLabel(p.permission)).join(", ")||"Nenhuma permissão específica"}</p></div><TeamMemberControls userId={selectedMember.user_id} memberRole={selectedMember.role} active={selectedMember.active} projects={projects} assignments={assignments} permissions={permissions} capabilities={capabilities} onUpdated={async()=>{setRefresh(n=>n+1)}}/></div>}
   </aside>
  </div>}
  <p className="mt-5 text-xs leading-5 text-[#697386]">Novos colaboradores começam inativos. Após a troca da senha temporária, ative a conta, conceda a consulta e atribua os projetos. Somente administradores ativos podem alterar acessos.</p>
 </section>;
}
