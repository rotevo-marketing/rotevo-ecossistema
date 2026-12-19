"use client";
import {useState} from "react";
import {uploadMedia} from "@/lib/media/clientUpload";
import {supabase} from "@/lib/supabase";
import {MEDIA_LIMITS,readMedia,type EditorialMedia,type MediaSlide} from "@/lib/editorial/media";
import {readLibrary,useAsset,type LibraryAsset} from "@/lib/editorial/assetLibrary";
import {externalLink,externalLinkLabel,formatTier} from "@/lib/media/policy";

/** Anexa ativos privados (mesmo armazenamento e mesma autorizacao do restante da plataforma) ao item editorial. */
export default function EditorialMediaEditor({projectId,format,value,onChange,disabled=false}:{projectId:string;format?:string;value:unknown;onChange:(media:EditorialMedia|undefined)=>void;disabled?:boolean}){
 const heavy=formatTier(format)==="heavy";
 const accept=heavy?"image/png,image/jpeg,image/webp":"image/png,image/jpeg,image/webp,video/mp4,video/webm";
 const [link,setLink]=useState("");
 const addLink=()=>{const url=externalLink(link.trim());if(!url){setError("Use um link https do Google Drive ou do YouTube.");return;}if(media.slides.length>=MEDIA_LIMITS.slides){setError("Limite de "+MEDIA_LIMITS.slides+" itens por conteúdo.");return;}setError("");commit([...media.slides,{id:"l"+Date.now().toString(36),kind:"link",url,title:"Material em "+externalLinkLabel(url)}]);setLink("");};
 const media=readMedia(value)??{slides:[]};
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
      <button type="button" disabled={disabled||media.coverId===s.id} onClick={()=>commit(media.slides,s.id)} className="min-h-8 cursor-pointer rounded border border-[#E3E7F0] px-2 disabled:opacity-40">Definir capa</button>
      <button type="button" disabled={disabled} onClick={()=>commit(media.slides.filter(x=>x.id!==s.id))} aria-label={"Remover item "+(i+1)} className="min-h-8 cursor-pointer rounded border border-[#E3E7F0] px-2 text-[#A83E3E]">Remover</button>
     </span></div>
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
