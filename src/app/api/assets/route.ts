import {failure,identity,response} from "@/lib/operations/server";
import {isScope,resolveUploadScope} from "@/lib/media/scope";
import {activeBackend,putObject,removeObject,signedUrl} from "@/lib/media/storage";
import {uploadAllowed} from "@/lib/media/policy";
import {mediaCaps,quotaDecision,readUsage} from "@/lib/media/quota";
import {fileSignature,type Asset} from "@/lib/operations/assets";
export const runtime="nodejs";
export async function POST(request:Request){
 const a=await identity(request);if(a.error)return a.error;
 if(Number(request.headers.get("content-length"))>4500000)return failure(413,"Arquivo muito grande.");
 let form:FormData;try{form=await request.formData();}catch{return failure(400);}
 const file=form.get("file"),purpose=form.get("purpose");if(!(file instanceof File)||typeof purpose!=="string"||!["planning","contract","invoice","receipt","avatar"].includes(purpose))return failure(400);
 if(!["image/png","image/jpeg","image/webp","application/pdf","video/mp4","video/webm"].includes(file.type)||file.type.startsWith("video/")&&purpose!=="planning"||!uploadAllowed(file.type,file.size).ok||purpose==="avatar"&&file.type==="application/pdf"||purpose==="planning"&&file.type==="application/pdf")return failure(400,"Use imagens PNG, JPG, WebP até 4 MB ou documentos PDF até 4 MB.");
 const scope=await resolveUploadScope(a.identity,purpose,n=>form.get(n));if(!isScope(scope))return scope;const {clientId,projectId,invoiceId}=scope;
 const bytes=new Uint8Array(await file.arrayBuffer());if(!fileSignature(bytes,file.type))return failure(400,"O conteúdo do arquivo não corresponde ao formato informado.");
 {const usage=readUsage((await a.identity.db.rpc("rotevo_media_usage",{p_client_id:clientId,p_project_id:projectId})).data);if(!usage)return failure(503,"Não foi possível verificar o consumo de armazenamento.");
  const decision=quotaDecision(usage,bytes.length,mediaCaps(),{hasClient:!!clientId,hasProject:!!projectId});if(!decision.ok)return failure(413,decision.reason);}
 const id=crypto.randomUUID(),extension={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","application/pdf":"pdf","video/mp4":"mp4","video/webm":"webm"}[file.type];
 const storagePath=(clientId??a.identity.userId)+"/"+(projectId??purpose)+"/"+id+"."+extension;
 const backend=activeBackend();
 const stored=await putObject(a.identity.db as never,backend,storagePath,bytes,file.type);if(!stored)return failure(503,"Não foi possível armazenar o arquivo privado.");
 const name=file.name.replace(/[^\p{L}\p{N} ._()-]/gu,"_").slice(0,180)||("arquivo."+extension);
 const row={id,client_id:clientId,project_id:projectId,invoice_id:invoiceId,owner_user_id:a.identity.userId,purpose:purpose as Asset["purpose"],storage_path:storagePath,original_name:name,mime_type:file.type,size_bytes:bytes.length,storage_backend:backend,visible_to_client:form.get("visibleToClient")==="true"};
 const saved=await a.identity.db.from("project_assets").insert(row);if(saved.error){await removeObject(a.identity.db as never,backend,storagePath);return failure(503);}
 const url=await signedUrl(a.identity.db as never,backend,storagePath,3600);return url?response({id,url,name},201):failure(503);
}
