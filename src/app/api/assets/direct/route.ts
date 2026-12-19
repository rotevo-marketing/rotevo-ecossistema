import {failure,identity,response,body} from "@/lib/operations/server";
import {isScope,resolveUploadScope} from "@/lib/media/scope";
import {directAllowed,directEnabled,issueDirectUpload,type Purpose} from "@/lib/media/direct";
import {mediaCaps,quotaDecision,readUsage} from "@/lib/media/quota";
export const runtime="nodejs";
// Etapa 1 do envio direto: autoriza, confere tipo/tamanho/cota e devolve URL assinada temporaria + tiquete.
// O arquivo NAO passa por aqui. Desativado (404) a menos que ROTEVO_MEDIA_BACKEND=r2 e ROTEVO_MEDIA_DIRECT=1.
export async function POST(request:Request){
 if(!directEnabled())return failure(404,"Envio direto indisponível.");
 const a=await identity(request);if(a.error)return a.error;
 let input:Record<string,unknown>;try{input=await body(request,4000);}catch{return failure(400);}
 const {purpose,mime,size,name}=input;
 if(typeof purpose!=="string"||typeof mime!=="string"||typeof size!=="number")return failure(400);
 const allowed=directAllowed(purpose,mime,size);if(!allowed.ok)return failure(400,allowed.reason);
 const scope=await resolveUploadScope(a.identity,purpose,n=>input[n]);if(!isScope(scope))return scope;
 const usage=readUsage((await a.identity.db.rpc("rotevo_media_usage",{p_client_id:scope.clientId,p_project_id:scope.projectId})).data);
 if(!usage)return failure(503,"Não foi possível verificar o consumo de armazenamento.");
 const decision=quotaDecision(usage,size,mediaCaps(),{hasClient:!!scope.clientId,hasProject:!!scope.projectId});if(!decision.ok)return failure(413,decision.reason);
 const id=crypto.randomUUID(),clean=(typeof name==="string"?name:"").replace(/[^\p{L}\p{N} ._()-]/gu,"_").slice(0,180)||"arquivo";
 const up=issueDirectUpload({id,purpose:purpose as Purpose,mime,size,...scope,uid:a.identity.userId,name:clean,visibleToClient:input.visibleToClient===true});
 return up?response({id,uploadUrl:up.uploadUrl,method:up.method,headers:up.headers,ticket:up.ticket,expiresInSeconds:up.expiresInSeconds},201):failure(503);
}
