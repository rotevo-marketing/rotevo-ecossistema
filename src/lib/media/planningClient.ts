import {supabase} from "@/lib/supabase";
/** Envia ao R2 por URL assinada. Devolve null quando o R2 nao esta ativo (404) para o chamador usar o Supabase. */
export async function uploadViaR2(bucket:string,path:string,file:File,fetcher:typeof fetch=fetch):Promise<{url:string;path:string}|null>{
 const session=(await supabase.auth.getSession()).data.session;if(!session)return null;
 const init=await fetcher("/api/planning-upload",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({bucket,path,mime:file.type,size:file.size})});
 if(init.status===404)return null;
 if(!init.ok){const d=await init.json().catch(()=>null);throw new Error(typeof d?.error==="string"?d.error:"Não foi possível iniciar o envio.");}
 const {uploadUrl,headers,publicUrl}=await init.json();
 const put=await fetcher(uploadUrl,{method:"PUT",headers,body:file});
 if(!put.ok)throw new Error("O envio do arquivo foi recusado pelo armazenamento. Tente novamente.");
 return {url:publicUrl,path};
}
