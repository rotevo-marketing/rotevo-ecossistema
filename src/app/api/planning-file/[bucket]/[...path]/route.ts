import {NextResponse} from "next/server";
import {isPlanningBucket,planningReadUrl,safePlanningPath} from "@/lib/media/planningPublic";
export const runtime="nodejs";
// Substitui as URLs publicas antigas dos buckets de planejamento: redireciona a uma URL assinada curta do R2.
export async function GET(_request:Request,ctx:{params:Promise<{bucket:string;path:string[]}>}){
 const {bucket,path}=await ctx.params;
 const rel=safePlanningPath((path??[]).map(s=>decodeURIComponent(s)).join("/"));
 if(!isPlanningBucket(bucket)||!rel)return new NextResponse(null,{status:404});
 const url=planningReadUrl(bucket,rel);if(!url)return new NextResponse(null,{status:404});
 return new NextResponse(null,{status:302,headers:{Location:url,"Cache-Control":"private, max-age=300","Referrer-Policy":"no-referrer"}});
}
