import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs";
const reply=(status:number,error:string)=>NextResponse.json({error},{status,headers:{"Cache-Control":"no-store"}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Solicitação criada pelo cliente. A autorização final é do banco (rotevo_client_request_create); aqui só validamos formato e sessão. */
export async function POST(req:NextRequest){
 if(process.env.ROTEVO_CLIENT_ACTIONS_ENABLED!=="true")return reply(503,"Solicitações em homologação.");
 const authorization=req.headers.get("authorization");
 const token=authorization?.startsWith("Bearer ")?authorization.slice(7).trim():"";
 if(!token)return reply(401,"Autenticação necessária.");
 let raw:unknown;try{raw=await req.json();}catch{return reply(400,"Dados inválidos.");}
 const b=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:null;
 if(!b)return reply(400,"Dados inválidos.");
 const str=(v:unknown,max:number)=>typeof v==="string"&&v.length<=max?v.trim():null;
 const projectId=typeof b.projectId==="string"&&uuid.test(b.projectId)?b.projectId:null;
 const title=str(b.title,160),description=b.description===undefined?"":str(b.description,4000);
 const referenceUrl=b.referenceUrl===undefined||b.referenceUrl===""?"":str(b.referenceUrl,1000);
 const dueDate=b.dueDate===undefined||b.dueDate===""?null:typeof b.dueDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate)?b.dueDate:undefined;
 const requestKey=str(b.requestKey,120);
 if(!projectId||!title||title.length<3||description===null||referenceUrl===null||dueDate===undefined||!requestKey||requestKey.length<8)return reply(400,"Dados inválidos.");
 if(referenceUrl&&!/^https:\/\/\S+$/i.test(referenceUrl))return reply(400,"Use um link seguro (https).");
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!anon)return reply(503,"Serviço indisponível.");
 const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+token}}});
 const {data:identity,error:authError}=await client.auth.getUser(token);
 if(authError||!identity.user)return reply(401,"Sessão expirada.");
 if(identity.user.app_metadata?.rotevo_password_reset_required===true)return reply(403,"Atualize sua senha inicial.");
 const {data,error}=await client.rpc("rotevo_client_request_create",{p_project_id:projectId,p_title:title,p_description:description,p_reference_url:referenceUrl,p_due_date:dueDate,p_request_key:requestKey});
 if(error){
  if(error.code==="42501"||error.code==="28000")return reply(403,"Solicitação não autorizada.");
  if(error.code==="22023")return reply(400,"Dados da solicitação inválidos.");
  if(error.code==="54000")return reply(409,"Limite de solicitações atingido. Fale com a equipe.");
  return reply(503,"Não foi possível registrar a solicitação.");
 }
 return NextResponse.json({request:data},{status:200,headers:{"Cache-Control":"no-store"}});
}
