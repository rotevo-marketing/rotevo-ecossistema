// Envio de midia pelo navegador. Ate 4 MB: rota intermediada (/api/assets). Acima: envio direto ao armazenamento
// por URL assinada temporaria (/api/assets/direct), quando habilitado no servidor. Nenhuma chave trafega aqui.
export const PROXY_LIMIT=4*1024*1024;
type Fields=Record<string,string>;
const fail=async(res:Response,fallback:string)=>{const d=await res.json().catch(()=>null);return Error(typeof d?.error==="string"?d.error:fallback);};
export async function uploadMedia(file:File,fields:Fields,token:string,fetcher:typeof fetch=fetch):Promise<{id:string;url:string;name:string}>{
 const auth={Authorization:"Bearer "+token};
 if(file.size<=PROXY_LIMIT){
  const form=new FormData();form.set("file",file);for(const [k,v] of Object.entries(fields))form.set(k,v);
  const res=await fetcher("/api/assets",{method:"POST",headers:auth,body:form});if(!res.ok)throw await fail(res,"Não foi possível enviar o arquivo.");return res.json();
 }
 const init=await fetcher("/api/assets/direct",{method:"POST",headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify({...fields,mime:file.type,size:file.size,name:file.name})});
 if(init.status===404)throw Error("Arquivos acima de 4 MB exigem o envio direto, ainda não habilitado. Use um link do Google Drive ou do YouTube.");
 if(!init.ok)throw await fail(init,"Não foi possível iniciar o envio.");
 const {uploadUrl,headers,ticket}=await init.json();
 const put=await fetcher(uploadUrl,{method:"PUT",headers,body:file});if(!put.ok)throw Error("O envio do arquivo foi recusado pelo armazenamento. Tente novamente.");
 const done=await fetcher("/api/assets/direct/complete",{method:"POST",headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify({ticket})});
 if(!done.ok)throw await fail(done,"Não foi possível concluir o envio.");return done.json();
}
