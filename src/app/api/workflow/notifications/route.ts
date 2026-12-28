import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {isUuid} from "@/lib/collaboration/guards";
import {signedUrl,type MediaBackend} from "@/lib/media/storage";
export const runtime="nodejs";
const respond=(body:unknown,status:number)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function authorized(req:NextRequest){
 if(process.env.ROTEVO_NOTIFICATIONS_ENABLED!=="true")return {status:503 as const};
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!anon)return {status:503 as const};
 const token=req.headers.get("authorization");
 if(!token?.startsWith("Bearer ")||!token.slice(7).trim())return {status:401 as const};
 const bearer=token.slice(7).trim();
 const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+bearer}}});
 const {data:identity,error}=await client.auth.getUser(bearer);
 if(error||!identity.user)return {status:401 as const};
 if(identity.user.app_metadata?.rotevo_password_reset_required===true)return {status:403 as const};
 const eligibility=await client.rpc("rotevo_workflow_notification_access");
 if(eligibility.error)return {status:503 as const};
 const audience=process.env.ROTEVO_NOTIFICATIONS_AUDIENCE??"pilot";
 const pilot=(process.env.ROTEVO_NOTIFICATIONS_PILOT_USER_IDS??"").split(",").map(id=>id.trim()).filter(isUuid);
 const clientEnabled=audience==="enabled_clients"&&eligibility.data==="client";
 const teamEnabled=audience==="enabled_all"&&["client","team"].includes(String(eligibility.data));
 if(!clientEnabled&&!teamEnabled&&(!pilot.includes(identity.user.id)||!["client","team"].includes(eligibility.data)))return {status:403 as const};
 return {client,userId:identity.user.id};
}
export async function GET(req:NextRequest){
 const session=await authorized(req);
 if("status" in session&&typeof session.status==="number")return respond({error:session.status===403?"Notificações não habilitadas para esta conta.":"Não foi possível consultar notificações."},session.status);
 if(req.nextUrl.searchParams.get("conversations")==="true"){
 const result=await session.client.rpc("rotevo_workflow_unread_conversations");
 if(result.error)return respond({error:"Contadores indisponíveis."},503);
 return respond({counts:result.data??[],userId:session.userId},200);
 }
 const raw=req.nextUrl.searchParams.get("limit"),only=req.nextUrl.searchParams.get("unread");
 if(raw!==null&&!/^[1-9][0-9]?$/.test(raw))return respond({error:"Limite inválido."},400);
 const limit=raw?Number(raw):30;
 const includeCount=req.nextUrl.searchParams.get("includeCount");
 if(includeCount!==null&&includeCount!=="true"&&includeCount!=="false")return respond({error:"Filtro inválido."},400);
 if(limit>50||limit<1||only!==null&&only!=="true"&&only!=="false")return respond({error:"Filtro inválido."},400);
 const p04=req.nextUrl.searchParams.get("classification")==="p04";
 const beforeAt=req.nextUrl.searchParams.get("beforeAt"),beforeId=req.nextUrl.searchParams.get("beforeId"),search=req.nextUrl.searchParams.get("search")??"",filter=req.nextUrl.searchParams.get("filter")??"all";
 if(p04&&((beforeAt===null)!==(beforeId===null)||beforeAt!==null&&(!Number.isFinite(Date.parse(beforeAt))||!isUuid(beforeId))||search.length>200||!["all","mentions","assigned"].includes(filter)))return respond({error:"Filtro inválido."},400);
 const [list,count]=await Promise.all([
  session.client.rpc(p04?"rotevo_workflow_list_notifications_p04":"rotevo_workflow_list_notifications_v2",{p_limit:limit,p_unread_only:only==="true",...(p04?{p_before_at:beforeAt,p_before_id:beforeId,p_search:search,p_filter:filter}:{})}),
  includeCount==="false"?Promise.resolve({data:null,error:null}):session.client.rpc("rotevo_workflow_unread_notification_count")
 ]);
 if(list.error||count.error)return respond({error:"Não foi possível consultar notificações."},503);
 const rows=list.data??[];
 let notifications=rows;
 if(rows.length&&p04){
  const authors=await session.client.rpc("rotevo_workflow_notification_authors",{p_notification_ids:rows.map((n:{notification_id:string})=>n.notification_id)});
  if(!authors.error){
   const identities=new Map<string,{author_name:string|null;avatar_asset_id:string|null}>((authors.data??[]).map((a:{notification_id:string;author_name:string|null;avatar_asset_id:string|null})=>[a.notification_id,a]));
   const secret=process.env.SUPABASE_SERVICE_ROLE_KEY,url=process.env.NEXT_PUBLIC_SUPABASE_URL;
   const signed=new Map<string,string>();
   if(secret&&url){const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});const ids=[...new Set([...identities.values()].map(a=>a.avatar_asset_id).filter(isUuid))];if(ids.length){const assets=await admin.from("project_assets").select("id,storage_path,storage_backend").eq("purpose","avatar").in("id",ids);if(!assets.error&&assets.data?.length){/* Cada avatar é assinado pelo armazenamento em que o arquivo está (Supabase ou R2); falha individual não derruba a lista. */await Promise.all(assets.data.map(async a=>{try{const link=await signedUrl(admin as never,(a.storage_backend==="r2"?"r2":"supabase") as MediaBackend,a.storage_path as string,3600);if(link)signed.set(a.id,link);}catch{/* sem avatar */}}));}}}
   /* Autor cliente sem foto de perfil: usa a foto do cliente do projeto (mesma origem da Central de Tarefas: clients.cover_image_url, https ou asset://). */
   const clientPhoto=new Map<string,string>();
   if(secret&&url){try{
    const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
    const pending=rows.filter((n:{notification_id:string})=>{const a=identities.get(n.notification_id);return a?.author_name&&!(a.avatar_asset_id&&signed.get(a.avatar_asset_id));});
    const projectIds=[...new Set(pending.map((n:{project_id?:string})=>n.project_id).filter((x:unknown):x is string=>typeof x==="string"&&isUuid(x)))];
    if(projectIds.length){
     const projs=await admin.from("projects").select("id,client_id").in("id",projectIds);
     const clientIds=[...new Set((projs.data??[]).map(p=>p.client_id as string|null).filter((x):x is string=>!!x))];
     if(clientIds.length){
      const [cls,profs]=await Promise.all([admin.from("clients").select("id,cover_image_url").in("id",clientIds),admin.from("profiles").select("full_name,client_id").eq("role","client").in("client_id",clientIds)]);
      const cover=new Map<string,string>();
      const refs=new Map<string,string>();
      for(const c of cls.data??[]){const v=c.cover_image_url as string|null;if(v?.startsWith("https://"))cover.set(c.id as string,v);else if(v?.startsWith("asset://")&&isUuid(v.slice(8)))refs.set(c.id as string,v.slice(8));}
      if(refs.size){const assets=await admin.from("project_assets").select("id,storage_path,storage_backend").in("id",[...new Set(refs.values())]);await Promise.all((assets.data??[]).map(async a=>{try{const link=await signedUrl(admin as never,(a.storage_backend==="r2"?"r2":"supabase") as MediaBackend,a.storage_path as string,3600);if(link)for(const [cid,aid] of refs)if(aid===a.id)cover.set(cid,link);}catch{/* iniciais */}}));}
      const clientOf=new Map((projs.data??[]).map(p=>[p.id as string,p.client_id as string|null]));
      for(const n of pending as {notification_id:string;project_id?:string}[]){const a=identities.get(n.notification_id);const cid=n.project_id?clientOf.get(n.project_id):null;if(!cid||!a?.author_name)continue;const isClientUser=(profs.data??[]).some(p=>p.client_id===cid&&String(p.full_name??"").trim().toLowerCase()===a.author_name!.trim().toLowerCase());const photo=cover.get(cid);if(isClientUser&&photo)clientPhoto.set(n.notification_id,photo);}
     }
    }
   }catch{/* mantém iniciais */}}
   notifications=rows.map((n:{notification_id:string})=>{const a=identities.get(n.notification_id);return {...n,author_name:a?.author_name??null,author_avatar_url:(a?.avatar_asset_id?signed.get(a.avatar_asset_id):null)??clientPhoto.get(n.notification_id)??null};});
  }
 }
 return respond({notifications,...(includeCount==="false"?{}:{unreadCount:count.data??0})},200);
}
export async function PATCH(req:NextRequest){
 const session=await authorized(req);
 if("status" in session&&typeof session.status==="number")return respond({error:"Notificações indisponíveis ou não autorizadas."},session.status);
 let raw:unknown;try{raw=await req.json();}catch{return respond({error:"Dados inválidos."},400);}
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return respond({error:"Dados inválidos."},400);
 const body=raw as Record<string,unknown>;
 if(body.kind==="conversation"){
 if(body.expectedAuthorUserId!==session.userId||!isUuid(body.projectId)||typeof body.resourceId!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(body.resourceId)||!["task","content","assignment"].includes(String(body.resourceType))||body.resourceType==="assignment"&&!isUuid(body.resourceId)||!Array.isArray(body.messageIds)||body.messageIds.length<1||body.messageIds.length>100||!body.messageIds.every(isUuid))return respond({error:"Dados inválidos."},400);
 const result=await session.client.rpc("rotevo_workflow_read_conversation",{p_project_id:body.projectId,p_resource_type:body.resourceType,p_resource_id:body.resourceId,p_message_ids:body.messageIds});
 return result.error?respond({error:"Leitura indisponível."},503):respond({readCount:result.data},200);
 }
 const id=(raw as Record<string,unknown>).notificationId,author=(raw as Record<string,unknown>).expectedAuthorUserId;
 if(!isUuid(id)||author!==undefined&&(!isUuid(author)||author!==session.userId))return respond({error:"Sessão alterada ou identificador inválido."},409);
 const {data,error}=await session.client.rpc("rotevo_workflow_mark_notification_read_v2",{p_notification_id:id});
 if(error)return respond({error:"Não foi possível atualizar a notificação."},503);
 if(data!==true)return respond({error:"Notificação indisponível."},404);
 return respond({read:true},200);
}
