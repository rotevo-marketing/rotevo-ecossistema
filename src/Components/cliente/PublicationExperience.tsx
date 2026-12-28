"use client";
import {useEffect,useMemo,useState,type ReactNode} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import DialogFocus from "@/Components/ui/DialogFocus";
import EditorialPreview from "@/Components/cliente/EditorialPreview";
import EditorialDecision from "@/Components/cliente/EditorialDecision";
import type {EditorialItem} from "@/Components/cliente/EditorialCalendar";
import {request} from "@/lib/operations/api";
import {supabase} from "@/lib/supabase";
import {previewSpec,readMedia} from "@/lib/editorial/media";
import {getEditorialChannel} from "@/lib/editorial/channels";

type Item=EditorialItem&{projectId:string;projectTitle:string};
const initials=(name:string)=>name.split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0]?.toUpperCase()).join("")||"R";

/** Miniatura (capa do primeiro slide). Sem mídia, devolve null. Usa a mesma resolução assinada de /api/assets/resolve. */
function useCover(media:unknown){
 const data=useMemo(()=>readMedia(media),[media]);
 const slide=data?(data.slides.find(s=>s.id===data.coverId)??data.slides[0]):undefined;
 const asset=slide?(slide.kind==="video"?slide.poster:slide.kind==="image"?slide.asset:undefined):undefined;
 const [src,setSrc]=useState<string|null>(null);
 useEffect(()=>{let alive=true;if(!asset){Promise.resolve().then(()=>alive&&setSrc(null));return()=>{alive=false;};}
  const id=asset.slice(8);
  request<{links:Record<string,string>}>("/api/assets/resolve","POST",{ids:[id]}).then(r=>alive&&setSrc(r.links?.[id]??null)).catch(()=>alive&&setSrc(null));
  return()=>{alive=false;};},[asset]);
 return {data,src,hasMedia:!!data};
}

