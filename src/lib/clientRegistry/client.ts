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
 invalidateRegistry(clientId);
 return body as T;
}
/* Cache curto por cliente: abas da ficha que leem o mesmo cadastro reutilizam a resposta (sem pedidos redundantes).
 * Após qualquer escrita, reload() força nova leitura; o servidor continua sendo a fonte de verdade. */
const FRESH_MS=15000;
const cache=new Map<string,{view:RegistryView;at:number}>();
export function invalidateRegistry(clientId:string){cache.delete(clientId);}
const inflight=new Map<string,Promise<RegistryView>>();
function loadShared(clientId:string,force:boolean):Promise<RegistryView>{
 const hit=cache.get(clientId);
 if(!force&&hit&&Date.now()-hit.at<FRESH_MS)return Promise.resolve(hit.view);
 const pending=inflight.get(clientId);
 if(pending)return pending;
 const promise=fetchRegistry(clientId).then(view=>{cache.set(clientId,{view,at:Date.now()});return view;}).finally(()=>{inflight.delete(clientId);});
 inflight.set(clientId,promise);
 return promise;
}
/** Carrega o cadastro do cliente (contas e link). reload() atualiza depois de uma escrita. */
export function useClientRegistry(clientId:string|undefined){
 const [view,setView]=useState<RegistryView|null>(()=>clientId?cache.get(clientId)?.view??null:null);const [error,setError]=useState("");
 const reload=useCallback(async()=>{
  if(!clientId){setView(null);return null;}
  try{const v=await loadShared(clientId,true);setView(v);setError("");return v;}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar.");return null;}
 },[clientId]);
 useEffect(()=>{
  if(!clientId)return;
  let active=true;
  loadShared(clientId,false).then(v=>{if(active){setView(v);setError("");}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Falha ao carregar.");});
  return()=>{active=false;};
 },[clientId]);
 return {view,error,reload};
}
