// Envio direto do navegador ao armazenamento (Cloudflare R2) por URL assinada temporaria.
// O arquivo nao passa pela funcao serverless (sem o teto de 4 MB). O servidor so autoriza, assina e confere:
//  1) init: valida escopo, tipo, tamanho e cota; devolve URL PUT assinada (5-15 min) amarrada a content-type e content-length, e um tiquete HMAC;
//  2) o navegador envia o arquivo direto ao R2;
//  3) complete: confere tiquete (dono, validade), tamanho/tipo reais (HEAD) e assinatura de conteudo; so entao o registro e criado.
// Sem estado novo no banco: o tiquete e autocontido e assinado. Nunca apaga midia existente; so remove o objeto recusado deste envio.
import {createHmac,timingSafeEqual} from "node:crypto";
import {presign,signedHeaders,encodePath,type S3Target} from "./s3sign.ts";
import {r2Config} from "./storage.ts";
import {fileSignature} from "./signature.ts";
type Env=Record<string,string|undefined>;
export const DIRECT_MIME:Record<string,string>={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","application/pdf":"pdf","video/mp4":"mp4","video/webm":"webm"};
export const PURPOSES=["planning","contract","invoice","receipt","avatar"] as const;
export type Purpose=typeof PURPOSES[number];
const mb=(v:string|undefined,d:number,max:number)=>{const n=Number(v);return Math.round((Number.isFinite(n)&&n>=0.1&&n<=max?n:d)*1024*1024);};
/** Limites do envio direto (padrao 8 MB imagem, 45 MB video curto, 10 MB documento; configuraveis, teto de 200 MB). Material pesado continua so por link externo. */
export function directLimits(env:Env=process.env){
 return {imageBytes:mb(env.ROTEVO_MEDIA_DIRECT_MAX_IMAGE_MB,8,200),shortVideoBytes:mb(env.ROTEVO_MEDIA_DIRECT_MAX_SHORT_VIDEO_MB,45,200),documentBytes:mb(env.ROTEVO_MEDIA_DIRECT_MAX_DOCUMENT_MB,10,200)};
}
export function directAllowed(purpose:string,mime:string,size:number,limits=directLimits()):{ok:true}|{ok:false;reason:string}{
 if(!(PURPOSES as readonly string[]).includes(purpose)||!(mime in DIRECT_MIME))return {ok:false,reason:"Formato de arquivo não permitido."};
 if(mime.startsWith("video/")&&purpose!=="planning")return {ok:false,reason:"Vídeo só é aceito em materiais de planejamento."};
 if(mime==="application/pdf"&&(purpose==="planning"||purpose==="avatar"))return {ok:false,reason:"Formato de arquivo não permitido para esta finalidade."};
 if(!Number.isInteger(size)||size<1)return {ok:false,reason:"Arquivo vazio."};
 const cap=mime.startsWith("video/")?limits.shortVideoBytes:mime==="application/pdf"?limits.documentBytes:limits.imageBytes;
 if(size>cap)return {ok:false,reason:mime.startsWith("video/")?"Vídeo acima do limite para formatos curtos. Para vídeos longos e gravações brutas, use um link do Google Drive ou do YouTube.":"Arquivo acima do limite configurado."};
 return {ok:true};
}
/** Destino: R2 real, ou simulador local (somente loopback) quando ROTEVO_R2_SIMULATED_ENDPOINT estiver definido. */
export function directTarget(env:Env=process.env):{target:S3Target;bucket:string;origin:string;simulated:boolean}|null{
 const c=r2Config(env);if(!c)return null;
 const sim=env.ROTEVO_R2_SIMULATED_ENDPOINT;
 if(sim){
  if(!/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(sim))return null;
  return {target:{...c.target,host:sim.slice(7)},bucket:c.bucket,origin:sim,simulated:true};
 }
 return {target:c.target,bucket:c.bucket,origin:"https://"+c.target.host,simulated:false};
}
export const directEnabled=(env:Env=process.env)=>env.ROTEVO_MEDIA_BACKEND==="r2"&&env.ROTEVO_MEDIA_DIRECT==="1"&&!!directTarget(env)&&ticketSecret(env)!==null;
const ticketSecret=(env:Env)=>{const s=env.ROTEVO_UPLOAD_TICKET_SECRET;return typeof s==="string"&&s.length>=32?s:null;};
export type Ticket={v:1;id:string;path:string;mime:string;size:number;purpose:Purpose;clientId:string|null;projectId:string|null;invoiceId:string|null;uid:string;name:string;vis:boolean;exp:number};
const b64=(b:Buffer|string)=>Buffer.from(b).toString("base64url");
export function signTicket(t:Ticket,env:Env=process.env):string|null{
 const k=ticketSecret(env);if(!k)return null;const body=b64(JSON.stringify(t));
 return body+"."+b64(createHmac("sha256",k).update(body).digest());
}
export function readTicket(raw:unknown,uid:string,env:Env=process.env,now=Date.now()):Ticket|null{
 const k=ticketSecret(env);if(!k||typeof raw!=="string"||raw.length>4096)return null;
 const [body,sig,...rest]=raw.split(".");if(!body||!sig||rest.length)return null;
 const good=createHmac("sha256",k).update(body).digest(),got=Buffer.from(sig,"base64url");
 if(got.length!==good.length||!timingSafeEqual(got,good))return null;
 try{const t=JSON.parse(Buffer.from(body,"base64url").toString("utf8")) as Ticket;
  if(t.v!==1||t.uid!==uid||typeof t.exp!=="number"||t.exp<now||typeof t.path!=="string"||t.path.includes("..")||t.path.startsWith("/"))return null;
  return t;}catch{return null;}
}
export function storageKey(scope:{clientId:string|null;projectId:string|null;uid:string;purpose:string},id:string,mime:string){
 return (scope.clientId??scope.uid)+"/"+(scope.projectId??scope.purpose)+"/"+id+"."+DIRECT_MIME[mime];
}
const PUT_TTL_SECONDS=900;
export function issueDirectUpload(input:{id:string;purpose:Purpose;mime:string;size:number;clientId:string|null;projectId:string|null;invoiceId:string|null;uid:string;name:string;visibleToClient:boolean},env:Env=process.env,now=Date.now()){
 const d=directTarget(env);if(!d||!directEnabled(env))return null;
 const path=storageKey({...input},input.id,input.mime);
 const ticket=signTicket({v:1,id:input.id,path,mime:input.mime,size:input.size,purpose:input.purpose,clientId:input.clientId,projectId:input.projectId,invoiceId:input.invoiceId,uid:input.uid,name:input.name,vis:input.visibleToClient,exp:now+(PUT_TTL_SECONDS+300)*1000},env);
 if(!ticket)return null;
 const headers={"content-type":input.mime,"content-length":String(input.size)};
 const uploadUrl=presign(d.target,"PUT","/"+d.bucket+"/"+path,PUT_TTL_SECONDS,new Date(now),{},headers).replace("https://"+d.target.host,d.origin);
 // Navegadores definem content-length sozinhos; o cliente so precisa enviar content-type.
 return {uploadUrl,method:"PUT" as const,headers:{"content-type":input.mime},ticket,expiresInSeconds:PUT_TTL_SECONDS,path};
}
/** Confere o objeto realmente gravado: tamanho e tipo exatos e assinatura de conteudo. Remove o objeto recusado. */
export async function verifyDirectUpload(t:Ticket,env:Env=process.env,fetcher:typeof fetch=fetch):Promise<{ok:true}|{ok:false;reason:string}>{
 const d=directTarget(env);if(!d)return {ok:false,reason:"Armazenamento indisponível."};
 const p="/"+d.bucket+"/"+t.path,url=d.origin+encodePath(p);
 const drop=async()=>{try{await fetcher(url,{method:"DELETE",headers:signedHeaders(d.target,"DELETE",p,Buffer.alloc(0))});}catch{/* melhor esforco */}};
 try{
  const head=await fetcher(url,{method:"HEAD",headers:signedHeaders(d.target,"HEAD",p,Buffer.alloc(0))});
  if(!head.ok)return {ok:false,reason:"Arquivo não encontrado no armazenamento. Envie novamente."};
  if(Number(head.headers.get("content-length"))!==t.size||head.headers.get("content-type")!==t.mime){await drop();return {ok:false,reason:"O arquivo enviado não corresponde ao autorizado."};}
  const get=await fetcher(url,{method:"GET",headers:signedHeaders(d.target,"GET",p,Buffer.alloc(0),undefined,new Date(),{range:"bytes=0-31"})});
  if(!get.ok){return {ok:false,reason:"Não foi possível verificar o arquivo."};}
  if(!fileSignature(new Uint8Array(await get.arrayBuffer()),t.mime)){await drop();return {ok:false,reason:"O conteúdo do arquivo não corresponde ao formato informado."};}
  return {ok:true};
 }catch{return {ok:false,reason:"Não foi possível verificar o arquivo."};}
}