/** Componente compacto exibido dentro da atividade: substitui a caixa grande de vídeo. */
export function PublicationCard({item,situation,canAttach,onAttach,onOpen}:{item:Item;situation:string;canAttach:boolean;onAttach?:()=>void;onOpen:()=>void}){
 const spec=previewSpec(item.channel,item.format),ch=getEditorialChannel(item.channel);
 const {src,hasMedia,data}=useCover(item.media);
 const files=data?.slides.length??0;
 if(!hasMedia)return <section aria-label="Publicação" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-[#D5DBE7] px-4 py-3">
  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#F3F6FB] text-[#697386]"><RotevoTablerIcon name="photo" size={18} stroke={1.6}/></span>
  <p className="min-w-0 flex-1 text-xs text-[#586274]">Nenhuma mídia anexada a esta versão.</p>
  {canAttach&&onAttach&&<button type="button" onClick={onAttach} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#D8DCE5] bg-white px-3 text-xs font-semibold text-[#344054] hover:border-[#0073EA]"><RotevoTablerIcon name="paperclip" size={15}/>Anexar mídia</button>}
 </section>;
 return <section aria-label="Publicação" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-[#E3E7F0] bg-white p-3">
  <span className="relative inline-flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#0B142A] text-white">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   {src?<img src={src} alt="" className="h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer"/>:<RotevoTablerIcon name={data?.slides[0]?.kind==="video"?"player-play":"photo"} size={22} stroke={1.6}/>}
   {files>1&&<span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[10px] font-semibold">{files}</span>}
  </span>
  <div className="min-w-0 flex-1 text-xs text-[#525B70]">
   <p className="font-semibold text-[#252B3A]">{spec.label}</p>
   <p className="mt-0.5 truncate">{ch.label}{item.version?" · Versão "+item.version:""}</p>
   <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#EEF3FB] px-2 py-0.5 text-[11px] font-semibold text-[#344054]"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#0073EA]"/>{situation}</p>
  </div>
  <button type="button" onClick={onOpen} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0073EA] px-4 text-xs font-semibold text-white hover:bg-[#0060B9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0073EA]"><RotevoTablerIcon name="eye" size={16}/>Visualizar publicação</button>
 </section>;
}


type SimItem={channel:string;format?:string;title:string;caption?:string;version?:string;media?:unknown};
/** Simulação da publicação reutilizável (detalhes, formulário e Portal). Respeita a proporção e as características de cada formato; nada é publicado a partir dela. */
export function PublicationSimulation({item,profileName,profilePhoto,onExpand,embedded=false}:{item:SimItem;profileName:string;profilePhoto?:string|null;onExpand?:()=>void;embedded?:boolean}){
 const spec=previewSpec(item.channel,item.format),ch=getEditorialChannel(item.channel);
 const [open,setOpen]=useState(false);
 const text=item.caption??"",long=text.length>140;
 const vertical=spec.ratio==="9:16",feed=!vertical&&spec.kind!=="video";
 const width=spec.kind==="video"?"max-w-[600px]":vertical?"max-w-[340px]":"max-w-[460px]";
 const card=<div className={"mx-auto w-full "+width+" rounded-2xl bg-white p-3 shadow-[0_6px_24px_rgba(16,24,40,0.10)]"}>
  <div className="flex items-center gap-2.5 px-1 pb-3">
   <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0073EA] text-xs font-bold text-white">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {profilePhoto?<img src={profilePhoto} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer"/>:initials(profileName)}
   </span>
   <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#252B3A]">{profileName}</p><p className="text-[11px] text-[#697386]">{ch.label}{vertical?" · "+(spec.kind==="story"?"Story":"Reel"):""}</p></div>
   <RotevoTablerIcon name="dots" size={18} stroke={1.6}/>
  </div>
  <EditorialPreview variant="stage" channel={item.channel} format={item.format} title={item.title} caption={item.caption} version={item.version} media={item.media}/>
  {spec.kind!=="story"&&<div className="mt-3 flex items-center gap-4 px-1 text-[#344054]" aria-label="Interações da rede social (ilustrativas)">
   <RotevoTablerIcon name="heart" size={feed?22:20} stroke={1.6}/><RotevoTablerIcon name="message-circle" size={feed?22:20} stroke={1.6}/><RotevoTablerIcon name="send" size={feed?22:20} stroke={1.6}/><span className="flex-1"/><RotevoTablerIcon name="bookmark" size={feed?22:20} stroke={1.6}/>
  </div>}
  {spec.kind==="story"?<p className="mt-3 px-1 text-[11px] text-[#697386]">Story: a legenda não é exibida na publicação.</p>:<>
   <p className="mt-2 px-1 text-sm text-[#252B3A]"><strong className="font-semibold">{profileName}</strong> <span className="whitespace-pre-wrap break-words">{long&&!open?text.slice(0,140)+"…":text||"Sem legenda."}</span></p>
   {long&&<button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} className="mt-1 min-h-6 cursor-pointer px-1 text-[11px] font-semibold text-[#0060B9] underline">{open?"Ver menos":"Ver legenda completa"}</button>}</>}
  <p className="mt-3 border-t border-[#EEF1F7] px-1 pt-2 text-[11px] text-[#697386]">Simulação ilustrativa da Rotevo. Curtidas, comentários, compartilhamentos e salvamentos não são resultados reais e nada é publicado a partir daqui.</p>
 </div>;
 if(embedded)return <div className="bg-[#EEF1F7] p-4 sm:p-6 lg:overflow-y-auto" aria-label="Simulação da publicação">{card}</div>;
 return <section aria-label="Simulação da publicação" className="mt-5 rounded-2xl border border-[#C9D9F0] bg-gradient-to-b from-[#F3F8FF] to-[#E8F0FB] p-4 sm:p-5">
  <header className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-semibold text-[#252B3A]">Simulação da publicação</h4><p className="text-[11px] text-[#586274]">{spec.label} · {ch.label}{item.version?" · Versão "+item.version:""}</p></div>
   {onExpand&&<button type="button" onClick={onExpand} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#B8D7F8] bg-white px-3 text-xs font-semibold text-[#0060B9] hover:border-[#0073EA]"><RotevoTablerIcon name="eye" size={15}/>Ampliar</button>}</header>
  {card}
 </section>;
}

type Row={id:string;content_version:string;decision:"approved"|"changes_requested";comment:string|null;decided_at:string};
/** Histórico real de decisões (todas as versões do conteúdo), lido com as mesmas políticas de acesso da aprovação. */
function useHistory(projectId:string,contentId:string,refresh:number){
 const [rows,setRows]=useState<Row[]>([]);
 useEffect(()=>{let alive=true;
  void (async()=>{const {data}=await supabase.from("editorial_approvals").select("id,content_version,decision,comment,decided_at").eq("project_id",projectId).eq("content_id",contentId).order("decided_at",{ascending:false});if(alive)setRows((data as Row[]|null)??[]);})();
  return()=>{alive=false;};},[projectId,contentId,refresh]);
 return rows;
}

/** Janela dedicada: simulação da publicação (demonstrativa) + revisão real separada. */
export function PublicationViewer({item,situation,clientView,profileName,profilePhoto,conversationInline,onClose,onDecision,onSubmitForApproval}:{
 item:Item;situation:string;clientView:boolean;profileName:string;profilePhoto?:string|null;conversationInline:boolean;onClose:()=>void;
 onDecision:(d:"approved"|"changes_requested")=>void;onSubmitForApproval?:()=>void}){
 const spec=previewSpec(item.channel,item.format),ch=getEditorialChannel(item.channel);
 const [refresh,setRefresh]=useState(0);
 const history=useHistory(item.projectId,item.id,refresh);
 const awaiting=item.status==="awaiting_client";
 return <div className="fixed inset-0 z-[130] flex items-center justify-center p-2 sm:p-5">
  <button type="button" aria-label="Fechar visualização" onClick={onClose} className="absolute inset-0 bg-[#090D1C]/70"/>
  <section role="dialog" aria-modal="true" aria-label={"Visualizar publicação: "+item.title} className="relative z-10 flex h-[min(94dvh,860px)] w-full max-w-[1080px] flex-col overflow-hidden rounded-2xl border border-[#E3E7F0] bg-white shadow-2xl">
   <DialogFocus onClose={onClose}/>
   <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E5E9F1] px-4 py-3 sm:px-6">
    <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#252B3A]">{item.title}</p><p className="mt-0.5 text-[11px] text-[#697386]">{spec.label} · {ch.label}{item.version?" · Versão "+item.version:""}</p></div>
    <button type="button" aria-label="Fechar" onClick={onClose} className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#525B70] hover:bg-[#F3F4F8]"><RotevoTablerIcon name="x" size={18}/></button>
   </header>
   <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)] lg:overflow-hidden">
    <div className="bg-[#EEF1F7] p-4 sm:p-6 lg:overflow-y-auto" aria-label="Simulação da publicação">
     <PublicationSimulation embedded item={item} profileName={profileName} profilePhoto={profilePhoto}/>
    </div>
    <aside className="flex flex-col gap-4 border-t border-[#E5E9F1] p-4 sm:p-6 lg:overflow-y-auto lg:border-l lg:border-t-0" aria-label="Revisão e aprovação">
     <div><h3 className="text-sm font-semibold text-[#252B3A]">Revisão e aprovação</h3>
      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#EEF3FB] px-2.5 py-1 text-xs font-semibold text-[#344054]"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#0073EA]"/>{situation}</p>
      {item.version&&<p className="mt-2 text-xs text-[#586274]">Versão em revisão: {item.version}</p>}</div>
     {clientView&&awaiting&&(conversationInline
      ?<p className="rounded-lg bg-[#F6F7FB] p-3 text-xs text-[#525B70]">Para aprovar ou solicitar ajustes, use o campo de decisão na conversa desta atividade.<button type="button" onClick={onClose} className="mt-2 block min-h-8 cursor-pointer font-semibold text-[#0060B9] underline">Voltar à atividade</button></p>
      :<EditorialDecision key={item.projectId+":"+item.id+":"+(item.version??"")} projectId={item.projectId} item={item} onDecision={d=>{onDecision(d);setRefresh(v=>v+1);}}/>)}
     {clientView&&!awaiting&&history.length===0&&<p className="text-xs text-[#586274]">Esta versão ainda não foi disponibilizada para a sua aprovação.</p>}
     {!clientView&&awaiting&&<p className="rounded-lg bg-[#F6F7FB] p-3 text-xs text-[#525B70]">Versão disponibilizada ao cliente. Aguardando decisão; ela aparece aqui com os comentários.</p>}
     {!clientView&&!awaiting&&onSubmitForApproval&&["review","changes_requested","production","recording"].includes(item.status)&&<button type="button" onClick={onSubmitForApproval} className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg bg-[#0073EA] px-4 text-xs font-semibold text-white hover:bg-[#0060B9]">Disponibilizar para aprovação do cliente</button>}
     <div><h4 className="text-xs font-semibold uppercase tracking-wide text-[#697386]">Histórico e comentários de revisão</h4>
      {history.length===0?<p className="mt-2 text-xs text-[#586274]">Ainda não há decisões registradas para este conteúdo.</p>
       :<ol className="mt-2 space-y-2">{history.map(r=><li key={r.id??r.content_version+r.decided_at} className="rounded-lg border border-[#E3E7F0] p-3 text-xs">
         <p className="font-semibold text-[#252B3A]">{r.decision==="approved"?"Versão aprovada":"Ajustes solicitados"}{r.content_version?" · versão "+r.content_version:""}</p>
         <p className="mt-0.5 text-[#697386]">{new Date(r.decided_at).toLocaleString("pt-BR")}</p>
         {r.comment&&<p className="mt-1 whitespace-pre-wrap text-[#525B70]">{r.comment}</p>}</li>)}</ol>}
     </div>
     {conversationInline&&<button type="button" onClick={onClose} className="mt-auto inline-flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#D8DCE5] px-3 text-xs font-semibold text-[#344054] hover:border-[#0073EA]"><RotevoTablerIcon name="message-circle" size={15}/>Abrir a conversa da atividade</button>}
    </aside>
   </div>
  </section>
 </div>;
}
export type {ReactNode};
