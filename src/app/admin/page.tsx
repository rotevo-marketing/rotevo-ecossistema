"use client";
import {UnreadConversationProvider} from "@/Components/shared/UnreadConversations";
import {clientTaskVisible} from "@/lib/security/clientTaskPolicy";
import {confirmDiscardChanges} from "@/hooks/useUnsavedChanges";
import "./rotevo-ui2.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotevoLogo } from "@/Components/RotevoLogo";
import { RotevoTablerIcon, type RotevoIconName } from "@/Components/RotevoTablerIcon";
import AdminOperationsOverview from "@/Components/admin/AdminOperationsOverview";
import DirectoryLifecycle from "@/Components/admin/DirectoryLifecycle";
import {actionClass, ContactAvatar, DirectoryMenu, DirectoryMetrics, fieldClass, tableClass} from "@/Components/admin/DirectoryControls";
import {changeDirectoryRecord, resolveDirectoryPhotos, type DirectoryAction} from "@/lib/operations/directoryLifecycle";
import AdminUserMenu from "@/Components/admin/AdminUserMenu";
import WorkflowNotificationBell from "@/Components/shared/WorkflowNotificationBell";
import CentralTarefas from "@/Components/admin/CentralTarefas";
import CampaignsHub,{type CampaignRecord} from "@/Components/admin/CampaignsHub";
import {AdminOnboardingHub,AdminMeetingsHub} from "@/Components/admin/OperationalHubs";
import type {OnboardingItem} from "@/Components/admin/ProjectOnboarding";
import type {AgendaItem} from "@/Components/admin/OperationalAgenda";
import ClientsDirectory from "@/Components/admin/ClientsDirectory";
import ClientRegistryPanel from "@/Components/admin/ClientRegistryPanel";
import GlobalSearchCreate,{type CreateKind,type SearchResult} from "@/Components/admin/GlobalSearchCreate";
import PlanningLinkPanel from "@/Components/admin/PlanningLinkPanel";
import ClientEnvironmentShell,{clientEnvironmentHref,readClientEnvironmentTab,type ClientEnvironmentTab} from "@/Components/admin/ClientEnvironmentShell";
import ClientPortalPreview from "@/Components/admin/ClientPortalPreview";
import TeamDirectory from "@/Components/admin/TeamDirectory";
import FinanceHub from "@/Components/finance/FinanceHub";
import NovoPlanejamentoDialog from "@/Components/admin/NovoPlanejamentoDialog";
import EditorialManager from "@/Components/admin/EditorialManager";
import type {EditorialItem} from "@/Components/cliente/EditorialCalendar";
import type { ExecutionItem } from "@/Components/cliente/ProjectTimeline";
import {request} from "@/lib/operations/api";
import { supabase } from "@/lib/supabase";
import {useSessionBoundary} from "@/hooks/useSessionBoundary";

// O Ambiente do Cliente (?client=) precisa dos dados completos dos projetos do cliente.
const directoryOnly=(section:string|null,clientEnvironment=false)=>section==="projects"||(section==="clients"&&!clientEnvironment)||section==="team"||section==="finance";
async function fetchAdminProjects(userId:string, signal?:AbortSignal, directory=false){
  const {data,error}=await supabase.auth.getSession();
  const session=data.session;
  if(error||!session?.access_token||session.user.id!==userId)throw new Error("Sessão expirada.");
  const response=await fetch("/api/admin/projects"+(directory?"?view=directory":""),{
    headers:{Authorization:`Bearer ${session.access_token}`},cache:"no-store",signal
  });
  if(response.status===403)return {forbidden:true,projects:null};
  if(!response.ok)throw new Error("Consulta administrativa não autorizada.");
  const result=await response.json();
  if(!Array.isArray(result?.projects))throw new Error("Resposta administrativa inválida.");
  return {forbidden:false,projects:result.projects as PlanningProject[]};
}

const NAV_ITEMS:{id:string;label:string;icon:RotevoIconName}[]=[
 {id:"overview",label:"Visão geral",icon:"layout-dashboard"},
 {id:"clients",label:"Clientes",icon:"users"},
 {id:"projects",label:"Projetos",icon:"report"},
 {id:"onboarding",label:"Onboarding",icon:"lifebuoy"},
 {id:"tasks",label:"Tarefas",icon:"list-check"},
 {id:"meetings",label:"Reuniões",icon:"calendar"},
 {id:"content",label:"Conteúdo",icon:"brand-instagram"},
 {id:"campaigns",label:"Campanhas",icon:"rocket"},
 {id:"team",label:"Equipe",icon:"users-group"},
 {id:"finance",label:"Financeiro",icon:"currency-dollar"},
];

/* Cliente é a unidade central: Projetos deixa o menu, mas a rota ?section=projects e os dados permanecem (acesso pela ficha do cliente). */
const VISIBLE_NAV_ITEMS=NAV_ITEMS.filter(item=>item.id!=="projects");
/* Agrupamento do menu (auditoria): Operação, Clientes e Gestão. Mesmos módulos e rotas; só a organização muda. */
const NAV_GROUPS:{label:string;ids:string[]}[]=[
 {label:"Operação",ids:["overview","tasks","content","meetings","campaigns"]},
 {label:"Clientes",ids:["clients"]},
 {label:"Gestão",ids:["team","finance"]},
];
const GROUPED_NAV=NAV_GROUPS.map(g=>({label:g.label,items:g.ids.map(id=>VISIBLE_NAV_ITEMS.find(item=>item.id===id)).filter((item):item is typeof VISIBLE_NAV_ITEMS[number]=>!!item)})).filter(g=>g.items.length);

