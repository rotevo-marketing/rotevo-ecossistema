import type {SupabaseClient} from "@supabase/supabase-js";

// Pausing an engagement preserves the portal. Archived or trashed companies
// retain their Auth association and business data while access is suspended.
export async function directoryClientAccess(db:SupabaseClient, clientId:string|null):Promise<200|403|503>{
 if(!clientId)return 403;
 const result=await db.from("clients").select("id").eq("id",clientId).is("trashed_at",null).neq("status","archived").maybeSingle();
 if(result.error)return 503;
 return result.data?200:403;
}
