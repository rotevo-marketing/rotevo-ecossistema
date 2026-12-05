import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {validEcosystemDocumentTransition} from "@/lib/security/ecosystemDocumentTransitions";
import {validExecutionDependencies} from "@/lib/security/executionDependencyValidation";
import { isPlanningV5 } from "@/lib/planning/v5";
import {ecosystemDocuments} from "@/data/ecosystem2027";
export const runtime="nodejs";
const fail=(status:number)=>NextResponse.json({error:"Não foi possível criar o planejamento autorizado."},{status,headers:{"Cache-Control":"no-store"}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(req:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!anon||!secret)return fail(503);
 const header=req.headers.get("authorization");
 if(!header?.startsWith("Bearer ")||!header.slice(7).trim())return fail(401);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:identityError}=await auth.auth.getUser(header.slice(7));
 if(identityError||!identity.user)return fail(401);
 if(identity.user.app_metadata?.rotevo_password_reset_required===true)return fail(403);
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:profile,error:profileError}=await admin.from("profiles").select("role").eq("id",identity.user.id).maybeSingle();
 if(profileError)return fail(503);
 if(profile?.role!=="strategist")return fail(403);
 let body:unknown;
 try{body=await req.json();}catch{return fail(400);}
 if(!body||typeof body!=="object"||Array.isArray(body))return fail(400);
 const b=body as Record<string,unknown>;
 const newCompany=b.client_id==null;
 if((!newCompany&&(typeof b.client_id!=="string"||!uuid.test(b.client_id)))||
 (newCompany&&(typeof b.client_name!=="string"||b.client_name.trim().length<3||b.client_name.length>180||
 typeof b.client_slug!=="string"||b.client_slug.length>65||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.client_slug)))||
 (!newCompany&&(b.client_name!==undefined||b.client_slug!==undefined))||typeof b.title!=="string"||!b.title.trim()||b.title.length>180||
 typeof b.slug!=="string"||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug)||b.slug.length>180||
 (b.description!==null&&b.description!==undefined&&(typeof b.description!=="string"||b.description.length>2000))||
 b.status!=="draft"||!b.data||typeof b.data!=="object"||Array.isArray(b.data)||
 Object.keys(b).some(key=>!["client_id","client_name","client_slug","title","slug","description","status","data"].includes(key)))return fail(400);
 const payload=b.data as Record<string,unknown>;
 const v5=isPlanningV5(payload);
 if (v5) {
  if (Object.keys(payload).some(key => key !== "planningStructureVersion" && key !== "coverImageUrl") ||
      (payload.coverImageUrl != null && (typeof payload.coverImageUrl !== "string" || payload.coverImageUrl.length > 2048))) return fail(400);
 } else {
  if (newCompany || payload.planningStructureVersion !== undefined) return fail(400);
  const ecosystem=payload.ecosystem2027;
  if(!ecosystem||typeof ecosystem!=="object"||Array.isArray(ecosystem)||payload.selectedModules!==undefined||payload.moduleContent!==undefined||payload.modules!==undefined)return fail(400);
  const eco=ecosystem as Record<string,unknown>;
  const selected=eco.selectedDocumentCodes,presented=eco.presentedDocumentCodes;
  const allowedCodes=new Set(ecosystemDocuments.filter(doc=>!doc.area.startsWith("00 ")).map(doc=>doc.code));
  if(eco.version!==1||!Array.isArray(selected)||selected.length===0||selected.length>100||
  !selected.every(code=>typeof code==="string"&&allowedCodes.has(code))||
  new Set(selected).size!==selected.length||!Array.isArray(presented)||presented.length>100||
  !presented.every(code=>typeof code==="string"&&selected.includes(code))||
  new Set(presented).size!==presented.length)return fail(400);
  if(!validEcosystemDocumentTransition({ecosystem2027:{version:1}},payload)||!validExecutionDependencies(payload))return fail(400);
 }
 if(v5 || process.env.ROTEVO_TEAM_ACCESS_ENFORCEMENT_ENABLED==="true"){
  // New project has no assignment yet: only an active team administrator may create it.
  const {data:member,error:memberError}=await admin.from("team_members")
   .select("role,active").eq("user_id",identity.user.id).maybeSingle();
  if(memberError)return fail(503);
  if(!member||member.active!==true||member.role!=="admin")return fail(403);
 }
 if(v5){
  const {data:project,error}=await admin.rpc("rotevo_create_v5_draft",{
   p_client_id:b.client_id??null,p_client_name:newCompany?String(b.client_name).trim():null,
   p_client_slug:b.client_slug??null,p_title:b.title.trim(),p_slug:b.slug,
   p_description:b.description??null,p_data:payload,
  });
  if(error?.code==="23505")return NextResponse.json({error:"Já existe um cliente ou planejamento com esses identificadores."},{status:409,headers:{"Cache-Control":"no-store"}});
  if(error?.code==="P0002")return NextResponse.json({error:"O cliente selecionado não está disponível para novos planejamentos."},{status:404,headers:{"Cache-Control":"no-store"}});
  if(error)return fail(503);
  return NextResponse.json({project},{status:201,headers:{"Cache-Control":"no-store"}});
 }
 const {data:client,error:clientError}=await admin.from("clients").select("id").eq("id",b.client_id).is("trashed_at",null).neq("status","archived").maybeSingle();
 if(clientError)return fail(503);
 if(!client)return fail(404);
 const {data:project,error:createError}=await admin.from("planning_projects").insert({
  client_id:b.client_id,title:b.title.trim(),slug:b.slug,description:b.description??null,status:"draft",data:b.data
 }).select("id").single();
 if(createError)return fail(createError.code==="23505"?409:503);
 return NextResponse.json({project},{status:201,headers:{"Cache-Control":"no-store"}});
}
