"use client";
import {supabase} from "@/lib/supabase";
export class RequestError extends Error {status:number;constructor(message:string,status:number){super(message);this.status=status;this.name="RequestError";}}
const pendingReads=new Map<string,Promise<unknown>>();
async function sendRequest(path:string,method:string,token:string,body?:unknown){
 const r=await fetch(path,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),cache:"no-store"});
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw new RequestError(typeof data?.error==="string"?data.error:requestFailureMessage(r.status),r.status);
 if(method!=="GET"&&typeof window!=="undefined")window.dispatchEvent(new Event("rotevo:operational-change"));
 return data;
}

export async function request<T=unknown>(path:string,method="GET",body?:unknown):Promise<T>{
 const session=await supabase.auth.getSession();
 const token=session.data.session?.access_token;
 if(session.error||!token)throw Error("Sessão expirada. Entre novamente.");
 if(method!=="GET"||body!==undefined)return sendRequest(path,method,token,body);
 const key=token+" "+path;
 const existing=pendingReads.get(key);
 if(existing)return existing as Promise<T>;
 const pending=sendRequest(path,method,token).finally(()=>pendingReads.delete(key));
 pendingReads.set(key,pending);
 return pending;
}

export function requestFailureMessage(status:number):string {
 const messages:Record<number,string>={
  400:"A solicitação contém dados inválidos. Seu rascunho continua nesta página.",
  401:"Sessão expirada. Entre novamente antes de salvar.",
  403:"Seu acesso não permite salvar este documento.",
  409:"O projeto mudou em outra sessão. Preserve seu rascunho antes de recarregar.",
  413:"O documento excede o tamanho permitido para envio. Divida o conteúdo em documentos menores.",
  429:"Muitas solicitações. Aguarde um momento antes de salvar novamente.",
 };
 return messages[status]??`O servidor não conseguiu concluir o salvamento (HTTP ${status}). Seu rascunho continua nesta página. Tente novamente; se persistir, informe este código ao suporte.`;
}
