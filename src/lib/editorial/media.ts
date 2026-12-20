// Manifesto de midia de um item editorial. Reutiliza o item e a versao existentes:
// nada aqui cria fluxo, aprovacao ou data propria. Os arquivos ficam no armazenamento
// privado ja usado pela plataforma e sao referenciados por asset://<uuid>; as URLs
// assinadas sao emitidas sob demanda por /api/assets/resolve (autorizacao por projeto/cliente).
import {externalLink} from "../media/policy.ts";
export type MediaKind="image"|"video"|"link";
/** image/video: arquivo leve no armazenamento privado (asset). link: referencia externa (Drive/YouTube), nunca copiada. */
export type MediaSlide={id:string;kind:MediaKind;asset?:string;url?:string;title?:string;alt?:string;poster?:string};
export type EditorialMedia={slides:MediaSlide[];coverId?:string;transcript?:string};
export const MEDIA_LIMITS={slides:10,alt:300,transcript:4000,id:40} as const;
const ASSET=/^asset:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLIDE_ID=/^[A-Za-z0-9_-]{1,40}$/;
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);

/** Validacao estrita (gravacao). Retorna null quando o manifesto e invalido. */
export function validateMedia(value:unknown):EditorialMedia|undefined|null{
 if(value===undefined||value===null)return undefined;
 if(!isObject(value)||!Array.isArray(value.slides)||value.slides.length>MEDIA_LIMITS.slides)return null;
 const ids=new Set<string>(),slides:MediaSlide[]=[];
 for(const raw of value.slides){
  if(!isObject(raw)||typeof raw.id!=="string"||!SLIDE_ID.test(raw.id)||ids.has(raw.id))return null;
  if(raw.kind!=="image"&&raw.kind!=="video"&&raw.kind!=="link")return null;
  if(raw.kind==="link"){
   const url=externalLink(raw.url);if(!url||raw.asset!==undefined||raw.poster!==undefined)return null;
   if(raw.title!==undefined&&(typeof raw.title!=="string"||raw.title.length>MEDIA_LIMITS.alt))return null;
   if(raw.alt!==undefined&&(typeof raw.alt!=="string"||raw.alt.length>MEDIA_LIMITS.alt))return null;
   ids.add(raw.id);slides.push({id:raw.id,kind:"link",url,...(raw.title?{title:raw.title}:{}),...(raw.alt?{alt:raw.alt as string}:{})});continue;
  }
  if(typeof raw.asset!=="string"||!ASSET.test(raw.asset))return null;
  if(raw.alt!==undefined&&(typeof raw.alt!=="string"||raw.alt.length>MEDIA_LIMITS.alt))return null;
  if(raw.poster!==undefined&&(typeof raw.poster!=="string"||!ASSET.test(raw.poster)))return null;
  ids.add(raw.id);
  slides.push({id:raw.id,kind:raw.kind,asset:raw.asset,...(raw.alt?{alt:raw.alt}:{}),...(raw.poster?{poster:raw.poster}:{})});
 }
 if(value.coverId!==undefined&&(typeof value.coverId!=="string"||!ids.has(value.coverId)))return null;
 if(value.transcript!==undefined&&(typeof value.transcript!=="string"||value.transcript.length>MEDIA_LIMITS.transcript))return null;
 return {slides,...(value.coverId?{coverId:value.coverId as string}:{}),...(value.transcript?{transcript:value.transcript as string}:{})};
}
/** Leitura tolerante (exibicao): descarta o que for invalido sem lancar. */
export function readMedia(value:unknown):EditorialMedia|undefined{const m=validateMedia(value);return m&&m.slides.length?m:undefined;}
export function mediaAssetIds(media:EditorialMedia|undefined):string[]{
 if(!media)return [];
 return [...new Set(media.slides.flatMap(s=>[...(s.asset?[s.asset]:[]),...(s.poster?[s.poster]:[])]).map(a=>a.slice(8)))];
}

export type PreviewKind="static"|"carousel"|"reel"|"story"|"video"|"other";
export type PreviewSpec={kind:PreviewKind;ratio:"4:5"|"1:1"|"9:16"|"16:9";css:string;label:string;safeZone:boolean};
const norm=(v:string)=>v.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu,"");
/** Proporcao e comportamento da simulacao conforme canal e formato. Aproximacao editorial: nao promete fidelidade de cada rede. */
export function previewSpec(channel:string|undefined,format:string|undefined):PreviewSpec{
 const f=norm(format??""),c=norm(channel??"");
 if(f.includes("stor"))return {kind:"story",ratio:"9:16",css:"9 / 16",label:"Story 9:16",safeZone:true};
 if(f.includes("reel")||(f==="video"&&["instagram","tiktok","facebook"].includes(c)))return {kind:"reel",ratio:"9:16",css:"9 / 16",label:"Reel 9:16",safeZone:true};
 if(f.includes("carrossel"))return {kind:"carousel",ratio:c==="linkedin"?"1:1":"4:5",css:c==="linkedin"?"1 / 1":"4 / 5",label:"Carrossel "+(c==="linkedin"?"1:1":"4:5"),safeZone:false};
 if(f.includes("video")||f.includes("live"))return {kind:"video",ratio:"16:9",css:"16 / 9",label:"Vídeo 16:9",safeZone:false};
 if(f.includes("imagem")||f.includes("estatic"))return {kind:"static",ratio:c==="linkedin"?"1:1":"4:5",css:c==="linkedin"?"1 / 1":"4 / 5",label:"Estático "+(c==="linkedin"?"1:1":"4:5"),safeZone:false};
 return {kind:"other",ratio:"1:1",css:"1 / 1",label:"Prévia",safeZone:false};
}

/** Prontidao para aprovacao do cliente: versao valida e, fora de ideias/rascunhos, o material do formato. */
export function approvalReadiness(item:{status?:string;version?:string;media?:unknown;driveUrl?:string;caption?:string;format?:string}):string|null{
 if(item.status!=="awaiting_client")return null;
 if(!item.version?.trim())return "Informe uma versão válida antes de enviar o conteúdo para aprovação do cliente.";
 const media=readMedia(item.media);
 if(!media&&!item.driveUrl?.trim())return "Anexe a mídia (imagem, vídeo ou link de material) antes de enviar para aprovação. Ideias e rascunhos não exigem mídia.";
 return null;
}
