// Politica hibrida de midia da Rotevo.
//  - Leve (artes, carrosseis, Reels, Shorts, Stories, documentos): armazenamento privado da Rotevo (R2 quando habilitado), com limites configuraveis.
//  - Pesado (video longo do YouTube, gravacao bruta, lives, podcasts): SOMENTE referencia por link externo (Google Drive/YouTube),
//    nunca copiado para a infraestrutura da Rotevo. Aprovacao, comentarios, ajustes e versoes ficam na Rotevo em ambos os casos.
export type MediaTier="light"|"heavy";
const norm=(v:string)=>v.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu,"");
/** Formatos cujo arquivo e por natureza pesado: so link externo. */
export function formatTier(format:string|undefined):MediaTier{
 const f=norm(format??"");
 if(f.includes("live")||f.includes("podcast"))return "heavy";
 if(f.includes("reel")||f.includes("stor")||f.includes("short")||f.includes("carrossel")||f.includes("imagem")||f.includes("estatic"))return "light";
 if(f.includes("video"))return "heavy"; // "Video" generico = video longo/YouTube
 return "light";
}
export type MediaLimits={imageBytes:number;shortVideoBytes:number;documentBytes:number;proxyCeilingBytes:number};
const mb=(v:string|undefined,d:number,min=0.1,max=500)=>{const n=Number(v);return Math.round((Number.isFinite(n)&&n>=min&&n<=max?n:d)*1024*1024);};
/** Limites configuraveis por ambiente. O envio intermediado pela API nunca passa do teto da plataforma (4 MB). */
export function mediaLimits(env:Record<string,string|undefined>=process.env):MediaLimits{
 const proxyCeilingBytes=4*1024*1024;
 return {
  imageBytes:Math.min(mb(env.ROTEVO_MEDIA_MAX_IMAGE_MB,4),proxyCeilingBytes),
  shortVideoBytes:Math.min(mb(env.ROTEVO_MEDIA_MAX_SHORT_VIDEO_MB,4),proxyCeilingBytes),
  documentBytes:Math.min(mb(env.ROTEVO_MEDIA_MAX_DOCUMENT_MB,4),proxyCeilingBytes),
  proxyCeilingBytes
 };
}
export function uploadAllowed(mime:string,size:number,limits=mediaLimits()):{ok:true}|{ok:false;reason:string}{
 const cap=mime.startsWith("video/")?limits.shortVideoBytes:mime==="application/pdf"?limits.documentBytes:limits.imageBytes;
 if(size<1)return {ok:false,reason:"Arquivo vazio."};
 if(size>cap)return {ok:false,reason:mime.startsWith("video/")?"Vídeo acima do limite para formatos curtos. Para vídeos longos e gravações brutas, use um link do Google Drive ou do YouTube.":"Arquivo acima do limite configurado."};
 return {ok:true};
}
const EXTERNAL_HOSTS=["drive.google.com","docs.google.com","youtube.com","www.youtube.com","m.youtube.com","youtu.be"] as const;
/** Link externo aceito para material pesado: https, sem credenciais, em servico permitido. */
export function externalLink(value:unknown):string|null{
 if(typeof value!=="string"||value.length>2048)return null;
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||!(EXTERNAL_HOSTS as readonly string[]).includes(u.hostname))return null;return u.toString();}catch{return null;}
}
export const externalLinkLabel=(url:string)=>{try{const h=new URL(url).hostname;return h.includes("youtu")?"YouTube":"Google Drive";}catch{return "Link externo";}};
