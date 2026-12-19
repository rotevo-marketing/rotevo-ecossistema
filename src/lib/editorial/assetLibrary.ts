// Biblioteca de ativos reutilizaveis do projeto: o mesmo arquivo privado (asset://) pode ser usado em varios conteudos
// do MESMO projeto, sem copia. Reutilizacao entre projetos/clientes nao existe (isolamento): exigiria copia autorizada.
import {MEDIA_LIMITS,type EditorialMedia,type MediaSlide} from "./media.ts";
export type LibraryAsset={id:string;name:string;mime:string;size:number;createdAt:string};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const LIBRARY_MIME=["image/png","image/jpeg","image/webp","video/mp4","video/webm"] as const;
/** Sanitiza a resposta da API (nunca confia no formato): descarta o que nao for arquivo de midia valido. */
export function readLibrary(raw:unknown):LibraryAsset[]{
 if(!Array.isArray(raw))return [];
 return raw.flatMap(r=>{
  if(!r||typeof r!=="object")return [];const o=r as Record<string,unknown>;
  if(typeof o.id!=="string"||!UUID.test(o.id)||typeof o.mime!=="string"||!(LIBRARY_MIME as readonly string[]).includes(o.mime)||typeof o.size!=="number"||!(o.size>0))return [];
  return [{id:o.id,name:typeof o.name==="string"?o.name.slice(0,180):"arquivo",mime:o.mime,size:o.size,createdAt:typeof o.createdAt==="string"?o.createdAt:""}];
 });
}
/** Quantos conteudos (nao excluidos) ja usam cada ativo, para a biblioteca mostrar reutilizacao. */
export function assetUsage(items:{media?:EditorialMedia;deletedAt?:string}[]):Map<string,number>{
 const m=new Map<string,number>();
 for(const it of items){if(it.deletedAt||!it.media)continue;
  for(const id of new Set(it.media.slides.flatMap(s=>[s.asset,s.poster]).filter((a):a is string=>!!a).map(a=>a.slice(8))))m.set(id,(m.get(id)??0)+1);}
 return m;
}
export type UseResult={ok:true;media:EditorialMedia}|{ok:false;reason:string};
/** Acrescenta o ativo ao conteudo. Recusa duplicata no mesmo conteudo, excesso de itens e video em formato pesado. */
export function useAsset(media:EditorialMedia,asset:LibraryAsset,heavy:boolean,newId:()=>string):UseResult{
 const ref="asset://"+asset.id;
 if(media.slides.some(s=>s.asset===ref))return {ok:false,reason:"Este arquivo já está neste conteúdo."};
 if(media.slides.length>=MEDIA_LIMITS.slides)return {ok:false,reason:"Limite de "+MEDIA_LIMITS.slides+" itens por conteúdo."};
 const video=asset.mime.startsWith("video/");
 if(video&&heavy)return {ok:false,reason:"Vídeos longos não são armazenados: use um link do Google Drive ou do YouTube."};
 const slide:MediaSlide={id:newId(),kind:video?"video":"image",asset:ref};
 return {ok:true,media:{...media,slides:[...media.slides,slide]}};
}
