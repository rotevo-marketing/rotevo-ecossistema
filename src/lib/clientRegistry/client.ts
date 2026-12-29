"use client";
import {useCallback,useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
import type {RegistryAccount,RegistryLink} from "@/lib/clientRegistry/model";
export type RegistryView={accounts:RegistryAccount[];links:RegistryLink[];mode:"registry"|"legacy";linkConflict:boolean};
async function token(){const {data}=await supabase.auth.getSession();const t=data.session?.access_token;if(!t)throw Error("Sessão expirada. Entre novamente.");return t;}
export class RegistryRequestError extends Error{constructor(public status:number,message:string,public body?:Record<string,unknown>){super(message);}}
export async function fetchRegistry(clientId:string):Promise<RegistryView>{
 const r=await fetch("/api/admin/client-registry?clientId="+encodeURIComponent(clientId),{headers:{Authorization:"Bearer "+await token()},cache:"no-store"});
 if(!r.ok)throw new RegistryRequestError(r.status,"Não foi possível carregar o cadastro do cliente.");
 return await r.json() as RegistryView;
}
export async function registryOp<T=Record<string,unknown>>(clientId:string,payload:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/admin/client-registry",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await token()},body:JSON.stringify({clientId,...payload}),cache:"no-store"});
 const body=await r.json().catch(()=>({})) as Record<string,unknown>;
 if(!r.ok)throw new RegistryRequestError(r.status,typeof body.error==="string"?body.error:"Não foi possível salvar. Confira as permissões.",body);
 return body as T;
}
/** Carrega o cadastro do cliente (contas e link). reload() atualiza depois de uma escrita. */
export function useClientRegistry(clientId:string|undefined){
 const [view,setView]=useState<RegistryView|null>(null);const [error,setError]=useState("");
 const reload=useCallback(async()=>{
  if(!clientId){setView(null);return null;}
  try{const v=await fetchRegistry(clientId);setView(v);setError("");return v;}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar.");return null;}
 },[clientId]);
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{void reload();},[reload]);
 return {view,error,reload};
}
