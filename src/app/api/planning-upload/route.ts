import {failure,identity,response,body} from "@/lib/operations/server";
import {isPlanningBucket,planningEnabled,planningUploadAllowed,planningUploadUrl,safePlanningPath} from "@/lib/media/planningPublic";
export const runtime="nodejs";
// Envio de arquivos de planejamento ao R2: devolve URL assinada de PUT (15 min) e a URL publica final. 404 quando o R2 nao esta ativo (cliente usa o Supabase).
export async function POST(request:Request){
 if(!planningEnabled())return failure(404,"Envio para o R2 indisponível.");
 const a=await identity(request);if(a.error)return a.error;
 let input:Record<string,unknown>;try{input=await body(request,2000);}catch{return failure(400);}
 const {bucket,path,mime,size}=input;
 if(!isPlanningBucket(bucket)||typeof path!=="string"||typeof mime!=="string"||typeof size!=="number")return failure(400);
 const rel=safePlanningPath(path);if(!rel)return failure(400,"Caminho inválido.");
 const role=a.identity.profile.role;
 const ok=planningUploadAllowed(bucket,mime,size,role);if(!ok.ok)return failure(ok.status,ok.reason);
 const uploadUrl=planningUploadUrl(bucket,rel,mime,size);if(!uploadUrl)return failure(503);
 const publicUrl=new URL(request.url).origin+"/api/planning-file/"+bucket+"/"+rel.split("/").map(encodeURIComponent).join("/");
 return response({uploadUrl,headers:{"content-type":mime},publicUrl,path:rel},201);
}
