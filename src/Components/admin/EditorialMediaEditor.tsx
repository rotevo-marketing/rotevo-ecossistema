"use client";
import {useEffect,useRef,useState} from "react";
import {request} from "@/lib/operations/api";
import {uploadMedia} from "@/lib/media/clientUpload";
import {supabase} from "@/lib/supabase";
import {MEDIA_LIMITS,previewSpec,readMedia,type EditorialMedia,type MediaSlide} from "@/lib/editorial/media";
import {readLibrary,useAsset,type LibraryAsset} from "@/lib/editorial/assetLibrary";
import {externalLink,externalLinkLabel,formatTier} from "@/lib/media/policy";

/** Anexa ativos privados (mesmo armazenamento e mesma autorizacao do restante da plataforma) ao item editorial. */
const COVER_TYPES="image/png,image/jpeg,image/webp";
/** Capa do vídeo: enviar imagem, usar um quadro do próprio vídeo, visualizar e substituir. Só aparece em formatos de vídeo (Reels, Stories, vídeo). */
function VideoCover({slide,projectId,ratio,disabled,onPoster}:{slide:MediaSlide;projectId:string;ratio:string;disabled:boolean;onPoster:(asset?:string)=>void}){
 const ids=[slide.asset,slide.poster].filter((a):a is string=>!!a).map(a=>a.slice(8));
 const key=ids.join(",");
 const [links,setLinks]=useState<Record<string,string>>({});
 const [frame,setFrame]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[note,setNote]=useState("");
 const video=useRef<HTMLVideoElement>(null);
 useEffect(()=>{if(!ids.length)return;let alive=true;request<{links:Record<string,string>}>("/api/assets/resolve","POST",{ids}).then(r=>{if(alive)setLinks(r.links??{});}).catch(()=>{});return()=>{alive=false;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key]);
 const [rw,rh]=ratio.split(":").map(Number);
 const fits=(w:number,h:number)=>!!w&&!!h&&Math.abs(w/h-rw/rh)/(rw/rh)<=0.06;
 async function send(blob:Blob,name:string){
  const token=(await supabase.auth.getSession()).data.session?.access_token;if(!token)throw Error("Sessão expirada. Entre novamente.");
  const data=await uploadMedia(new File([blob],name,{type:blob.type}),{purpose:"planning",projectId},token);
  onPoster("asset://"+data.id);
 }
 async function pick(file:File|undefined){
  if(!file)return;setBusy(true);setMsg("");
  try{
   const url=URL.createObjectURL(file);
   const size=await new Promise<{w:number;h:number}>((ok,fail)=>{const img=new Image();img.onload=()=>ok({w:img.naturalWidth,h:img.naturalHeight});img.onerror=()=>fail(Error("Imagem inválida."));img.src=url;}).finally(()=>URL.revokeObjectURL(url));
   if(!fits(size.w,size.h)){setMsg("A capa tem proporção "+size.w+"×"+size.h+" e este formato usa "+ratio+". Envie uma imagem "+ratio+".");return;}
   await send(file,file.name);
  }catch(e){setMsg(e instanceof Error?e.message:"Não foi possível enviar a capa.");}finally{setBusy(false);}
 }
 async function capture(){
  const v=video.current;if(!v||!v.videoWidth)return;setBusy(true);setMsg("");
  try{
   if(!fits(v.videoWidth,v.videoHeight)){setMsg("O vídeo tem proporção "+v.videoWidth+"×"+v.videoHeight+" e este formato usa "+ratio+". Envie uma capa personalizada em "+ratio+".");return;}
   const canvas=document.createElement("canvas");canvas.width=v.videoWidth;canvas.height=v.videoHeight;
   canvas.getContext("2d")?.drawImage(v,0,0);
   const blob=await new Promise<Blob|null>(ok=>{try{canvas.toBlob(ok,"image/jpeg",0.9);}catch{ok(null);}});
   if(!blob){setMsg("Não foi possível capturar este quadro no navegador. Envie uma capa personalizada.");return;}
   await send(blob,"capa-quadro.jpg");setFrame(false);
  }catch(e){setMsg(e instanceof Error?e.message:"Não foi possível usar este quadro.");}finally{setBusy(false);}
 }
 const poster=slide.poster?links[slide.poster.slice(8)]:undefined;
 return <div className="mt-2 rounded-lg border border-dashed border-[#B8D7F8] bg-[#F7FAFF] p-2" aria-label="Capa do vídeo">
  <p className="font-semibold">Capa do vídeo <span className="font-normal text-[#586274]">· proporção {ratio}</span></p>
  <div className="mt-2 flex flex-wrap items-center gap-3">
   <span className="inline-flex h-20 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#0B142A] text-[10px] text-[#C7D2E6]" style={{aspectRatio:rw+" / "+rh,width:rw>rh?"7rem":"3.5rem",height:"auto"}}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {poster?<img src={poster} alt="Capa selecionada" className="h-full w-full object-cover" referrerPolicy="no-referrer"/>:<span className="p-1 text-center">{slide.poster?"Carregando…":"Sem capa"}</span>}
   </span>
   <div className="flex flex-wrap gap-2">
    <label className="inline-flex min-h-8 cursor-pointer items-center rounded border border-[#B8D7F8] bg-white px-2 font-semibold text-[#0060B9] focus-within:ring-2 focus-within:ring-[#0073EA]">{slide.poster?"Substituir capa":"Enviar capa"}
     <input type="file" accept={COVER_TYPES} disabled={busy||disabled} className="sr-only" aria-label="Enviar capa personalizada do vídeo" onChange={e=>{const input=e.currentTarget;void pick(input.files?.[0]).finally(()=>{input.value="";});}}/></label>
    <button type="button" disabled={busy||disabled||!links[slide.asset?.slice(8)??""]} onClick={()=>{setFrame(v=>!v);setMsg("");}} className="min-h-8 cursor-pointer rounded border border-[#B8D7F8] bg-white px-2 font-semibold text-[#0060B9] disabled:opacity-40">{frame?"Fechar seleção de quadro":"Usar um quadro do vídeo"}</button>
    {slide.poster&&<button type="button" disabled={busy||disabled} onClick={()=>{onPoster(undefined);setMsg("");}} className="min-h-8 cursor-pointer rounded border border-[#E3E7F0] bg-white px-2 text-[#A83E3E]">Remover capa</button>}
   </div>
  </div>
  {frame&&links[slide.asset?.slice(8)??""]&&<div className="mt-2">
   {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
   <video ref={video} src={links[slide.asset?.slice(8)??""]} crossOrigin="anonymous" controls playsInline preload="auto" onError={()=>setMsg("Não foi possível carregar o vídeo para escolher um quadro. Envie uma capa personalizada.")} onLoadedMetadata={e=>{const v=e.currentTarget;setNote(fits(v.videoWidth,v.videoHeight)?"":"Atenção: o vídeo tem proporção "+v.videoWidth+"×"+v.videoHeight+" e este formato usa "+ratio+".");}} className="max-h-72 w-full rounded-md bg-black object-contain"/>
   {note&&<p className="mt-1 text-[11px] text-[#8A4B00]">{note}</p>}
   <p className="mt-1 text-[11px] text-[#586274]">Pause no quadro desejado e use o botão abaixo.</p>
   <button type="button" disabled={busy||disabled} onClick={()=>void capture()} className="mt-1 min-h-8 cursor-pointer rounded bg-[#0073EA] px-3 font-semibold text-white disabled:opacity-40">{busy?"Salvando capa…":"Usar este quadro como capa"}</button>
  </div>}
  {msg&&<p role="alert" className="mt-2 text-[#A83E3E]">{msg}</p>}
  <p className="mt-1 text-[11px] text-[#586274]">A capa, o vídeo e a legenda pertencem à mesma versão enviada para aprovação. Depois da decisão do cliente, altere-os em uma nova versão.</p>
 </div>;
}

export default function EditorialMediaEditor({projectId,format,channel,value,onChange,disabled=false}:{projectId:string;format?:string;channel?:string;value:unknown;onChange:(media:EditorialMedia|undefined)=>void;disabled?:boolean}){
 const heavy=formatTier(format)==="heavy";
 const accept=heavy?"image/png,image/jpeg,image/webp":"image/png,image/jpeg,image/webp,video/mp4,video/webm";
 const [link,setLink]=useState("");
 const addLink=()=>{const url=externalLink(link.trim());if(!url){setError("Use um link https do Google Drive ou do YouTube.");return;}if(media.slides.length>=MEDIA_LIMITS.slides){setError("Limite de "+MEDIA_LIMITS.slides+" itens por conteúdo.");return;}setError("");commit([...media.slides,{id:"l"+Date.now().toString(36),kind:"link",url,title:"Material em "+externalLinkLabel(url)}]);setLink("");};
 const media=readMedia(value)??{slides:[]};
 const spec=previewSpec(channel,format),videoFormat=spec.kind==="reel"||spec.kind==="story"||spec.kind==="video";
 const [library,setLibrary]=useState<LibraryAsset[]|null>(null);
 async function openLibrary(){
  setError("");try{const token=(await supabase.auth.getSession()).data.session?.access_token;if(!token)throw Error("Sessão expirada. Entre novamente.");
   const res=await fetch("/api/assets/library?projectId="+encodeURIComponent(projectId),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(!res.ok)throw Error("Não foi possível carregar a biblioteca do projeto.");setLibrary(readLibrary((await res.json()).assets));
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível carregar a biblioteca.");}
 }
 function reuse(asset:LibraryAsset){const r=useAsset(media,asset,heavy,()=>"s"+Date.now().toString(36)+media.slides.length);if(!r.ok){setError(r.reason);return;}setError("");commit(r.media.slides);}
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const commit=(slides:MediaSlide[],coverId=media.coverId,transcript=media.transcript)=>{
  const cover=slides.some(s=>s.id===coverId)?coverId:undefined;
  onChange(slides.length?{slides,...(cover?{coverId:cover}:{}),...(transcript?{transcript}:{})}:undefined);
 };
 async function upload(files:FileList|null){
  if(!files?.length)return;setBusy(true);setError("");
  try{
   const session=await supabase.auth.getSession();const token=session.data.session?.access_token;if(!token)throw Error("Sessão expirada. Entre novamente.");
   const next=[...media.slides];
   for(const file of Array.from(files)){
    if(next.length>=MEDIA_LIMITS.slides)throw Error("Limite de "+MEDIA_LIMITS.slides+" itens por conteúdo.");
    const data=await uploadMedia(file,{purpose:"planning",projectId},token);
    next.push({id:"s"+Date.now().toString(36)+next.length,kind:file.type.startsWith("video/")?"video":"image",asset:"asset://"+data.id});
   }
   commit(next);
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível enviar o arquivo.");}
  finally{setBusy(false);}
 }
 const move=(i:number,d:number)=>{const j=i+d;if(j<0||j>=media.slides.length)return;const s=[...media.slides];[s[i],s[j]]=[s[j],s[i]];commit(s);};
 return <div className="text-xs">
  <p className="text-[11px] text-[#586274]">{heavy?"Vídeos longos, gravações brutas e arquivos pesados não são copiados para a Rotevo: use um link do Google Drive ou do YouTube. Você pode anexar a capa como imagem.":"Artes, carrosséis e vídeos curtos (Reels, Shorts, Stories) ficam no armazenamento privado, dentro dos limites configurados. Vídeos longos e arquivos pesados: use um link do Google Drive ou do YouTube."} A ordem abaixo é a ordem de exibição.</p>
  <ol className="mt-2 space-y-2">
   {media.slides.map((s,i)=><li key={s.id} className="rounded-lg border border-[#E3E7F0] bg-white p-2">
    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{i+1}. {s.kind==="video"?"Vídeo":s.kind==="link"?"Link externo":"Imagem"}</span>{s.kind==="link"&&<span className="min-w-0 truncate text-[11px] text-[#586274]">{s.url}</span>}
     {media.coverId===s.id&&<span className="rounded bg-[#E5F1FF] px-1.5 py-0.5 text-[11px] font-semibold text-[#0060B9]">Capa</span>}
     <span className="ml-auto flex gap-1">
      <button type="button" disabled={disabled||i===0} onClick={()=>move(i,-1)} aria-label={"Mover item "+(i+1)+" para antes"} className="min-h-8 min-w-8 cursor-pointer rounded border border-[#E3E7F0] disabled:opacity-40">↑</button>
      <button type="button" disabled={disabled||i===media.slides.length-1} onClick={()=>move(i,1)} aria-label={"Mover item "+(i+1)+" para depois"} className="min-h-8 min-w-8 cursor-pointer rounded border border-[#E3E7F0] disabled:opacity-40">↓</button>
      <button type="button" disabled={disabled||media.coverId===s.id} onClick={()=>commit(media.slides,s.id)} className="min-h-8 cursor-pointer rounded border border-[#E3E7F0] px-2 disabled:opacity-40">{s.kind==="image"?"Definir como miniatura":"Definir capa"}</button>
      <button type="button" disabled={disabled} onClick={()=>commit(media.slides.filter(x=>x.id!==s.id))} aria-label={"Remover item "+(i+1)} className="min-h-8 cursor-pointer rounded border border-[#E3E7F0] px-2 text-[#A83E3E]">Remover</button>
     </span></div>
    {videoFormat&&s.kind==="video"&&s.asset&&<VideoCover slide={s} projectId={projectId} ratio={spec.ratio} disabled={disabled} onPoster={poster=>commit(media.slides.map(x=>x.id===s.id?{...x,poster}:x))}/>}
    <label className="mt-2 block">Texto alternativo<input value={s.alt??""} maxLength={MEDIA_LIMITS.alt} disabled={disabled} onChange={e=>commit(media.slides.map(x=>x.id===s.id?{...x,alt:e.target.value||undefined}:x))} className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm"/></label>
   </li>)}
  </ol>
  <div className="mt-3 flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1">Link do Google Drive ou YouTube<input type="url" inputMode="url" value={link} disabled={disabled} maxLength={2048} onChange={e=>setLink(e.target.value)} placeholder="https://drive.google.com/…" className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm"/></label><button type="button" disabled={disabled||!link.trim()} onClick={addLink} className="min-h-9 cursor-pointer rounded-lg border border-[#B8D7F8] bg-white px-3 text-xs font-semibold text-[#0060B9] disabled:opacity-50">Adicionar link</button></div>
  <label className="mt-3 inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-[#B8D7F8] bg-white px-3 text-xs font-semibold text-[#0060B9] focus-within:ring-2 focus-within:ring-[#0073EA]">{busy?"Enviando…":"Anexar imagem ou vídeo"}
   <input type="file" multiple accept={accept} disabled={busy||disabled||media.slides.length>=MEDIA_LIMITS.slides} className="sr-only" aria-label="Anexar imagem ou vídeo ao conteúdo" onChange={e=>{const input=e.currentTarget;void upload(input.files).finally(()=>{input.value="";});}}/></label>
  <details className="mt-3" onToggle={e=>{if((e.currentTarget as HTMLDetailsElement).open&&library===null)void openLibrary();}}>
   <summary className="min-h-9 cursor-pointer rounded-lg px-2 py-2 font-semibold text-[#0060B9] hover:bg-[#E5F1FF]">Reutilizar da biblioteca do projeto</summary>
   {library===null?<p role="status" className="p-2">Carregando…</p>:library.length===0?<p className="p-2">Nenhum arquivo enviado neste projeto ainda.</p>:
    <ul className="mt-1 max-h-56 space-y-1 overflow-y-auto" aria-label="Arquivos do projeto">{library.map(a=>{const used=media.slides.some(s=>s.asset==="asset://"+a.id);return <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E3E7F0] bg-white p-2">
     <span className="min-w-0 flex-1 truncate">{a.name}</span><span className="text-[11px] text-[#586274]">{a.mime.startsWith("video/")?"Vídeo":"Imagem"} · {(a.size/1048576).toFixed(1).replace(".",",")} MB</span>
     <button type="button" disabled={disabled||used||media.slides.length>=MEDIA_LIMITS.slides} onClick={()=>reuse(a)} aria-label={"Usar "+a.name+" neste conteúdo"} className="min-h-8 cursor-pointer rounded border border-[#B8D7F8] px-2 font-semibold text-[#0060B9] disabled:opacity-40">{used?"Já usado":"Usar"}</button></li>;})}</ul>}
  </details>
  {media.slides.some(s=>s.kind==="video"||s.kind==="link")&&<label className="mt-3 block">Transcrição ou legenda do vídeo (opcional)<textarea rows={3} maxLength={MEDIA_LIMITS.transcript} disabled={disabled} value={media.transcript??""} onChange={e=>commit(media.slides,media.coverId,e.target.value||undefined)} className="mt-1 block w-full rounded-lg border px-3 py-2 text-sm"/></label>}
  {error&&<p role="alert" className="mt-2 text-[#A83E3E]">{error}</p>}
 </div>;
}
