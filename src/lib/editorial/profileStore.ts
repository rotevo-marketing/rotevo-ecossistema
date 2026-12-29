import {supabase} from "@/lib/supabase";
import type {SocialAccount} from "@/lib/editorial/profile";
type Proj={id:string;updated_at:string;data:Record<string,unknown>|null};
/** Grava o cadastro de perfis (data.socialProfiles) pela rota administrativa existente. Não altera nenhuma outra chave do projeto. */
export async function saveSocialProfiles(project:Proj,registry:Record<string,SocialAccount[]>):Promise<{data:Record<string,unknown>;updated_at:string}>{
 const {data:session}=await supabase.auth.getSession();const token=session.session?.access_token;
 if(!token)throw Error("Sessão expirada. Entre novamente.");
 const clean:Record<string,SocialAccount[]>={};for(const [k,v] of Object.entries(registry))if(v.length)clean[k]=v;
 const payload={...(project.data??{})} as Record<string,unknown>;
 if(Object.keys(clean).length)payload.socialProfiles=clean;else delete payload.socialProfiles;
 const r=await fetch("/api/admin/project/update",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({projectId:project.id,expectedUpdatedAt:project.updated_at,data:payload}),cache:"no-store"});
 if(r.status===409)throw Error("O projeto foi alterado em outra sessão. Atualize a página.");
 if(!r.ok)throw Error("Não foi possível salvar os perfis. Confira as permissões.");
 const res=await r.json();return {data:res.project.data as Record<string,unknown>,updated_at:res.project.updated_at as string};
}
