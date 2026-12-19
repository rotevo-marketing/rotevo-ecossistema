import {failure,identity,response,body} from "@/lib/operations/server";
import {isScope,resolveUploadScope} from "@/lib/media/scope";
import {directEnabled,readTicket,verifyDirectUpload} from "@/lib/media/direct";
import {mediaCaps,quotaDecision,readUsage} from "@/lib/media/quota";
import {removeObject,signedUrl} from "@/lib/media/storage";
export const runtime="nodejs";
// Etapa 2: confere o objeto realmente gravado (tamanho, tipo, assinatura de conteudo), reautoriza o escopo,
// reconfere a cota e so entao cria o registro. Repetir a chamada e idempotente (nunca apaga um envio ja concluido).
export async function POST(request:Request){
 if(!directEnabled())return failure(404,"Envio direto indisponível.");
 const a=await identity(request);if(a.error)return a.error;
 let input:Record<string,unknown>;try{input=await body(request,6000);}catch{return failure(400);}
 const t=readTicket(input.ticket,a.identity.userId);if(!t)return failure(400,"Autorização de envio inválida ou expirada. Envie novamente.");
 const existing=await a.identity.db.from("project_assets").select("id,owner_user_id").eq("id",t.id).maybeSingle();
 if(existing.error)return failure(503);
 const url=async()=>signedUrl(a.identity.db as never,"r2",t.path,3600);
 if(existing.data){if(existing.data.owner_user_id!==a.identity.userId)return failure(403);const u=await url();return u?response({id:t.id,url:u,name:t.name}):failure(503);}
 const scope=await resolveUploadScope(a.identity,t.purpose,n=>({projectId:t.projectId,clientId:t.clientId,invoiceId:t.invoiceId} as Record<string,unknown>)[n]);
 if(!isScope(scope))return scope;
 if(scope.clientId!==t.clientId||scope.projectId!==t.projectId)return failure(403);
 const checked=await verifyDirectUpload(t);if(!checked.ok)return failure(400,checked.reason);
 const usage=readUsage((await a.identity.db.rpc("rotevo_media_usage",{p_client_id:scope.clientId,p_project_id:scope.projectId})).data);
 if(!usage){return failure(503,"Não foi possível verificar o consumo de armazenamento.");}
 // O objeto ja esta contado no armazenamento? Nao: a contagem vem da tabela, entao soma o tamanho ao uso atual.
 const decision=quotaDecision(usage,t.size,mediaCaps(),{hasClient:!!scope.clientId,hasProject:!!scope.projectId});
 if(!decision.ok){await removeObject(a.identity.db as never,"r2",t.path);return failure(413,decision.reason);}
 const saved=await a.identity.db.from("project_assets").insert({id:t.id,client_id:scope.clientId,project_id:scope.projectId,invoice_id:scope.invoiceId,owner_user_id:a.identity.userId,purpose:t.purpose,storage_path:t.path,original_name:t.name,mime_type:t.mime,size_bytes:t.size,storage_backend:"r2",visible_to_client:t.vis});
 if(saved.error){
  const again=await a.identity.db.from("project_assets").select("id").eq("id",t.id).maybeSingle();
  if(!again.data)await removeObject(a.identity.db as never,"r2",t.path);
  else{const u=await url();if(u)return response({id:t.id,url:u,name:t.name});}
  return failure(503);
 }
 const u=await url();return u?response({id:t.id,url:u,name:t.name},201):failure(503);
}
