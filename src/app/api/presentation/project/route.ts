import {directoryClientAccess} from "@/lib/operations/directoryAccess";
import {workspaceForClient, type PortalModule} from "@/lib/operations/model";
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {projectForActivePresentation,type PresentationProjectRow} from "@/lib/security/projectForPresentation";
export const runtime="nodejs";
const fail=(status:number)=>NextResponse.json({error:"Não foi possível acessar a apresentação autorizada."},{status,headers:{"Cache-Control":"no-store"}});
export async function GET(req:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)return fail(503);
 const header=req.headers.get("authorization");
 if(!header?.startsWith("Bearer ")||!header.slice(7).trim())return fail(401);
 const slug=req.nextUrl.searchParams.get("slug");
 if(!slug||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>180)return fail(400);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:identityError}=await auth.auth.getUser(header.slice(7));
 if(identityError||!identity.user)return fail(401);
 if(identity.user.app_metadata?.rotevo_password_reset_required===true)return fail(403);
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await admin.from("profiles")
 .select("role,client_id").eq("id",identity.user.id).maybeSingle();
 if(profileError)return fail(503);
 if(!profile||!["client","strategist"].includes(profile.role))return fail(403);
 if(profile.role==="client"){const availability=await directoryClientAccess(admin,profile.client_id);if(availability!==200)return fail(availability);}
 const {data:project,error:projectError}=await admin.from("planning_projects")
 .select("id,client_id,title,slug,description,status,data,clients(id,name,slug)")
 .eq("slug",slug).is("trashed_at",null).neq("status","archived").maybeSingle();
 if(projectError)return fail(503);
 if(!project)return fail(404);
 if(profile.role==="client"&&(!profile.client_id||profile.client_id!==project.client_id))return fail(404);
 if(profile.role==="strategist"&&process.env.ROTEVO_TEAM_ACCESS_ENFORCEMENT_ENABLED==="true"){
  const {data:member,error:memberError}=await admin.from("team_members").select("role,active").eq("user_id",identity.user.id).maybeSingle();
  if(memberError)return fail(503);
  if(!member||member.active!==true)return fail(403);
  if(member.role!=="admin"){
   const {data:assignment,error:assignmentError}=await admin.from("team_project_assignments").select("project_id").eq("user_id",identity.user.id).eq("project_id",project.id).maybeSingle();
   if(assignmentError)return fail(503);
   if(!assignment)return fail(404);
   const {data:permission,error:permissionError}=await admin.from("team_member_permissions").select("permission").eq("user_id",identity.user.id).eq("permission","projects.read").maybeSingle();
   if(permissionError)return fail(503);
   if(!permission)return fail(403);
  }
 }
 let clientModules: PortalModule[] | undefined;
 if(profile.role==="client"){
  const workspace=await admin.from("client_workspaces").select("data").eq("client_id",profile.client_id).maybeSingle();
  if(workspace.error)return fail(503);
  clientModules=workspaceForClient(workspace.data?.data).modules;
  if(!clientModules.includes("planning"))return fail(404);
 }
 const projected=projectForActivePresentation(project as PresentationProjectRow,profile.role==="strategist",clientModules);
 if(!projected)return fail(404);
 // Fonte principal: cadastro relacional do cliente. Cliente sem nenhuma linha usa o JSON legado (somente leitura);
 // link removido/oculto no cadastro novo nunca reaparece pelo legado, e links em conflito nao sao exibidos.
 const {data:linkRows,error:linkError}=await admin.from("client_planning_links").select("url,title,shared_with_client,status").eq("client_id",project.client_id);
 if(linkError)return fail(503);
 let link:{url:string;title?:string;sharedWithClient:boolean}|null=null;
 if(linkRows&&linkRows.length){
  const active=linkRows.find(r=>r.status==="active");
  link=active&&typeof active.url==="string"&&active.url.startsWith("https://")?{url:active.url,title:active.title??undefined,sharedWithClient:active.shared_with_client===true}:null;
 }else{
  const rawLink=(project.data as Record<string,unknown>|null)?.planningExternalLink as {url?:unknown;title?:unknown;sharedWithClient?:unknown}|undefined;
  link=rawLink&&typeof rawLink.url==="string"&&rawLink.url.startsWith("https://")?{url:rawLink.url,title:typeof rawLink.title==="string"?rawLink.title:undefined,sharedWithClient:rawLink.sharedWithClient===true}:null;
 }
 const planningLink=link&&(profile.role==="strategist"||link.sharedWithClient)?{url:link.url,title:link.title??null}:null;
 return NextResponse.json({project:projected,planningLink},{headers:{"Cache-Control":"no-store"}});
}
