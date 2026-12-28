"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {request} from "@/lib/operations/api";
import {mediaAssetIds,previewSpec,readMedia,type EditorialMedia} from "@/lib/editorial/media";
import {externalLinkLabel} from "@/lib/media/policy";

type Props={channel?:string;format?:string;title:string;caption?:string;version?:string;media?:unknown;variant?:"detail"|"feed"|"stage"};
const kindLabel:Record<string,string>={static:"Publicação estática",carousel:"Carrossel",reel:"Reel",story:"Story",video:"Vídeo",other:"Prévia"};

/**
 * Simulacao visual do item editorial na identidade Rotevo. Nao e uma copia de nenhuma rede,
 * nao publica nada e nao grava datas, versao ou decisao: a aprovacao continua no motor existente
 * (painel de decisao ao lado, na mesma versao exibida).
 */
export default function EditorialPreview({channel,format,title,caption,version,media,variant="detail"}:Props){
 const spec=useMemo(()=>previewSpec(channel,format),[channel,format]);
 const data:EditorialMedia|undefined=useMemo(()=>readMedia(media),[media]);
 const ids=useMemo(()=>mediaAssetIds(data),[data]);
 const [links,setLinks]=useState<Record<string,string>>({});
 const [state,setState]=useState<"idle"|"loading"|"error">("idle");
 const [index,setIndex]=useState(0);
 const [playing,setPlaying]=useState<string|null>(null);
 const [safe,setSafe]=useState(false);
 const [expanded,setExpanded]=useState(false);
 const touch=useRef<number|null>(null);
 const key=ids.join(",");
 useEffect(()=>{
  setIndex(0);setPlaying(null);
  if(!ids.length){setLinks({});setState("idle");return;}
  let alive=true;setState("loading");
  request<{links:Record<string,string>}>("/api/assets/resolve","POST",{ids}).then(r=>{if(alive){setLinks(r.links??{});setState("idle");}}).catch(()=>{if(alive){setLinks({});setState("error");}});
  return()=>{alive=false;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key]);
 const slides=data?.slides??[];
 const multi=slides.length>1&&(spec.kind==="carousel"||spec.kind==="story"||spec.kind==="other");
 const total=slides.length;
 const go=useCallback((delta:number)=>{setPlaying(null);setIndex(i=>Math.min(Math.max(i+delta,0),Math.max(total-1,0)));},[total]);
 const current=slides[index];
 const url=(asset?:string)=>asset?links[asset.slice(8)]:undefined;
 const near=(i:number)=>Math.abs(i-index)<=1; // so o slide aberto e o adjacente sao carregados
 const text=caption??"";
 const long=text.length>180;
 const stage=variant==="stage";
 return <section aria-label={"Prévia: "+kindLabel[spec.kind]} data-editorial-preview={spec.kind} className={stage?"rv-editorial-preview":"rv-editorial-preview mt-5 rounded-xl border border-[#B8D7F8] bg-[#F3F6FB] p-4 "+(variant==="feed"?"max-w-[320px]":"")}>
  {!stage&&<header className="flex flex-wrap items-center justify-between gap-2">
   <p className="inline-flex items-center gap-2 text-xs font-semibold text-[#0060B9]"><RotevoTablerIcon name="photo" size={16} stroke={1.7}/>Prévia · {spec.label}{channel?" · "+channel:""}</p>
   {version&&<span className="rounded-md bg-[#E5F1FF] px-2 py-0.5 text-[11px] font-semibold text-[#0060B9]">Versão {version}</span>}
  </header>}
  {!stage&&<p className="mt-1 text-[11px] text-[#586274]">Simulação de apresentação. A aparência final pode variar em cada rede; nada é publicado a partir daqui.</p>}
  <div className={"mx-auto w-full "+(stage?"":"mt-3 ")+(stage&&spec.kind==="video"?"max-w-[560px]":stage&&spec.ratio==="9:16"?"max-w-[300px]":"max-w-[360px]")}>
   <div className={"relative overflow-hidden rounded-xl border "+(total?"border-[#C9D5E8] bg-[#0B142A]":"border-dashed border-[#C9D5E8] bg-[#F3F6FB]")} style={{aspectRatio:spec.css}} role="group" aria-roledescription={multi?"carrossel":undefined} aria-label={title}
    tabIndex={multi?0:undefined}
    onKeyDown={e=>{if(!multi)return;if(e.key==="ArrowRight"){e.preventDefault();go(1);}else if(e.key==="ArrowLeft"){e.preventDefault();go(-1);}}}
    onTouchStart={e=>{touch.current=e.touches[0]?.clientX??null;}}
    onTouchEnd={e=>{if(!multi||touch.current===null)return;const dx=(e.changedTouches[0]?.clientX??touch.current)-touch.current;touch.current=null;if(Math.abs(dx)>40)go(dx<0?1:-1);}}>
    {!total&&<div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-[#586274]"><RotevoTablerIcon name={spec.kind==="reel"||spec.kind==="story"||spec.kind==="video"?"movie":"photo"} size={28} stroke={1.5}/><p className="font-semibold text-[#344054]">{state==="loading"?"Carregando mídia…":"Nenhuma mídia anexada"}</p>{state!=="loading"&&<p className="max-w-[220px]">Anexe imagem ou vídeo na seção Publicação para ver a prévia.</p>}</div>}
    {slides.map((slide,i)=>i!==index?null:<div key={slide.id} className="absolute inset-0" aria-roledescription={multi?"slide":undefined} aria-label={multi?"Slide "+(i+1)+" de "+total:undefined}>
     {slide.kind==="link"&&slide.url&&<div className="flex h-full flex-col items-center justify-center gap-3 bg-[#0B142A] p-5 text-center text-white">
      <RotevoTablerIcon name="link" size={32} stroke={1.6}/>
      <p className="text-sm font-semibold">{slide.title||"Material em "+externalLinkLabel(slide.url)}</p>
      <p className="text-[11px] text-[#C7D2E6]">O arquivo fica em {externalLinkLabel(slide.url)} e não é copiado para a Rotevo. Aprovação, comentários e ajustes continuam aqui, nesta versão.</p>
      <a href={slide.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="inline-flex min-h-10 items-center rounded-lg bg-[#0073EA] px-4 text-xs font-semibold text-white hover:bg-[#0060B9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7DB8FF]">Abrir material<span className="sr-only"> (abre em nova aba)</span></a>
     </div>}
     {slide.kind==="image"&&near(i)&&(url(slide.asset)?/* eslint-disable-next-line @next/next/no-img-element */<img src={url(slide.asset)} alt={slide.alt??("Arte "+(i+1)+" de "+title)} className="h-full w-full object-cover" loading="lazy" decoding="async" referrerPolicy="no-referrer"/>:<div className="flex h-full items-center justify-center text-xs text-[#C7D2E6]">{state==="error"?"Mídia indisponível.":"Carregando…"}</div>)}
     {slide.kind==="video"&&(playing===slide.id&&url(slide.asset)
      ?<video src={url(slide.asset)} poster={url(slide.poster)} controls autoPlay playsInline preload="metadata" aria-label={slide.alt??("Vídeo de "+title)} className="h-full w-full bg-black object-contain"/>
      :<button type="button" onClick={()=>setPlaying(slide.id)} aria-label={"Reproduzir vídeo: "+(slide.alt??title)} className="group relative flex h-full w-full cursor-pointer items-center justify-center bg-[#0B142A] focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#7DB8FF]">
        {url(slide.poster)&&/* eslint-disable-next-line @next/next/no-img-element */<img src={url(slide.poster)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" loading="lazy" referrerPolicy="no-referrer"/>}
        <span className="relative inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#0073EA] text-white shadow-lg group-hover:bg-[#0060B9]"><RotevoTablerIcon name="player-play" size={26} stroke={1.8}/></span>
       </button>)}
    </div>)}
    {spec.safeZone&&safe&&<div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[14%] border-b border-dashed border-[#7DB8FF] bg-[#0073EA]/20"><span className="absolute bottom-0.5 left-2 text-[10px] font-semibold text-white">Zona reservada</span></div>}
    {spec.safeZone&&safe&&<div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[20%] border-t border-dashed border-[#7DB8FF] bg-[#0073EA]/20"/>}
    {multi&&<>
     <button type="button" aria-label="Slide anterior" disabled={index===0} onClick={()=>go(-1)} className="absolute left-1.5 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#0B142A] disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#0073EA]"><RotevoTablerIcon name="chevron-left" size={20}/></button>
     <button type="button" aria-label="Próximo slide" disabled={index>=total-1} onClick={()=>go(1)} className="absolute right-1.5 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#0B142A] disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#0073EA]"><RotevoTablerIcon name="chevron-right" size={20}/></button>
    </>}
   </div>
   {multi&&<div className="mt-2 flex items-center justify-center gap-1.5" role="group" aria-label="Posição no carrossel">
    {slides.map((s,i)=><button key={s.id} type="button" aria-label={"Ir para o slide "+(i+1)} aria-current={i===index} onClick={()=>{setPlaying(null);setIndex(i);}} className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#0073EA]"><span aria-hidden="true" className={"block h-2.5 w-2.5 rounded-full "+(i===index?"bg-[#0073EA]":"bg-[#B8C4D9]")}/></button>)}
    <span className="ml-2 text-[11px] text-[#586274]" aria-live="polite">{index+1}/{total}</span>
   </div>}
   {spec.safeZone&&<label className="mt-2 flex min-h-6 cursor-pointer items-center justify-center gap-2 text-[11px] text-[#344054]"><input type="checkbox" checked={safe} onChange={e=>setSafe(e.target.checked)} className="h-4 w-4 accent-[#0073EA]"/>Mostrar zona segura</label>}
   {!stage&&<div className="mt-3 rounded-lg bg-white p-3 text-xs text-[#344054]">
    <p className="font-semibold">{title}</p>
    <p className="mt-1 whitespace-pre-wrap break-words">{long&&!expanded?text.slice(0,180)+"…":text||"Sem legenda."}</p>
    {long&&<button type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} className="mt-1 min-h-6 cursor-pointer text-[11px] font-semibold text-[#0060B9] underline">{expanded?"Ver menos":"Ver legenda completa"}</button>}
    {data?.transcript&&<details className="mt-2"><summary className="min-h-6 cursor-pointer text-[11px] font-semibold text-[#0060B9]">Transcrição</summary><p className="mt-1 whitespace-pre-wrap break-words text-[#344054]">{data.transcript}</p></details>}
    {current?.alt&&<p className="mt-2 text-[11px] text-[#586274]">Texto alternativo: {current.alt}</p>}
   </div>}
  </div>
 </section>;
}
