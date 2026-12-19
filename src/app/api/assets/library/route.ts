import {authorizeProject,failure,identity,response,uuid} from "@/lib/operations/server";
export const runtime="nodejs";
// Biblioteca do projeto: somente metadados (sem URL, sem caminho de armazenamento). Restrita a quem pode ler o projeto
// pela equipe; clientes nao listam ativos (recebem URLs apenas pelo que lhes foi publicado, via /api/assets/resolve).
export async function GET(request:Request){
 const a=await identity(request);if(a.error)return a.error;
 const projectId=new URL(request.url).searchParams.get("projectId");
 if(!uuid(projectId)||!await authorizeProject(a.identity,projectId))return failure(403);
 const r=await a.identity.db.from("project_assets").select("id,original_name,mime_type,size_bytes,created_at").eq("project_id",projectId).eq("purpose","planning").in("mime_type",["image/png","image/jpeg","image/webp","video/mp4","video/webm"]).order("created_at",{ascending:false}).limit(200);
 if(r.error)return failure(503);
 return response({assets:(r.data??[]).map(x=>({id:x.id,name:x.original_name,mime:x.mime_type,size:x.size_bytes,createdAt:x.created_at}))});
}
