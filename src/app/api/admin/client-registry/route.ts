import {administrator,body,failure,identity,response,uuid} from "@/lib/operations/server";
import {addAccount,loadRegistry,RegistryError,removeLink,resolveLinkConflict,setLink,updateAccount} from "@/lib/clientRegistry/server";
export const runtime="nodejs";
/**
 * Cadastro relacional do cliente: contas sociais e link do planejamento estrategico.
 * Leitura: equipe ativa (estrategista/colaborador). Escrita: administrador. O cliente nao usa esta rota.
 */
const teamReader=(a:{profile:{role:string};member:{active:boolean}|null})=>["strategist","staff"].includes(a.profile.role)&&a.member?.active===true;
async function clientExists(db:import("@supabase/supabase-js").SupabaseClient,id:string){const r=await db.from("clients").select("id").eq("id",id).maybeSingle();return !r.error&&!!r.data;}
function fromError(e:unknown){if(e instanceof RegistryError)return response({error:e.message,...(e.extra??{})},e.status);return failure(503);}
export async function GET(request:Request){
 const a=await identity(request);if(a.error)return a.error;if(!teamReader(a.identity))return failure(403);
 const id=new URL(request.url).searchParams.get("clientId");if(!uuid(id))return failure(400);
 try{if(!await clientExists(a.identity.db,id))return failure(404);return response(await loadRegistry(a.identity.db,id));}catch(e){return fromError(e);}
}
export async function POST(request:Request){
 const a=await identity(request);if(a.error)return a.error;if(!administrator(a.identity))return failure(403);
 let b;try{b=await body(request,20000);}catch{return failure(400);}
 if(!uuid(b.clientId))return failure(400);
 const db=a.identity.db,clientId=b.clientId,userId=a.identity.userId;
 try{
  if(!await clientExists(db,clientId))return failure(404);
  switch(b.op){
   case "account.add":return response({account:await addAccount(db,clientId,b.account,userId)},201);
   case "account.update":{if(typeof b.id!=="string"||!b.id||b.id.length>80)return failure(400);const p=(b.patch&&typeof b.patch==="object"&&!Array.isArray(b.patch)?b.patch:{}) as Record<string,unknown>;return response({account:await updateAccount(db,clientId,b.id,{displayName:p.displayName,url:p.url,active:p.active})});}
   case "link.set":{const l=(b.link&&typeof b.link==="object"&&!Array.isArray(b.link)?b.link:{}) as Record<string,unknown>;return response({link:await setLink(db,clientId,{url:l.url,title:l.title,sharedWithClient:l.sharedWithClient},userId)});}
   case "link.remove":return response(await removeLink(db,clientId));
   case "link.resolve":{if(typeof b.id!=="string"||!/^(legacy:)?[0-9a-f-]{36}$/i.test(b.id))return failure(400);return response({link:await resolveLinkConflict(db,clientId,b.id)});}
   default:return failure(400);
  }
 }catch(e){return fromError(e);}
}
