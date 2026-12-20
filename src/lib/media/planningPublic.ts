// Arquivos de planejamento (buckets antes publicos do Supabase) servidos pelo R2 privado.
// Leitura: rota publica /api/planning-file/<bucket>/<caminho> que redireciona a uma URL assinada curta (mesma exposicao de antes: quem tem o link le).
// Escrita: URL assinada de PUT emitida apos autenticacao e checagem de perfil (regras equivalentes as politicas de Storage anteriores).
import {presign} from "./s3sign.ts";
import {directTarget} from "./direct.ts";
type Env=Record<string,string|undefined>;
export const PLANNING_BUCKETS=["planning-media","planning-covers"] as const;
export type PlanningBucket=typeof PLANNING_BUCKETS[number];
export const isPlanningBucket=(v:unknown):v is PlanningBucket=>typeof v==="string"&&(PLANNING_BUCKETS as readonly string[]).includes(v);
const SEGMENT=/^[\p{L}\p{N}][\p{L}\p{N} ._()@+,=~-]{0,179}$/u;
/** Caminho seguro (sem "..", sem barras duplicadas, segmentos limitados). */
export function safePlanningPath(path:string):string|null{
 if(!path||path.length>400)return null;const parts=path.split("/");
 return parts.length>=1&&parts.length<=8&&parts.every(p=>p!==".."&&p!=="."&&SEGMENT.test(p))?parts.join("/"):null;
}
export const planningKey=(bucket:PlanningBucket,path:string)=>"public/"+bucket+"/"+path;
export const planningEnabled=(env:Env=process.env)=>env.ROTEVO_MEDIA_BACKEND==="r2"&&directTarget(env)!==null&&!env.ROTEVO_R2_SIMULATED_ENDPOINT;
export function planningReadUrl(bucket:PlanningBucket,path:string,env:Env=process.env,ttl=3600,now=new Date()):string|null{
 const safe=safePlanningPath(path);const d=directTarget(env);if(!safe||!d||!planningEnabled(env))return null;
 return presign(d.target,"GET","/"+d.bucket+"/"+planningKey(bucket,safe),ttl,now);
}
const IMG=["image/jpeg","image/png","image/webp"];
const DOCS=["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/csv","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation","text/plain"];
const MB=1024*1024;
export function planningUploadAllowed(bucket:PlanningBucket,mime:string,size:number,role:string):{ok:true}|{ok:false;status:number;reason:string}{
 if(bucket==="planning-media"&&role!=="strategist")return {ok:false,status:403,reason:"Somente estrategistas enviam materiais de planejamento."};
 const types=bucket==="planning-media"?[...IMG,...DOCS]:IMG,cap=bucket==="planning-media"?25*MB:5*MB;
 if(!types.includes(mime))return {ok:false,status:400,reason:"Formato de arquivo não permitido."};
 if(!Number.isInteger(size)||size<1||size>cap)return {ok:false,status:400,reason:"Tamanho do arquivo fora do limite."};
 return {ok:true};
}
export function planningUploadUrl(bucket:PlanningBucket,path:string,mime:string,size:number,env:Env=process.env,ttl=900,now=new Date()):string|null{
 const safe=safePlanningPath(path);const d=directTarget(env);if(!safe||!d||!planningEnabled(env))return null;
 return presign(d.target,"PUT","/"+d.bucket+"/"+planningKey(bucket,safe),ttl,now,{},{"content-type":mime,"content-length":String(size)});
}
