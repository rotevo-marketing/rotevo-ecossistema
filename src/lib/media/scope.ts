// Resolucao e autorizacao do escopo de um envio (planejamento, contrato, nota, recibo, avatar).
// Unica fonte para o envio intermediado (/api/assets) e o envio direto (/api/assets/direct*), para que nunca divirjam.
import {administrator,authorizeProject,failure,uuid,type Identity} from "@/lib/operations/server";
import {financeWriter} from "@/lib/operations/assets";
import type {NextResponse} from "next/server";
export type UploadScope={clientId:string|null;projectId:string|null;invoiceId:string|null};
export async function resolveUploadScope(identity:Identity,purpose:string,get:(name:string)=>unknown):Promise<UploadScope|NextResponse>{
 let clientId:string|null=null,projectId:string|null=null,invoiceId:string|null=null;
 if(purpose==="planning"){
  const id=get("projectId");if(!uuid(id)||!await authorizeProject(identity,id,true))return failure(403);
  const p=await identity.db.from("planning_projects").select("client_id").eq("id",id).is("trashed_at",null).neq("status","archived").maybeSingle();if(p.error)return failure(503);if(!p.data)return failure(404);clientId=p.data.client_id;projectId=id;
 }else if(purpose!=="avatar"||get("clientId")){
  if(!administrator(identity)&&!((purpose==="invoice"||purpose==="receipt")&&financeWriter(identity)))return failure(403);
  const id=get("clientId");if(!uuid(id))return failure(400);const c=await identity.db.from("clients").select("id").eq("id",id).is("trashed_at",null).neq("status","archived").maybeSingle();if(c.error)return failure(503);if(!c.data)return failure(404);clientId=id;
  if(purpose==="invoice"||purpose==="receipt"){
   const invoice=get("invoiceId");if(!uuid(invoice))return failure(400);
   const snapshot=await identity.caller.rpc("rotevo_finance_snapshot");if(snapshot.error||!snapshot.data?.invoices?.some((i:{id:string;client_id:string|null;direction:string})=>i.id===invoice&&i.client_id===id&&i.direction==="in"))return failure(403);invoiceId=invoice;
  }
 }
 return {clientId,projectId,invoiceId};
}
export const isScope=(v:UploadScope|NextResponse):v is UploadScope=>"clientId" in v;
