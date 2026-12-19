import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";

export const runtime="nodejs";
const fail=(status:number)=>NextResponse.json({error:"Não foi possível consultar os projetos autorizados."},{status,headers:{"Cache-Control":"no-store"}});

// Server-side administrative list, never exposed to customer accounts.
export async function GET(req:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)return fail(503);
 const header=req.headers.get("authorization");
 if(!header?.startsWith("Bearer ")||!header.slice(7).trim())return fail(401);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:identityError}=await auth.auth.getUser(header.slice(7));
 if(identityError||!identity.user)return fail(401);
 if(identity.user.app_metadata?.rotevo_password_reset_required===true)return fail(403);
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await admin.from("profiles")
   .select("role").eq("id",identity.user.id).maybeSingle();
 if(profileError)return fail(503);
 if(profile?.role!=="strategist")return fail(403);
 let allowedProjectIds:string[]|null=null;
 if(process.env.ROTEVO_TEAM_ACCESS_ENFORCEMENT_ENABLED==="true"){
  const {data:member,error:memberError}=await admin.from("team_members")
   .select("role,active").eq("user_id",identity.user.id).maybeSingle();
  if(memberError)return fail(503);
  if(!member||member.active!==true)return fail(403);
  if(member.role!=="admin"){
   const {data:permission,error:permissionError}=await admin.from("team_member_permissions")
    .select("permission").eq("user_id",identity.user.id).eq("permission","projects.read").maybeSingle();
   if(permissionError)return fail(503);
   if(!permission)return fail(403);
   const {data:assignments,error:assignmentError}=await admin.from("team_project_assignments")
    .select("project_id").eq("user_id",identity.user.id);
   if(assignmentError)return fail(503);
   allowedProjectIds=(assignments??[]).map(row=>row.project_id);
   if(allowedProjectIds.length===0)return NextResponse.json({projects:[]},{headers:{"Cache-Control":"no-store"}});
  }
 }
 const fields="id,title,slug,description,status,created_at,updated_at,clients(id,name,slug,cover_image_url)";
 const directory=req.nextUrl?.searchParams.get("view")==="directory";
 let query=admin.from("planning_projects")
   .select(directory ? fields+",coverImageUrl:data->>coverImageUrl" : fields+",data").is("trashed_at", null).neq("status","archived");
 if(allowedProjectIds!==null)query=query.in("id",allowedProjectIds);
 const {data:projects,error:projectsError}=await query.order("updated_at",{ascending:false});
 if(projectsError)return fail(503);
 const rows=(projects??[]) as unknown as Array<Record<string,unknown>>;
 const result=directory?rows.map(({coverImageUrl,...project})=>({
  ...project,data:{coverImageUrl}
 })):rows;
 return NextResponse.json({projects:result},{headers:{"Cache-Control":"no-store"}});
}
