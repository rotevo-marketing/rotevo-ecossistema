"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {actionClass, ContactAvatar, DirectoryMenu, DirectoryMetrics, fieldClass, tableClass} from "./DirectoryControls";
import {changeDirectoryRecord, resolveDirectoryPhotos, type DirectoryAction} from "@/lib/operations/directoryLifecycle";
import {request} from "@/lib/operations/api";
import {confirmDiscardChanges,useUnsavedChanges} from "@/hooks/useUnsavedChanges";
import ClientWorkspaceManager from "./ClientWorkspaceManager";
import {AdminOnboardingHub} from "./OperationalHubs";
import PlanningLinkPanel from "./PlanningLinkPanel";
import SocialProfilesPanel from "./SocialProfilesPanel";
import {clientEnvironmentHref} from "./ClientEnvironmentShell";
import AssetUpload from "@/Components/operations/AssetUpload";
import DialogFocus from "@/Components/ui/DialogFocus";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
type Client={id:string;name:string;slug:string;contact_name:string|null;contact_email:string|null;whatsapp:string|null;status:"active"|"paused"|"archived";cover_image_url:string|null;created_at:string;updated_at:string};
type Project={id:string;title:string;status:string;updated_at?:string;data?:Record<string,unknown>|null;clients:{id:string;name:string;slug:string}|{id:string;name:string;slug:string}[]|null};
const empty={name:"",contact_name:"",contact_email:"",whatsapp:""};
const clientOf=(p:Project)=>Array.isArray(p.clients)?p.clients[0]:p.clients;
const workspaceSections:string[]=["services","contracts","drive","access"];
const fichaSections=[{id:"dados",label:"Dados do cliente"},{id:"onboarding",label:"Onboarding"},{id:"services",label:"Serviços"},{id:"perfis",label:"Perfis e canais"},{id:"planejamento",label:"Planejamento estratégico"},{id:"contracts",label:"Contratos"},{id:"drive",label:"Drive"},{id:"access",label:"Acesso"}] as const;
export default function ClientsDirectory({projects,onProjectChanged,fullData=true,onLoadFull}:{projects:Project[];onProjectChanged?:(id:string,data:never,updatedAt:string)=>void;fullData?:boolean;onLoadFull?:()=>void}){
 const [ficha,setFicha]=useState<typeof fichaSections[number]["id"]>("dados");
 const needsData=ficha==="onboarding";
 const [clients,setClients]=useState<Client[]>([]),[loading,setLoading]=useState(true),[loadFailed,setLoadFailed]=useState(false);
 const [error,setError]=useState(""),[success,setSuccess]=useState(""),[query,setQuery]=useState("");
 const [filter,setFilter]=useState("all"),[form,setForm]=useState(false),[saving,setSaving]=useState(false);
 const [order,setOrder]=useState("name"),[changing,setChanging]=useState(false);
 const [editing,setEditing]=useState<Client|null>(null);
 const [photoRef,setPhotoRef]=useState(""),[photoPreview,setPhotoPreview]=useState(""),[photoBusy,setPhotoBusy]=useState(false);
 const [photos,setPhotos]=useState<Record<string,string>>({});
 const [fields,setFields]=useState(empty),[selected,setSelected]=useState<string|null>(null);
 /* Onboarding precisa do conteúdo completo apenas dos projetos DESTE cliente: busca cada um (pequeno) em vez de baixar todos os projetos. */
 const [hydrated,setHydrated]=useState<Record<string,boolean>>({});
 useEffect(()=>{
  if(!selected||!needsData||fullData)return;
  let active=true;
  for(const project of projects.filter(p=>clientOf(p)?.id===selected&&!hydrated[p.id])){
   void request<{project:{id:string;data:Record<string,unknown>;updated_at:string}}>("/api/admin/project?id="+encodeURIComponent(project.id)).then(result=>{
    if(!active)return;
    onProjectChanged?.(project.id,result.project.data as never,result.project.updated_at);
    setHydrated(old=>({...old,[project.id]:true}));
   }).catch(()=>{if(active)onLoadFull?.();});
  }
  return()=>{active=false;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[selected,needsData,fullData]);
 async function load(){setLoading(true);setLoadFailed(false);setError("");try{const data=await request<{clients:Client[]}>("/api/admin/clients");setClients(data.clients);
  const ids=data.clients.map(c=>c.cover_image_url??"").filter(ref=>ref.startsWith("asset://")).map(ref=>ref.slice(8));
  setPhotos(await resolveDirectoryPhotos(ids));
 }catch(e){setLoadFailed(true);setError(e instanceof Error?e.message:"Não foi possível carregar os cadastros.");}finally{setLoading(false);}}
 useEffect(()=>{let active=true;void Promise.resolve().then(()=>{if(active)void load();});return()=>{active=false;};},[]);
 const listed=useMemo(()=>clients.filter(c=>c.status!=="archived"),[clients]);
 const rows=useMemo(()=>listed.filter(c=>(filter==="all"||c.status===filter)&&
   [c.name,c.contact_name,c.contact_email].join(" ").toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR")))
   .sort((a,b)=>order==="updated"?Date.parse(b.updated_at)-Date.parse(a.updated_at):
      order==="reverse"?b.name.localeCompare(a.name,"pt-BR"):a.name.localeCompare(b.name,"pt-BR")),[listed,filter,query,order]);
 const active=listed.filter(c=>c.status==="active").length;
 const linked=(id:string)=>projects.filter(p=>clientOf(p)?.id===id);
 const photo=(c:Client)=>c.cover_image_url?.startsWith("asset://")?photos[c.cover_image_url.slice(8)]:c.cover_image_url;
 function details(c:Client){if(confirmDiscardChanges()){setFicha("dados");setSelected(c.id);}}
 async function lifecycle(c:Client,action:DirectoryAction){
  if(changing)return;
  if(action==="trash"&&!window.confirm("Mover o cliente para a lixeira por 30 dias? Os projetos vinculados permanecem independentes."))return;
  setChanging(true);setError("");setSuccess("");
  try{await changeDirectoryRecord("client",c,action);await load();setSuccess("Situação do cliente atualizada.");}
  catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível atualizar o cliente.");}
  finally{setChanging(false);}
 }
 async function openEdit(c:Client){if(!confirmDiscardChanges())return;setEditing(c);setSelected(null);setFields({name:c.name,contact_name:c.contact_name??"",contact_email:c.contact_email??"",whatsapp:c.whatsapp??""});setPhotoRef(c.cover_image_url??"");setPhotoPreview("");setForm(true);setError("");
  if(c.cover_image_url?.startsWith("asset://")){const id=c.cover_image_url.slice(8);if(photos[id])setPhotoPreview(photos[id]);else try{const response=await request<{links:Record<string,string>}>("/api/assets/resolve","POST",{ids:[id]});setPhotos(p=>({...p,...response.links}));setPhotoPreview(response.links[id]??"");}catch{setError("Não foi possível visualizar a fotografia atual.");}}
  else setPhotoPreview(c.cover_image_url??"");
 }
 async function create(){
  if(saving||photoBusy)return;
  const name=fields.name.trim();
  if(name.length<3){setError("Informe o nome do cliente com pelo menos 3 caracteres.");return;}
  setSaving(true);setError("");setSuccess("");
  try{const result=await request<{client:Client}>("/api/admin/clients",editing?"PATCH":"POST",{...fields,name,cover_image_url:photoRef,...(editing?{id:editing.id,expectedUpdatedAt:editing.updated_at}:{})});
  setClients(prev=>[...prev.filter(c=>c.id!==result.client.id),result.client].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")));setSelected(result.client.id);setForm(false);setEditing(null);setFields(empty);setPhotoRef("");setPhotoPreview("");setSuccess("Cadastro salvo.");
  if(photoRef.startsWith("asset://")&&photoPreview)setPhotos(p=>({...p,[photoRef.slice(8)]:photoPreview}));
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível salvar.");}finally{setSaving(false);}
 }
 const beforeEdit=clients.find(c=>c.id===editing?.id);
 const formDirty=form&&(JSON.stringify(fields)!==JSON.stringify(beforeEdit?{name:beforeEdit.name,contact_name:beforeEdit.contact_name??"",contact_email:beforeEdit.contact_email??"",whatsapp:beforeEdit.whatsapp??""}:empty)||photoRef!==(beforeEdit?.cover_image_url??""));
 useUnsavedChanges(formDirty);
 const current=clients.find(c=>c.id===selected);
 const [workspaceFor,setWorkspaceFor]=useState<string|null>(null);
 const ready=!current||fullData||linked(current.id).every(p=>hydrated[p.id]);
 return <div className="rv-ds-module rv-ui2-module rv-ui2-directory mt-5 space-y-4">
  <DirectoryMetrics selected={filter} onSelect={setFilter} items={[
    {id:"all",label:"Clientes",icon:"users",tone:"#676879",value:loading?"…":loadFailed?"—":listed.length},
    {id:"active",label:"Ativos",icon:"circle-check",tone:"#00854D",value:loading?"…":loadFailed?"—":active},
    {id:"paused",label:"Pausados",icon:"clock",tone:"#FDAB3D",value:loading?"…":loadFailed?"—":listed.length-active},
  ]}/>
  <section className="min-w-0 space-y-3 rounded-md border border-[#E3E6ED] bg-white p-3">
   <div className="flex flex-wrap items-center gap-2">
    <input type="search" aria-label="Buscar cliente" placeholder="Buscar cliente ou contato" value={query} onChange={e=>setQuery(e.target.value)} className={fieldClass+" grow"}/>
    <select aria-label="Filtrar situação" value={filter} onChange={e=>setFilter(e.target.value)} className={fieldClass}><option value="all">Todos</option><option value="active">Ativos</option><option value="paused">Pausados</option></select>
    <select aria-label="Ordenar clientes" value={order} onChange={e=>setOrder(e.target.value)} className={fieldClass}><option value="name">Nome A–Z</option><option value="reverse">Nome Z–A</option><option value="updated">Última atualização</option></select>
    <button type="button" onClick={()=>{if(!confirmDiscardChanges())return;setEditing(null);setSelected(null);setFields(empty);setPhotoRef("");setPhotoPreview("");setForm(true);setError("");}}
      className="inline-flex min-h-9 items-center gap-2 rounded-md bg-[#0073EA] px-3 text-sm font-semibold text-white hover:bg-[#0058B5]"><RotevoTablerIcon name="square-rounded-plus" size={17}/>Novo cliente</button>
   </div>
   {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
   {success&&<p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>}
   {form&&<div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6"><button type="button" aria-label="Fechar cadastro" onClick={()=>{if(confirmDiscardChanges()){setForm(false);setEditing(null)}}} className="absolute inset-0 bg-[#101828]/45"/><section role="dialog" aria-modal="true" aria-label={editing?"Editar cadastro":"Novo cliente"} className="rv-ds-dialog relative z-10 max-h-[92vh] w-full max-w-[640px] overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-5"><DialogFocus onClose={()=>{if(confirmDiscardChanges()){setForm(false);setEditing(null)}}}/><h3 className="font-semibold">{editing?"Editar cadastro":"Novo cliente"}</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{([{key:"name",label:"Nome do cliente *"},{key:"contact_name",label:"Pessoa de contato (opcional)"},{key:"contact_email",label:"E-mail de contato"},{key:"whatsapp",label:"WhatsApp"}] as const).map(f=><label key={f.key} className="text-xs font-medium"><span className="flex items-center gap-1.5"><RotevoTablerIcon name={f.key==="contact_email"?"mail":f.key==="whatsapp"?"phone":"user"} size={15}/>{f.label}</span><input value={fields[f.key]} type={f.key==="contact_email"?"email":"text"} onChange={e=>setFields(v=>({...v,[f.key]:e.target.value}))} className="mt-1 block w-full rounded-lg border border-[#D7DCE6] bg-white px-3 py-2 text-sm"/></label>)}</div><div className="mt-4 rounded-xl border border-[#E3E7F0] bg-white p-4"><p className="text-sm font-semibold">Foto do cliente ou logomarca <span className="font-normal text-[#697386]">(opcional)</span></p><div className="mt-3 flex flex-wrap items-center gap-3"><div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5F1FF] text-sm font-bold text-[#0060B9]">{photoPreview?<img src={photoPreview} alt="Prévia da foto do cliente" className="h-full w-full object-cover"/>:fields.name.trim().charAt(0).toUpperCase()||"?"}</div><div className="min-w-0 space-y-2"><div className="flex flex-wrap items-center gap-2"><AssetUpload purpose="avatar" hasPhoto={!!photoRef} disabled={saving} onBusyChange={setPhotoBusy} onUploaded={(reference,_name,url)=>{setPhotoRef(reference);setPhotoPreview(url);}}/>{photoRef&&<button type="button" disabled={saving||photoBusy} onClick={()=>{setPhotoRef("");setPhotoPreview("");}} className="min-h-9 cursor-pointer rounded-lg border border-red-100 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40">Remover</button>}</div><p className="text-xs text-[#697386]">PNG, JPG ou WebP · Até 4 MB</p></div></div></div><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={()=>{if(confirmDiscardChanges()){setForm(false);setEditing(null);setPhotoRef("");setPhotoPreview("");}}} className="cursor-pointer rounded-lg border px-4 py-2 text-sm">Cancelar</button><button type="button" disabled={saving||photoBusy} onClick={()=>void create()} className="cursor-pointer rounded-lg bg-[#0B142A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving?"Salvando...":"Salvar cadastro"}</button></div></section></div>}
   {loading?<p role="status" className="text-sm text-[#525B70]">Carregando clientes…</p>:
    loadFailed?<button type="button" onClick={()=>void load()} className="rounded-md border px-3 py-2 text-sm">Tentar novamente</button>:
    !rows.length?<p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Nenhum cliente encontrado.</p>:
    <div role="region" aria-label="Tabela de clientes" tabIndex={0} className="overflow-x-auto rounded-md border border-[#E3E6ED] focus-visible:outline-2 focus-visible:outline-[#0073EA]">
      <table className={tableClass}>
        <thead><tr><th scope="col"><span className="sr-only">Ações</span></th><th scope="col">Cliente</th><th scope="col">E-mail principal</th><th scope="col">Projetos</th><th scope="col">Situação</th></tr></thead>
        <tbody>{rows.map(c=><tr key={c.id}>
          <td className={"w-14 border-l-[3px] "+(c.status==="active"?"!border-l-[#00854D]":"!border-l-[#FDAB3D]")}><DirectoryMenu label={"Mais ações para "+c.name}>{close=><>
            <button type="button" className={actionClass} onClick={()=>{close();details(c);}}>Ver detalhes</button>
            <button type="button" className={actionClass} onClick={()=>{close();void openEdit(c);}}>Editar cadastro</button>
            <button type="button" className={actionClass} disabled={changing} onClick={()=>{close();void lifecycle(c,c.status==="active"?"pause":"activate");}}>{c.status==="active"?"Pausar cliente":"Reativar cliente"}</button>
            <button type="button" className={actionClass} disabled={changing} onClick={()=>{close();void lifecycle(c,"archive");}}>Arquivar cliente</button>
            <button type="button" className={actionClass+" text-red-700"} disabled={changing} onClick={()=>{close();void lifecycle(c,"trash");}}>Mover para a lixeira</button>
          </>}</DirectoryMenu></td>
          <td><button type="button" className="inline-flex items-center gap-2 text-left font-semibold hover:underline" onClick={()=>details(c)}><ContactAvatar name={c.name} url={photo(c)}/>{c.name}</button></td>
          <td>{c.contact_email?<a className="break-all text-[#0058B5] hover:underline" href={"mailto:"+c.contact_email}>{c.contact_email}</a>:"—"}</td>
          <td><button type="button" className="min-h-8 px-2 font-semibold text-[#0058B5] underline" aria-label={linked(c.id).length+" projetos de "+c.name} onClick={()=>details(c)}>{linked(c.id).length}</button></td>
          <td><span className={"inline-block rounded px-2 py-1 text-xs font-semibold "+(c.status==="active"?"bg-[#E5F6E9] text-[#166B3F]":"bg-[#FFF1DB] text-[#754C09]")}>{c.status==="active"?"Ativo":"Pausado"}</span></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>
  {current&&<div className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-6"><button type="button" aria-label="Fechar detalhes do cliente" onClick={()=>setSelected(null)} className="absolute inset-0 bg-[#101828]/45"/><section role="dialog" aria-modal="true" aria-labelledby="ui3-client-details-title" className="rv-ds-dialog relative z-10 w-full max-w-[1040px] flex h-[min(92dvh,820px)] flex-col overflow-hidden rounded-2xl border border-[#E3E6ED] bg-white shadow-2xl"><div className="shrink-0 px-5 pt-5 sm:px-7 sm:pt-7"><DialogFocus onClose={()=>setSelected(null)}/><div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5F1FF] text-sm font-bold text-[#0060B9]">{current.cover_image_url&&(current.cover_image_url.startsWith("asset://")?photos[current.cover_image_url.slice(8)]:current.cover_image_url)?<img src={current.cover_image_url.startsWith("asset://")?photos[current.cover_image_url.slice(8)]:current.cover_image_url} alt="" className="h-full w-full object-cover"/>:current.name.charAt(0).toUpperCase()}</div><h2 id="ui3-client-details-title" className="min-w-0 text-lg font-semibold text-[#323647] sm:text-xl">{current.name}</h2></div><button type="button" onClick={()=>setSelected(null)} aria-label="Fechar detalhes do cliente" title="Fechar" className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E3E6ED] text-[#525B70] hover:bg-[#F6F7FB] focus-visible:outline-2 focus-visible:outline-[#0073EA]"><RotevoTablerIcon name="x" size={19}/></button></div><div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[#525B70]">
  <span className="inline-flex items-center gap-1.5"><RotevoTablerIcon name="user" size={16}/>{current.contact_name||"Contato não informado"}</span>
  <span className="inline-flex items-center gap-1.5"><RotevoTablerIcon name="mail" size={16}/>{current.contact_email||"E-mail não informado"}</span>
  <span className="inline-flex items-center gap-1.5"><RotevoTablerIcon name="phone" size={16}/>{current.whatsapp||"WhatsApp não informado"}</span>
  </div><div className="mt-4 flex flex-wrap gap-2"><a href={clientEnvironmentHref(current.slug)} className="inline-flex min-h-10 items-center rounded-lg bg-[#0073EA] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0058B5]">Abrir ambiente do cliente</a><button type="button" onClick={()=>void openEdit(current)} className="rounded-lg border border-[#B8D7F8] px-4 py-2 text-sm font-semibold text-[#0060B9] hover:bg-[#E5F1FF]">Editar cadastro</button></div>
  <nav aria-label="Seções da ficha do cliente" className="mt-4 flex gap-0.5 overflow-x-auto border-b border-[#E3E7F0]">{fichaSections.map(x=><button key={x.id} type="button" aria-pressed={ficha===x.id} onClick={()=>{setFicha(x.id);if(workspaceSections.includes(x.id))setWorkspaceFor(current.id);}} className={"min-h-10 shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-2.5 text-[13px] font-semibold "+(ficha===x.id?"border-[#0073EA] text-[#0060B9]":"border-transparent text-[#586274] hover:text-[#1F2A44]")}>{x.label}</button>)}</nav></div>
  <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4 sm:px-7 sm:pb-7" data-ficha-body>
   {ficha==="dados"&&<div className="space-y-2 text-sm text-[#344054]"><p><span className="text-[#697386]">Situação: </span>{current.status==="active"?"Ativo":"Pausado"}</p><p><span className="text-[#697386]">Projetos vinculados: </span>{linked(current.id).length}</p></div>}
   {needsData&&!ready&&<div role="status" aria-live="polite" className="space-y-3" aria-label="Carregando dados do cliente"><div className="h-4 w-1/3 animate-pulse rounded bg-[#EEF1F7]"/><div className="h-24 animate-pulse rounded-xl bg-[#F3F5FA]"/><div className="h-24 animate-pulse rounded-xl bg-[#F3F5FA]"/></div>}
   {needsData&&ready&&ficha==="onboarding"&&(linked(current.id).length?<AdminOnboardingHub photosBySlug={Object.fromEntries(clients.map(c=>[c.slug,c.cover_image_url?.startsWith("asset://")?photos[c.cover_image_url.slice(8)]??"":c.cover_image_url??""]))} projects={linked(current.id).map(p=>({...p,data:p.data??{},updated_at:p.updated_at??""})) as never} onChanged={(id,data,at)=>onProjectChanged?.(id,data as never,at)}/>:<p className="rounded-md bg-[#F6F7FB] p-3 text-sm text-[#525B70]">Sem projeto vinculado: o onboarding é criado junto com o primeiro projeto do cliente.</p>)}
   {current&&ficha==="perfis"&&<SocialProfilesPanel clientId={current.id}/>}
   {current&&ficha==="planejamento"&&<div className="space-y-3"><p className="text-sm text-[#525B70]">O planejamento estratégico é acessado por link externo. Cadastre ou edite o link abaixo; ele não depende de projeto.</p><PlanningLinkPanel clientId={current.id}/></div>}
   {workspaceFor===current.id&&<div hidden={!workspaceSections.includes(ficha)}><ClientWorkspaceManager key={current.id} section={(workspaceSections.includes(ficha)?ficha:"services") as "services"} hideNav clientId={current.id} clientName={current.name} contactEmail={current.contact_email??""}/></div>}
  </div></section></div>}
 </div>;
}
