// Destino de objetos de midia LEVE. Padrao: armazenamento privado atual (Supabase). Cloudflare R2 so e usado
// quando ROTEVO_MEDIA_BACKEND=r2 e as credenciais de servidor estao configuradas; do contrario nada muda.
// Material pesado nunca passa por aqui: e referenciado por link externo (ver policy.ts).
import {presign,signedHeaders,encodePath,type S3Target} from "./s3sign.ts";
export type MediaBackend="supabase"|"r2";
type Env=Record<string,string|undefined>;
type Db={storage:{from(bucket:string):{
 upload(path:string,body:Uint8Array,opts:{contentType:string;upsert:boolean}):Promise<{error:unknown}>;
 remove(paths:string[]):Promise<{error:unknown}>;
 createSignedUrl(path:string,ttl:number,opts?:{download:string}):Promise<{error:unknown;data:{signedUrl:string}|null}>;
}}};
const BUCKET="rotevo-private";
export function r2Config(env:Env=process.env){
 const {R2_ACCOUNT_ID:a,R2_BUCKET:b,R2_ACCESS_KEY_ID:k,R2_SECRET_ACCESS_KEY:s}=env;
 if(!a||!b||!k||!s||!/^[a-f0-9]{32}$/i.test(a)||!/^[a-z0-9][a-z0-9.-]{2,62}$/.test(b))return null;
 const target:S3Target={host:a+".r2.cloudflarestorage.com",region:"auto",accessKeyId:k,secretAccessKey:s};
 return {target,bucket:b};
}
export const activeBackend=(env:Env=process.env):MediaBackend=>env.ROTEVO_MEDIA_BACKEND==="r2"&&r2Config(env)?"r2":"supabase";
const objectPath=(bucket:string,key:string)=>"/"+bucket+"/"+key;
export async function putObject(db:Db,backend:MediaBackend,path:string,bytes:Uint8Array,contentType:string,env:Env=process.env,fetcher:typeof fetch=fetch):Promise<boolean>{
 if(backend==="r2"){
  const c=r2Config(env);if(!c)return false;
  const p=objectPath(c.bucket,path),body=Buffer.from(bytes);
  const r=await fetcher("https://"+c.target.host+encodePath(p),{method:"PUT",headers:signedHeaders(c.target,"PUT",p,body,contentType),body});
  return r.ok;
 }
 return !(await db.storage.from(BUCKET).upload(path,bytes,{contentType,upsert:false})).error;
}
export async function removeObject(db:Db,backend:MediaBackend,path:string,env:Env=process.env,fetcher:typeof fetch=fetch):Promise<void>{
 if(backend==="r2"){const c=r2Config(env);if(!c)return;const p=objectPath(c.bucket,path);await fetcher("https://"+c.target.host+encodePath(p),{method:"DELETE",headers:signedHeaders(c.target,"DELETE",p,Buffer.alloc(0))});return;}
 await db.storage.from(BUCKET).remove([path]);
}
/** URL curta e assinada. Em R2 a URL nunca e publica (dominio r2.dev desabilitado): so SigV4 com expiracao. */
export async function signedUrl(db:Db,backend:MediaBackend,path:string,ttl:number,downloadName?:string,env:Env=process.env):Promise<string|null>{
 if(backend==="r2"){
  const c=r2Config(env);if(!c)return null;
  return presign(c.target,"GET",objectPath(c.bucket,path),Math.min(ttl,3600),new Date(),downloadName?{"response-content-disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(downloadName)}:{});
 }
 const r=await db.storage.from(BUCKET).createSignedUrl(path,ttl,downloadName?{download:downloadName}:undefined);
 return r.error||!r.data?.signedUrl?null:r.data.signedUrl;
}