type ClientRecord = {
  id: string;
  name: string;
  slug: string;
  cover_image_url?: string | null;
};

type ProjectData = {
  [key: string]: unknown;
  coverImageUrl?: string | null;
  executionTimeline?: ExecutionItem[];
  onboardingChecklist?: OnboardingItem[];
  operationalAgenda?: AgendaItem[];
  editorialCalendar?: EditorialItem[];
  marketingCampaigns?: CampaignRecord[];
  selectedModules?: string[];
  modules?: {
    title: string;
    slug: string;
    category: string;
    description: string;
  }[];
};

type PlanningProject = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  status: "draft" | "in_progress" | "published" | "archived";
  created_at: string;
  updated_at: string;
  data: ProjectData | null;
  clients: ClientRecord | ClientRecord[] | null;
};

const projectDate = new Intl.DateTimeFormat("pt-BR", {dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
const projectStatus = {
  draft: {label:"Em produção", color:"#0073EA", text:"#fff"},
  in_progress: {label:"Em produção", color:"#0073EA", text:"#fff"},
  published: {label:"Publicado", color:"#00854D", text:"#fff"},
  archived: {label:"Arquivado", color:"#676879", text:"#fff"},
};
const lifecycleLabel = {archived:"Arquivados",trash:"Lixeira"};

function getProjectClient(project: PlanningProject) {
  if (Array.isArray(project.clients)) {
    return project.clients[0] ?? null;
  }

  return project.clients ?? null;
}

export default function AdminPage() {
  const [planningOpen,setPlanningOpen]=useState(false);
  const router = useRouter();

  const [projects, setProjects] = useState<PlanningProject[]>([]);
  /* Menu Criar e Busca global: pedidos entregues ao módulo de destino, que abre o formulário ou registro existente. */
  const [createRequest,setCreateRequest]=useState<{kind:CreateKind;nonce:number}|null>(null);
  const [campaignTarget,setCampaignTarget]=useState<{projectId:string;campaignId:string;nonce:number}|null>(null);
  const createSection:Record<CreateKind,string>={task:"tasks",content:"content",campaign:"campaigns",meeting:"meetings"};
  const requestFor=(kind:CreateKind)=>createRequest?.kind===kind?{nonce:createRequest.nonce}:null;
  const clearCreate=()=>setCreateRequest(null);
  const [metadataOnly,setMetadataOnly]=useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeletingId, setIsDeletingId] = useState("");
  const [isPublishingId, setIsPublishingId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userId,setUserId]=useState<string|null>(null);
  const sessionBlocked=useSessionBoundary(userId,"strategist","/estrategista/login");
  const [overviewForbidden,setOverviewForbidden]=useState(false);
  const [userName, setUserName] = useState("");
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  // The client breadcrumb in the planning editor returns to the project list,
  // focused on that client without opening or changing any other project.
  useEffect(()=>{
    const frame=window.requestAnimationFrame(()=>{
      const params=new URLSearchParams(window.location.search);
      if(params.get("section")==="projects"&&params.has("client")){
        setSearchTerm((params.get("client")??"").slice(0,160));
        setStatusFilter("all");
      }
    });
    return()=>window.cancelAnimationFrame(frame);
  },[]);
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "published">("all");
  const [projectOrder,setProjectOrder]=useState("updated");
  const [projectPhotos,setProjectPhotos]=useState<Record<string,string>>({});
  const [projectActionError,setProjectActionError]=useState("");
  const [workspaceTab,setWorkspaceTab]=useState("overview");
  const [clientEnv,setClientEnv]=useState<{slug:string;tab:ClientEnvironmentTab}|null>(null);
  const [notificationTarget,setNotificationTarget]=useState<{projectId:string;contentId:string;nonce:number}|null>(null);
  const [notificationTaskTarget,setNotificationTaskTarget]=useState<{projectId:string;taskId:string;nonce:number;fromCampaign?:boolean;assignment?:boolean}|null>(null);
  // Keep the active module, deep links, reloads and browser Back/Forward in sync.
  useEffect(()=>{
    const readSection=()=>{
      const section=new URLSearchParams(window.location.search).get("section");
      setWorkspaceTab(section==="archived"||section==="trash"||NAV_ITEMS.some(item=>item.id===section)?section!:"overview");
      const params=new URLSearchParams(window.location.search),slug=params.get("client");
      setClientEnv(section==="clients"&&slug&&/^[a-z0-9-]{1,120}$/i.test(slug)?{slug,tab:readClientEnvironmentTab(params.get("tab"))}:null);
    };
    readSection();
    window.addEventListener("popstate",readSection);
    return()=>window.removeEventListener("popstate",readSection);
  },[]);
  function navigateWorkspace(section:string){
    if(section!=="archived"&&section!=="trash"&&!NAV_ITEMS.some(item=>item.id===section))return;
    if(section===workspaceTab)return;
    const url=new URL(window.location.href);
    url.searchParams.set("section",section);
    window.history.pushState(null,"",url.pathname+url.search+url.hash);
    setWorkspaceTab(section);
  }
  async function projectForNotification(projectId:string){
    const project=projects.find(p=>p.id===projectId);
    if(!project||!metadataOnly)return project;
    try{
      const result=await request<{project:PlanningProject}>("/api/admin/project?id="+encodeURIComponent(projectId));
      return result.project;
    }catch{return undefined;}
  }
  async function openWorkflowContent(projectId:string,contentId:string){
    const project=await projectForNotification(projectId);
    if(!project?.data?.editorialCalendar?.some(item=>item.id===contentId&&!item.archivedAt&&!item.deletedAt))return;
    if(!confirmDiscardChanges())return;
    setNotificationTarget({projectId,contentId,nonce:Date.now()});
    navigateWorkspace("content");
  }
  function openWorkflowTask(projectId:string,taskId:string){
    openTask(projectId,taskId,true);
  }
  async function openTask(projectId:string,taskId:string,sharedOnly=false){
    const project=await projectForNotification(projectId);
    if(!project?.data?.executionTimeline?.some(item=>item.id===taskId&&(!sharedOnly||clientTaskVisible(item))&&!item.archivedAt&&!item.deletedAt))return;
    if(!confirmDiscardChanges())return;
    setNotificationTaskTarget({projectId,taskId,nonce:Date.now(),fromCampaign:!sharedOnly});
    navigateWorkspace("tasks");
  }
  function handleCreate(kind:CreateKind){
    if(!confirmDiscardChanges())return;
    navigateWorkspace(createSection[kind]);
    setCreateRequest({kind,nonce:Date.now()});
  }
  function handleSearchSelect(result:SearchResult){
    if(!result.recordId)return;
    if(result.kind==="Tarefa")void openTask(result.projectId,result.recordId);
    else if(result.kind==="Conteúdo")void openWorkflowContent(result.projectId,result.recordId);
    else if(result.kind==="Campanha"){
      if(!projects.some(p=>p.id===result.projectId)||!confirmDiscardChanges())return;
      navigateWorkspace("campaigns");
      setCampaignTarget({projectId:result.projectId,campaignId:result.recordId,nonce:Date.now()});
    }
  }
  const [sidebarCollapsed,setSidebarCollapsed]=useState(false);
  const [mobileMenu,setMobileMenu]=useState(false);
  useEffect(()=>{
    if(!mobileMenu)return;
    const closeOnEscape=(event:KeyboardEvent)=>{
      if(event.key==="Escape")setMobileMenu(false);
    };
    window.addEventListener("keydown",closeOnEscape);
    return()=>window.removeEventListener("keydown",closeOnEscape);
  },[mobileMenu]);

  const listedProjects=useMemo(()=>projects.filter(project=>project.status!=="archived"),[projects]);
  const inProgressProjects=listedProjects.filter(project=>project.status!=="published").length;
  const publishedProjects=listedProjects.length-inProgressProjects;
  const visibleProjects=useMemo(()=>listedProjects.filter(project=>{
    if(statusFilter==="draft"&&project.status==="published")return false;
    if(statusFilter==="published"&&project.status!=="published")return false;
    const searchable=[getProjectClient(project)?.name,project.title].join(" ").toLocaleLowerCase("pt-BR");
    return searchable.includes(searchTerm.trim().toLocaleLowerCase("pt-BR"));
  }).sort((a,b)=>projectOrder==="title"?a.title.localeCompare(b.title,"pt-BR"):
    projectOrder==="client"?(getProjectClient(a)?.name??"").localeCompare(getProjectClient(b)?.name??"","pt-BR"):
    Date.parse(b.updated_at)-Date.parse(a.updated_at)),[listedProjects,statusFilter,searchTerm,projectOrder]);
  const projectPhotoIds=useMemo(()=>[...new Set(listedProjects.flatMap(project=>{
    const url=getProjectClient(project)?.cover_image_url;
    return url?.startsWith("asset://")?[url.slice(8)]:[];
  }))].sort().join(","),[listedProjects]);
  useEffect(()=>{
    if(workspaceTab!=="projects"||!projectPhotoIds)return;
    let cancelled=false;
    void resolveDirectoryPhotos(projectPhotoIds.split(",")).then(links=>{if(!cancelled)setProjectPhotos(links);});
    return ()=>{cancelled=true;};
  },[workspaceTab,projectPhotoIds]);

  useEffect(() => {
    loadAdminData();
  }, []);

  const loadFullProjects=useCallback(()=>{if(!userId)return;void fetchAdminProjects(userId).then(result=>{if(result.projects){setProjects(result.projects);setMetadataOnly(false);}}).catch(()=>{});},[userId]);
  const overviewWasLeft=useRef(false);
  useEffect(()=>{
    if(workspaceTab!=="overview")overviewWasLeft.current=true;
    if(directoryOnly(workspaceTab,!!clientEnv)||!userId||isLoading||sessionBlocked)return;
    if(!metadataOnly&&(workspaceTab!=="overview"||!overviewWasLeft.current))return;
    overviewWasLeft.current=false;
    const controller=new AbortController();
    void fetchAdminProjects(userId,controller.signal).then(result=>{
      if(controller.signal.aborted)return;
      setOverviewForbidden(result.forbidden);
      if(result.projects){
        setProjects(result.projects);
        setMetadataOnly(false);
        setErrorMessage("");
      }
    }).catch(()=>{
      if(!controller.signal.aborted)setErrorMessage("Não foi possível atualizar os planejamentos.");
    });
    return()=>controller.abort();
  },[workspaceTab,userId,isLoading,sessionBlocked,metadataOnly,clientEnv]);

  const modulesLoading=isLoading||(metadataOnly&&!directoryOnly(workspaceTab,!!clientEnv));

  async function loadAdminData() {
    setIsLoading(true);
    setOverviewForbidden(false);
    setErrorMessage("");
    setSuccessMessage("");

    const loadingStartedAt = performance.now();
    const authStartedAt = performance.now();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const authDurationMs = Math.round(performance.now() - authStartedAt);

    if (userError || !userData.user) {
      window.localStorage.removeItem("metodo-epc-strategist-auth");
      router.replace("/estrategista/login");
      return;
    }

    const profileStartedAt = performance.now();
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role,full_name")
      .eq("id", userData.user.id)
      .single();

    if (profileError || profile?.role !== "strategist") {
      // Do not sign out a new session opened in another tab.
      window.localStorage.removeItem("metodo-epc-strategist-auth");
      router.push("/estrategista/login");
      return;
    }

    const profileDurationMs = Math.round(performance.now() - profileStartedAt);
    setUserId(userData.user.id);
    setUserEmail(userData.user.email ?? "");
    setUserName(profile.full_name ?? "");
    // Profile photo is optional; never block dashboard loading when absent.
    const {data:memberAvatar}=await supabase.from("team_members").select("avatar_url").eq("user_id",userData.user.id).maybeSingle();
    const avatar=memberAvatar?.avatar_url;
    setUserAvatar(typeof avatar==="string"&&/^https:\/\//.test(avatar)?avatar:null);
    const projectsStartedAt = performance.now();

    const directory=directoryOnly(new URLSearchParams(window.location.search).get("section"),new URLSearchParams(window.location.search).has("client"));
    let data:PlanningProject[]|null=null;
    let error:Error|null=null;
    try {
      const result=await fetchAdminProjects(userData.user.id,undefined,directory);
      setOverviewForbidden(result.forbidden);
      if(result.forbidden)throw new Error("Consulta administrativa não autorizada.");
      data=result.projects;
    }catch(cause){
      error=cause instanceof Error?cause:new Error("Não foi possível carregar os planejamentos.");
    }

    const projectsDurationMs = Math.round(performance.now() - projectsStartedAt);
    console.info("[Rotevo] Tempos de carregamento do painel (ms)", {
      autenticacao: authDurationMs,
      perfil: profileDurationMs,
      planejamentos: projectsDurationMs,
      total: Math.round(performance.now() - loadingStartedAt),
      quantidadeProjetos: data?.length ?? 0,
    });

    if (error) {
      setErrorMessage("Não foi possível carregar os planejamentos.");
      setIsLoading(false);
      return;
    }

    setProjects((data ?? []) as unknown as PlanningProject[]);
    setMetadataOnly(directory);
    setIsLoading(false);
  }

  async function refreshDirectoryProjects() {
    if (!userId) return;
    try {
      const result = await fetchAdminProjects(userId);
      if (result.projects) setProjects(result.projects);
    } catch {
      setProjectActionError("A alteração foi salva. Atualize a lista de projetos para conferir.");
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    window.localStorage.removeItem("metodo-epc-strategist-auth");
    window.localStorage.removeItem("metodo-epc-strategist-remember");
    router.push("/estrategista/login");
  }

  async function changeProjectLifecycle(project:PlanningProject,action:DirectoryAction) {
    if(isDeletingId||isPublishingId)return;
    if(action==="trash"&&!window.confirm("Mover este planejamento para a lixeira por 30 dias? O cadastro do cliente permanece disponível."))return;
    setIsDeletingId(project.id);setProjectActionError("");setSuccessMessage("");
    try {
      await changeDirectoryRecord("project",project,action);
      if(action==="trash")setProjects(current=>current.filter(item=>item.id!==project.id));
      else setProjects(current=>current.map(item=>item.id===project.id?{...item,status:"archived"}:item));
      setSuccessMessage(action==="trash"?"Planejamento movido para a lixeira.":"Planejamento arquivado.");
    } catch(cause) {
      setProjectActionError(cause instanceof Error?cause.message:"Não foi possível atualizar o planejamento.");
    } finally {setIsDeletingId("");}
  }

  async function handlePublishProject(
    project: PlanningProject,
    newStatus: "draft" | "published"
  ) {
    const action=newStatus==="published"?"Publicar a apresentação deste projeto para os clientes autorizados? Esta ação não publica automaticamente documentos estratégicos individuais.":"Retornar este projeto a rascunho e retirar a apresentação do acesso do cliente?";
    if(!window.confirm(action))return;
    setIsPublishingId(project.id);
    setProjectActionError("");
    setSuccessMessage("");

    try {
      const {data:session,error:sessionError}=await supabase.auth.getSession();
      const token=session.session?.access_token;
      if(sessionError||!token)throw new Error("Sessão expirada.");
      const response=await fetch("/api/admin/project/status",{
        method:"PATCH",
        headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},
        body:JSON.stringify({projectId:project.id,expectedUpdatedAt:project.updated_at,status:newStatus}),cache:"no-store"
      });
      if(response.status===409)throw new Error("O planejamento foi modificado em outra sessão. Recarregue antes de alterar o status.");
      if(!response.ok)throw new Error("Não foi possível atualizar o status autorizado.");
      const result=await response.json();
      if(!result?.project||typeof result.project.updated_at!=="string")throw new Error("Resposta inválida ao atualizar o status.");
      setProjects(current=>current.map(p=>p.id===project.id?{...p,status:newStatus,updated_at:result.project.updated_at}:p));
    }catch(error){
      setProjectActionError(error instanceof Error?error.message:"Não foi possível atualizar o status.");
      setIsPublishingId("");
      return;
    }

    setSuccessMessage(
      newStatus === "published"
        ? "Apresentação publicada com sucesso."
        : "Planejamento voltou para rascunho."
    );
    setIsPublishingId("");
  }


  if(sessionBlocked)return <main role="status" className="flex min-h-screen items-center justify-center bg-white p-6 text-sm">Sessão alterada. Redirecionando...</main>;
  return (
    <UnreadConversationProvider key={userId??"none"} userId={userId}><main className="admin-v2 rv-ui2 rv-ui3 flex min-h-screen flex-col bg-[#F6F7FB] text-[#090D1C]">
      <style jsx global>{`
        .admin-v2,
        .admin-v2 h1,
        .admin-v2 h2,
        .admin-v2 h3 {
          font-family: var(--font-body), Arial, Helvetica, sans-serif !important;
        }
      `}</style>
      <header className="rv-ui2-topbar sticky top-0 z-40 border-b border-[#E5E8EF] bg-white text-[#303648]">
        <div className="flex w-full items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3"><Link href="/admin" aria-label="Rotevo - Painel do Estrategista"><RotevoLogo variant="black" size={27}/></Link><span className="hidden border-l border-[#E5E8EF] pl-3 text-xs font-medium text-[#5B6578] sm:inline">Painel do Estrategista</span></div>
          <div className="flex items-center gap-2">
            {!isLoading&&<GlobalSearchCreate onSelect={handleSearchSelect} onCreate={handleCreate}/>}
            <button type="button" aria-label="Abrir menu do estrategista" aria-expanded={mobileMenu} onClick={()=>setMobileMenu(!mobileMenu)} className="cursor-pointer rounded-lg border border-[#DCE1EB] px-3 py-2 text-xs lg:hidden"><RotevoTablerIcon name="menu-2" size={19} stroke={1.7}/><span className="sr-only">Menu</span></button>
            {workspaceTab==="projects"&&<button type="button" aria-haspopup="dialog" onClick={()=>setPlanningOpen(true)} className="rv-aj-new-plan rv-ui2-heading-primary inline-flex h-8 shrink-0 items-center justify-center gap-2 rounded bg-[#0073EA] px-3 text-xs font-semibold text-white hover:bg-[#0058B5]"><RotevoTablerIcon name="square-rounded-plus" size={17} stroke={1.7}/><span className="rv-aj-new-plan-label">Novo planejamento</span></button>}
            {process.env.NEXT_PUBLIC_ROTEVO_NOTIFICATIONS_ENABLED==="true"&&userId&&!sessionBlocked&&<WorkflowNotificationBell userId={userId} onOpenAssignedAction={(projectId,taskId)=>{if(!projects.some(project=>project.id===projectId)||!confirmDiscardChanges())return;navigateWorkspace("tasks");setNotificationTaskTarget({projectId,taskId,assignment:true,nonce:Date.now()});}} onOpenContent={openWorkflowContent} onOpenTask={openWorkflowTask}/>}
            <AdminUserMenu email={userEmail} name={userName} avatarUrl={userAvatar} onLogout={handleLogout} onLifecycle={view=>{if(confirmDiscardChanges())navigateWorkspace(view);}}/>
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
      <aside className={`rv-ui2-sidebar relative hidden shrink-0 border-r border-[#E3E7F0] bg-white px-2.5 py-5 lg:block ${sidebarCollapsed?"w-[68px]":"w-[232px]"}`}>
        <nav aria-label="Menu do estrategista" className="space-y-0.5">
          {GROUPED_NAV.map((group,gi)=><div key={group.label} role="group" aria-label={group.label} className={gi?"mt-3 space-y-0.5 border-t border-[#EEF0F5] pt-3":"space-y-0.5"}>
            {!sidebarCollapsed&&<p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8A93A6]">{group.label}</p>}
            {group.items.map(item=><button key={item.id} type="button" onClick={()=>{if(item.id!==workspaceTab&&!confirmDiscardChanges())return;navigateWorkspace(item.id)}} title={item.label} aria-current={workspaceTab===item.id?"page":undefined} className={`rv-ui2-nav-item flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left text-[13px] font-medium ${sidebarCollapsed?"justify-center":""} ${workspaceTab===item.id?"bg-[var(--rv-nav-selected)] text-[var(--rv-nav-text)]":"text-[#4A5266] hover:bg-[#F6F7FB]"}`}><RotevoTablerIcon name={item.icon} size={19} stroke={1.7}/>{!sidebarCollapsed&&<span>{item.label}</span>}</button>)}
          </div>)}
        </nav>
        <button type="button" onClick={()=>setSidebarCollapsed(!sidebarCollapsed)} aria-label={sidebarCollapsed?"Expandir menu":"Recolher menu"} className="absolute -right-3 top-[45%] flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#DDE1E9] bg-white text-[#0073EA] shadow-sm"><RotevoTablerIcon name={sidebarCollapsed?"chevron-right":"chevron-left"} size={17} stroke={1.7}/></button>
      </aside>
      {mobileMenu&&<aside className="rv-ui3-mobile-nav w-full border-b border-[#E3E7F0] bg-white p-4 lg:hidden"><div className="space-y-2">{GROUPED_NAV.flatMap(g=>g.items).map(item=><button key={item.id} type="button" onClick={()=>{if(item.id!==workspaceTab&&!confirmDiscardChanges())return;navigateWorkspace(item.id);setMobileMenu(false)}} aria-current={workspaceTab===item.id?"page":undefined} className={`block w-full cursor-pointer p-3 text-left text-sm ${workspaceTab===item.id?"bg-[var(--rv-nav-selected)] text-[var(--rv-nav-text)]":"text-[#4A5266] hover:bg-[#F6F7FB]"}`}>{item.label}</button>)}</div></aside>}
      <div className={`min-w-0 flex-1 ${mobileMenu?"hidden lg:block":""}`}>
      <section className="rv-ui2-workspace mx-auto w-full max-w-[1580px] px-4 pb-14 pt-7 sm:px-6 lg:px-8">
        {workspaceTab!=="overview"&&<header className="rv-page-heading rv-ui2-workspace-heading"><div className="rv-ui2-heading-copy"><h1>{workspaceTab==="archived"||workspaceTab==="trash"?lifecycleLabel[workspaceTab]:NAV_ITEMS.find(item=>item.id===workspaceTab)?.label}</h1></div></header>}
        {errorMessage && !isLoading && <div role="alert" className="mt-7 rounded-xl border border-red-200 bg-red-50 p-5"><p className="text-sm font-semibold text-red-800">{errorMessage}</p><p className="mt-2 text-xs text-red-700">Os totais e os vínculos de projetos não podem ser apresentados enquanto a consulta estiver indisponível.</p><button type="button" onClick={()=>void loadAdminData()} className="mt-3 rounded-lg bg-[#0B142A] px-4 py-2 text-sm font-semibold text-white">Tentar novamente</button></div>}
        {workspaceTab==="overview" && <div className="mt-8"><AdminOperationsOverview onChanged={(id,data,updatedAt)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data,updated_at:updatedAt}:p))} projects={projects} userId={userId} userName={userName} state={overviewForbidden?"forbidden":errorMessage?"error":modulesLoading?"loading":"ready"} onOpenProjects={()=>navigateWorkspace("projects")} onOpenTasks={()=>navigateWorkspace("tasks")} onOpenMeetings={()=>navigateWorkspace("meetings")} onOpenContent={()=>navigateWorkspace("content")} onOpenFinance={()=>navigateWorkspace("finance")} onOpenNotification={openWorkflowContent} onOpenTaskNotification={openWorkflowTask}/></div>}
        {(workspaceTab==="archived"||workspaceTab==="trash") && !isLoading &&
          <DirectoryLifecycle key={workspaceTab} view={workspaceTab} onChange={()=>void refreshDirectoryProjects()}/>}
        {workspaceTab==="projects" && !errorMessage && <section aria-label="Planejamentos cadastrados" className="mt-4 min-w-0 space-y-3">
          <DirectoryMetrics selected={statusFilter} onSelect={value=>setStatusFilter(value as typeof statusFilter)} items={[
            {id:"all",label:"Planejamentos",icon:"report",tone:"#676879",value:isLoading?"…":listedProjects.length},
            {id:"draft",label:"Em produção",icon:"clock",tone:"#0073EA",value:isLoading?"…":inProgressProjects},
            {id:"published",label:"Publicados",icon:"circle-check",tone:"#00854D",value:isLoading?"…":publishedProjects},
          ]}/>
          <div className="space-y-3 rounded-md border border-[#E3E6ED] bg-white p-3">
            <div className="flex flex-wrap gap-2">
              <input id="admin-search" type="search" aria-label="Buscar cliente ou planejamento" placeholder="Buscar cliente ou planejamento" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className={fieldClass+" grow"}/>
              <select aria-label="Filtrar planejamentos" className={fieldClass} value={statusFilter} onChange={e=>setStatusFilter(e.target.value as typeof statusFilter)}>
                <option value="all">Todos</option><option value="draft">Em produção</option><option value="published">Publicados</option>
              </select>
              <select aria-label="Ordenar planejamentos" className={fieldClass} value={projectOrder} onChange={e=>setProjectOrder(e.target.value)}>
                <option value="updated">Última atualização</option><option value="title">Título A–Z</option><option value="client">Cliente A–Z</option>
              </select>
            </div>
            {projectActionError&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{projectActionError}</p>}
            {successMessage&&<p role="status" className="rounded bg-emerald-50 p-3 text-sm text-emerald-800">{successMessage}</p>}
            {isLoading?<p role="status">Carregando planejamentos…</p>:!visibleProjects.length?<p className="rounded bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Nenhum planejamento encontrado.</p>:
              <div role="region" aria-label="Tabela de projetos" tabIndex={0} className="overflow-x-auto rounded-md border border-[#E3E6ED] focus-visible:outline-2 focus-visible:outline-[#0073EA]">
                <table className={tableClass}>
                  <thead><tr><th scope="col"><span className="sr-only">Ações</span></th><th scope="col">Cliente</th><th scope="col">Planejamento</th><th scope="col">Situação</th><th scope="col">Última atualização</th></tr></thead>
                  <tbody>{visibleProjects.map(project=>{
                    const client=getProjectClient(project);
                    const name=client?.name??"Cliente sem nome";
                    const slug=client?.slug??"demo";
                    const editor="/admin/planejamentos/"+encodeURIComponent(slug)+"?projectId="+encodeURIComponent(project.id);
                    const ref=client?.cover_image_url;
                    const photo=ref?.startsWith("asset://")?projectPhotos[ref.slice(8)]:ref;
                    const status=projectStatus[project.status];
                    const busy=!!isDeletingId||!!isPublishingId;
                    return <tr key={project.id}>
                      <td className="w-14 border-l-[3px]" style={{borderLeftColor:status.color}}><DirectoryMenu label={"Mais ações para "+project.title}>{close=><>
                        <Link className={actionClass} href={editor} onClick={close}><RotevoTablerIcon name="file-text" size={16}/>Editar planejamento</Link>
                        <Link className={actionClass} href={editor+"&present=1"} onClick={close}><RotevoTablerIcon name="player-play" size={16}/>Apresentar</Link>
                        <Link className={actionClass} href={`/admin/planejamentos/${encodeURIComponent(slug)}/acesso?projectId=${encodeURIComponent(project.id)}`} onClick={close}><RotevoTablerIcon name="key" size={16}/>Configurar acesso</Link>
                        {(project.status==="draft"||project.status==="published")&&<button type="button" className={actionClass} disabled={busy} onClick={()=>{close();void handlePublishProject(project,project.status==="published"?"draft":"published");}}>{project.status==="published"?"Voltar para rascunho":"Publicar"}</button>}
                        <button type="button" className={actionClass} disabled={busy||slug==="demo"} onClick={()=>{close();void changeProjectLifecycle(project,"archive");}}><RotevoTablerIcon name="archive" size={16}/>Arquivar planejamento</button>
                        <button type="button" className={actionClass+" text-red-700"} disabled={busy||slug==="demo"} onClick={()=>{close();void changeProjectLifecycle(project,"trash");}}><RotevoTablerIcon name="trash" size={16}/>Mover para a lixeira</button>
                      </>}</DirectoryMenu></td>
                      <td><span className="flex items-center gap-2"><ContactAvatar name={name} url={photo}/>{name}</span></td>
                      <td><Link className="font-semibold text-[#0058B5] hover:underline" href={editor}>{project.title}</Link></td>
                      <td><span className="inline-flex min-h-7 items-center whitespace-nowrap rounded px-2 text-xs font-semibold" style={{background:status.color,color:status.text}}>{status.label}</span></td>
                      <td><time dateTime={project.updated_at} className="whitespace-nowrap text-xs text-[#525B70]">{projectDate.format(new Date(project.updated_at))}</time></td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>}
          </div>
        </section>}
        {workspaceTab==="content" && !isLoading && <EditorialManager projects={projects} onOpenTask={openTask} notificationTarget={notificationTarget} createRequest={requestFor("content")} onCreateHandled={clearCreate} onChanged={(id,data,updatedAt)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data,updated_at:updatedAt}:p))}/>}
        {workspaceTab==="clients" && !isLoading && !clientEnv && <ClientsDirectory fullData={!metadataOnly} onLoadFull={loadFullProjects} projects={projects as never} onProjectChanged={(id,data,updatedAt)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data:data as never,updated_at:updatedAt}:p))}/>}
        {workspaceTab==="clients" && !isLoading && clientEnv && (()=>{
          const mine=projects.filter(p=>getProjectClient(p)?.slug===clientEnv.slug);
          const client=mine.length?getProjectClient(mine[0]):null;
          const changed=(id:string,data:ProjectData|null,updatedAt:string)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data,updated_at:updatedAt}:p));
          const goTab=(tab:ClientEnvironmentTab)=>{if(tab===clientEnv.tab)return;const url=new URL(window.location.href);url.searchParams.set("tab",tab);window.history.pushState(null,"",url.pathname+url.search+url.hash);setClientEnv({slug:clientEnv.slug,tab});};
          if(!client)return <div className="mt-5 space-y-3"><p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Este cliente ainda não tem projetos autorizados para você. O ambiente é montado a partir dos projetos do cliente.</p><a href="/admin?section=clients" className="inline-flex min-h-9 items-center rounded-md border px-3 text-sm font-semibold text-[#0060B9]">Voltar aos clientes</a></div>;
          return <ClientEnvironmentShell name={client.name} slug={client.slug} tab={clientEnv.tab} onTab={goTab}>
            {clientEnv.tab==="summary"&&<div className="grid gap-3 sm:grid-cols-2">{mine.map(p=><div key={p.id} className="rounded-lg border border-[#E3E7F0] bg-white p-4"><h3 className="text-sm font-bold">{p.title}</h3><p className="mt-1 text-xs text-[#586274]">{projectStatus[p.status].label} · atualizado em {projectDate.format(new Date(p.updated_at))}</p><p className="mt-2 text-xs text-[#586274]">{p.data?.editorialCalendar?.length??0} conteúdos · {p.data?.executionTimeline?.length??0} tarefas</p></div>)}</div>}
            {(clientEnv.tab==="register"||clientEnv.tab==="files"||clientEnv.tab==="history")&&<ClientRegistryPanel mode={clientEnv.tab} clientName={client.name} clientSlug={client.slug} projects={mine as never}/>}
            {clientEnv.tab==="onboarding"&&<AdminOnboardingHub projects={mine.map(p=>({...p,data:p.data??{}}))} onChanged={changed}/>}
            {clientEnv.tab==="planning"&&<div className="space-y-3">{(()=>{const cid=mine[0]?getProjectClient(mine[0])?.id:undefined;return cid?<PlanningLinkPanel clientId={cid}/>:<p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Cliente sem projeto carregado. Use a ficha do cliente para cadastrar o link.</p>;})()}</div>}
            {clientEnv.tab==="content"&&<EditorialManager projects={mine} onOpenTask={openTask} notificationTarget={null} onChanged={changed}/>}
            {clientEnv.tab==="tasks"&&<CentralTarefas projects={mine} notificationTask={null} onOpenAssignedContent={openWorkflowContent} onOpenContent={()=>goTab("content")} onChanged={changed}/>}
            {clientEnv.tab==="campaigns"&&<CampaignsHub projects={mine.map(p=>({...p,data:p.data??{}}))} onOpenContent={openWorkflowContent} onOpenTask={openTask} onChanged={changed}/>}
            {clientEnv.tab==="finance"&&<section className="rounded-lg border border-[#E3E7F0] bg-white p-4"><h3 className="text-sm font-semibold text-[#344054]">Financeiro de {client.name}</h3><p className="mt-1 text-sm text-[#586274]">Contratos, mensalidades, parcelas e pagamentos deste cliente ficam no módulo Financeiro e alimentam o Portal quando autorizados.</p><Link href="/admin?section=finance" className="mt-3 inline-flex min-h-10 items-center rounded-md bg-[#0060B9] px-4 text-sm font-medium text-white">Abrir Financeiro</Link></section>}
            {clientEnv.tab==="meetings"&&<AdminMeetingsHub key={userId??"no-user"} userId={userId} projects={mine.map(p=>({...p,data:p.data??{}}))} onChanged={changed}/>}
            {clientEnv.tab==="portal"&&<ClientPortalPreview clientId={client.id}/>}
          </ClientEnvironmentShell>;
        })()}
        {workspaceTab==="team" && !isLoading && <TeamDirectory/>}
        {workspaceTab==="tasks" && !modulesLoading && <CentralTarefas projects={projects} notificationTask={notificationTaskTarget} createRequest={requestFor("task")} onCreateHandled={clearCreate} onOpenAssignedContent={openWorkflowContent} onOpenContent={()=>navigateWorkspace("content")} onChanged={(id,data,updatedAt)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data,updated_at:updatedAt}:p))}/>}
        {workspaceTab==="onboarding" && !modulesLoading && <AdminOnboardingHub projects={projects.map(p=>({...p,data:p.data??{}}))} onChanged={(id,data,updatedAt)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data,updated_at:updatedAt}:p))}/>}
        {workspaceTab==="meetings" && !modulesLoading && <AdminMeetingsHub key={userId??"no-user"} createRequest={requestFor("meeting")} onCreateHandled={clearCreate} userId={userId} projects={projects.map(p=>({...p,data:p.data??{}}))} onChanged={(id,data,updatedAt)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data,updated_at:updatedAt}:p))}/>}

        {workspaceTab==="campaigns" && !modulesLoading && <CampaignsHub createRequest={requestFor("campaign")} onCreateHandled={clearCreate} openTarget={campaignTarget} onTargetHandled={()=>setCampaignTarget(null)} projects={projects.map(p=>({...p,data:p.data??{}}))} onOpenContent={openWorkflowContent} onOpenTask={openTask} onChanged={(id,data,updatedAt)=>setProjects(prev=>prev.map(p=>p.id===id?{...p,data,updated_at:updatedAt}:p))}/>}
        {workspaceTab==="finance" && !isLoading && userEmail && <FinanceHub/>}
        {workspaceTab!=="finance" && workspaceTab!=="campaigns" && workspaceTab!=="projects" && workspaceTab!=="overview" && workspaceTab!=="tasks" && workspaceTab!=="content" && workspaceTab!=="clients" && workspaceTab!=="team" && workspaceTab!=="onboarding" && workspaceTab!=="meetings" && workspaceTab!=="archived" && workspaceTab!=="trash" && <section className="mt-8 rounded-2xl border border-[#E3E7F0] bg-white p-6"><h2 className="text-lg font-semibold">{workspaceTab==="tasks"?"Central de tarefas":workspaceTab==="clients"?"Gestão de clientes":"Área em preparação"}</h2><p className="mt-3 text-sm leading-6 text-[#525B70]">{workspaceTab==="tasks"?"O cadastro de entregas já está disponível dentro de cada projeto. A consulta centralizada por cliente e responsável será conectada nesta área.":workspaceTab==="clients"?"Os clientes vinculados aos projetos podem ser acessados na seção Projetos. A ficha administrativa individual será integrada nesta área.":"Esta seção será integrada aos registros e permissões existentes. Não há dados fictícios ou funcionalidades simuladas."}</p><button type="button" onClick={()=>navigateWorkspace("projects")} className="mt-4 cursor-pointer text-sm font-semibold text-[#0073EA]">Ver projetos →</button></section>}

      </section>
      </div>
      </div>
      <footer className="rv-ui2-footer mt-auto shrink-0 border-t border-[#E6E9F0] bg-white"><div className="mx-auto flex max-w-[1580px] flex-col gap-2 px-5 py-4 text-xs font-normal text-[#7A8392] sm:flex-row sm:justify-between sm:px-8 lg:px-10"><span>© 2026 Rotevo. Todos os direitos reservados.</span><span>Rotevo Estratégia & Consultoria</span></div></footer>
      {planningOpen&&<NovoPlanejamentoDialog onClose={()=>setPlanningOpen(false)}/>}
    </main></UnreadConversationProvider>
  );
}
