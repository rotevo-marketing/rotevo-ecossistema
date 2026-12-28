import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";

export const runtime="nodejs";
const fail=(status:number)=>NextResponse.json({error:"Não foi possível pesquisar nos registros autorizados."},{status,headers:{"Cache-Control":"no-store"}});
const norm=(v:unknown)=>String(v??"").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu,"");
type Rec={id?:unknown;title?:unknown;name?:unknown;channel?:unknown;archivedAt?:unknown;deletedAt?:unknown};
type Row={id:string;title:string;clients:{id:string;name:string;slug:string}|{id:string;name:string;slug:string}[]|null;tl:unknown;ed:unknown;mc:unknown};
const list=(v:unknown)=>(Array.isArray(v)?v:[]).filter((x):x is Rec=>!!x&&typeof x==="object"&&typeof (x as Rec).id==="string"&&!(x as Rec).archivedAt&&!(x as Rec).deletedAt);

/** Busca global do estrategista: percorre todos os projetos autorizados no servidor, sem depender do que o módulo atual carregou. */
export async function GET(req:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)return fail(503);
 const header=req.headers.get("authorization");
 if(!header?.startsWith("Bearer ")||!header.slice(7).trim())return fail(401);
 const term=norm((req.nextUrl.searchParams.get("q")??"").trim().slice(0,80));
 if(term.length<2)return NextResponse.json({results:[]},{headers:{"Cache-Control":"no-store"}});
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:identityError}=await auth.auth.getUser(header.slice(7));
 if(identityError||!identity.user)return fail(401);
 if(identity.user.app_metadata?.rotevo_password_reset_required===true)return fail(403);
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await admin.from("profiles").select("role").eq("id",identity.user.id).maybeSingle();
 if(profileError)return fail(503);
 if(profile?.role!=="strategist")return fail(403);
 let allowed:string[]|null=null;
 if(process.env.ROTEVO_TEAM_ACCESS_ENFORCEMENT_ENABLED==="true"){
  const {data:member,error:memberError}=await admin.from("team_members").select("role,active").eq("user_id",identity.user.id).maybeSingle();
  if(memberError)return fail(503);
  if(!member||member.active!==true)return fail(403);
  if(member.role!=="admin"){
   const {data:permission,error:permissionError}=await admin.from("team_member_permissions").select("permission").eq("user_id",identity.user.id).eq("permission","projects.read").maybeSingle();
   if(permissionError)return fail(503);
   if(!permission)return fail(403);
   const {data:assignments,error:assignmentError}=await admin.from("team_project_assignments").select("project_id").eq("user_id",identity.user.id);
   if(assignmentError)return fail(503);
   allowed=(assignments??[]).map(row=>row.project_id as string);
   if(!allowed.length)return NextResponse.json({results:[]},{headers:{"Cache-Control":"no-store"}});
  }
 }
 let query=admin.from("planning_projects").select("id,title,clients(id,name,slug),tl:data->executionTimeline,ed:data->editorialCalendar,mc:data->marketingCampaigns").is("trashed_at",null).neq("status","archived");
 if(allowed!==null)query=query.in("id",allowed);
 const {data,error}=await query.order("updated_at",{ascending:false});
 if(error)return fail(503);
 const clients:unknown[]=[],tasks:unknown[]=[],contents:unknown[]=[],campaigns:unknown[]=[];
 const seen=new Set<string>();
 for(const row of (data??[]) as unknown as Row[]){
  const c=Array.isArray(row.clients)?row.clients[0]:row.clients;
  if(!c?.slug)continue;
  if(!seen.has(c.slug)){seen.add(c.slug);if(norm(c.name).includes(term))clients.push({kind:"Cliente",id:c.slug,title:c.name,context:"Ambiente do cliente",clientSlug:c.slug,projectId:row.id});}
  for(const t of list(row.tl))if(norm(t.title).includes(term))tasks.push({kind:"Tarefa",id:row.id+":"+t.id,title:String(t.title),context:c.name,clientSlug:c.slug,projectId:row.id,recordId:t.id});
  for(const e of list(row.ed))if(norm(e.title).includes(term))contents.push({kind:"Conteúdo",id:row.id+":"+e.id,title:String(e.title),context:c.name+(e.channel?" · "+String(e.channel):""),clientSlug:c.slug,projectId:row.id,recordId:e.id});
  for(const m of list(row.mc)){const title=String(m.name??m.title??"");if(norm(title).includes(term))campaigns.push({kind:"Campanha",id:row.id+":"+m.id,title:title||"Campanha",context:c.name,clientSlug:c.slug,projectId:row.id,recordId:m.id});}
 }
 const per=6;
 return NextResponse.json({results:[...clients.slice(0,per),...tasks.slice(0,per),...contents.slice(0,per),...campaigns.slice(0,per)],truncated:[clients,tasks,contents,campaigns].some(g=>g.length>per)},{headers:{"Cache-Control":"no-store, private","Vary":"Authorization"}});
}
