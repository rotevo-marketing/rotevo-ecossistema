import {cleanHandle,readAllSocialAccounts,validProfileUrl} from "@/lib/editorial/profile";
import {readPlanningLink} from "@/lib/planning/externalLink";
import {editorialChannels} from "@/lib/editorial/channels";

/**
 * Cadastro relacional do cliente (Ajuste 03C - arquitetura relacional).
 * Fonte principal de escrita: tabelas client_social_accounts e client_planning_links.
 * O JSON legado (planning_projects.data) so e lido para fallback (cliente sem nenhuma linha) e para backfill.
 */
export type RegistryAccount={id:string;clientId:string;channel:string;displayName:string;handle:string;url:string|null;active:boolean;legacyIds:string[];source:"app"|"backfill"|"legacy"};
export type RegistryLink={id:string;clientId:string;url:string;title:string|null;sharedWithClient:boolean;status:"active"|"removed"|"conflict"|"discarded";legacyProjectId:string|null;source:"app"|"backfill"};
export type AccountRow={id:string;client_id:string;channel:string;display_name:string;handle:string;url:string|null;active:boolean;legacy_ids:string[]|null;source:string};
export type LinkRow={id:string;client_id:string;url:string;title:string|null;shared_with_client:boolean;status:string;legacy_project_id:string|null;source:string};
export const accountFromRow=(r:AccountRow):RegistryAccount=>({id:r.id,clientId:r.client_id,channel:r.channel,displayName:r.display_name,handle:r.handle,url:r.url,active:r.active,legacyIds:r.legacy_ids??[],source:r.source==="backfill"?"backfill":"app"});
export const linkFromRow=(r:LinkRow):RegistryLink=>({id:r.id,clientId:r.client_id,url:r.url,title:r.title,sharedWithClient:r.shared_with_client,status:(["active","removed","conflict","discarded"].includes(r.status)?r.status:"removed") as RegistryLink["status"],legacyProjectId:r.legacy_project_id,source:r.source==="backfill"?"backfill":"app"});

export const channelAllowed=(value:unknown):value is string=>typeof value==="string"&&editorialChannels.some(c=>c.value===value);
/** Identidade da conta: canal + username (ou nome quando nao ha username). Igual ao indice unico do banco. */
export const accountKey=(a:{channel:string;handle?:string;displayName?:string})=>a.channel.trim().toLowerCase()+"|"+(a.handle?"h:"+a.handle.toLowerCase():"n:"+(a.displayName??"").trim().toLowerCase());

export type AccountInput={channel:string;displayName:string;handle:string;url:string|null};
/** Normaliza e valida a entrada; null = invalida. */
export function validAccountInput(v:unknown):AccountInput|null{
 if(!v||typeof v!=="object"||Array.isArray(v))return null;const r=v as Record<string,unknown>;
 if(!channelAllowed(r.channel))return null;
 const displayName=typeof r.displayName==="string"?r.displayName.trim().slice(0,120):"";
 if(r.displayName!==undefined&&typeof r.displayName!=="string")return null;
 const rawHandle=typeof r.handle==="string"?r.handle:"";if(r.handle!==undefined&&typeof r.handle!=="string")return null;
 const handle=cleanHandle(rawHandle);if(rawHandle.trim()&&!handle)return null;
 if(!handle&&!displayName)return null;
 let url:string|null=null;
 if(typeof r.url==="string"&&r.url.trim()){url=validProfileUrl(r.url);if(!url)return null;}else if(r.url!==undefined&&r.url!==null&&r.url!=="")return null;
 return {channel:r.channel,displayName,handle,url};
}

type Proj={id:string;data:unknown};
export type BackfillPlan={
 accountInserts:{channel:string;displayName:string;handle:string;url:string|null;legacyIds:string[]}[];
 accountLegacyIdUpdates:{id:string;legacyIds:string[]}[];
 linkInserts:{url:string;title:string|null;sharedWithClient:boolean;status:"active"|"conflict";legacyProjectId:string}[];
 report:{accountDuplicates:number;accountsSkippedExisting:number;linkConflict:boolean;linkSkippedExisting:boolean;legacyLinks:number};
};
/**
 * Plano de backfill para UM cliente. Puro e idempotente: reexecutar com o estado resultante nao gera nada novo.
 * Nunca remove nem altera dados de origem. Nunca escolhe um link arbitrariamente quando ha mais de um distinto.
 * Contas inativas/removidas no cadastro novo continuam existindo como linha e por isso nao sao recriadas.
 */
export function planBackfill(projects:Proj[],accounts:RegistryAccount[],links:RegistryLink[]):BackfillPlan{
 const plan:BackfillPlan={accountInserts:[],accountLegacyIdUpdates:[],linkInserts:[],report:{accountDuplicates:0,accountsSkippedExisting:0,linkConflict:false,linkSkippedExisting:false,legacyLinks:0}};
 const byKey=new Map(accounts.map(a=>[accountKey(a),a]));
 const knownLegacy=new Set(accounts.flatMap(a=>a.legacyIds));
 const pendingNew=new Map<string,BackfillPlan["accountInserts"][number]>();
 const pendingUpd=new Map<string,Set<string>>();
 for(const p of projects){
  const reg=readAllSocialAccounts(p.data);
  for(const [channel,list] of Object.entries(reg)){
   if(!channelAllowed(channel))continue;
   for(const a of list){
    const key=accountKey({channel,handle:a.handle,displayName:a.displayName});
    const existing=byKey.get(key);
    if(existing){
     if(knownLegacy.has(a.id)){plan.report.accountsSkippedExisting++;continue;}
     if(!existing.legacyIds.includes(a.id)){const s=pendingUpd.get(existing.id)??new Set(existing.legacyIds);s.add(a.id);pendingUpd.set(existing.id,s);knownLegacy.add(a.id);}
     plan.report.accountDuplicates++;continue;
    }
    const pending=pendingNew.get(key);
    if(pending){if(!pending.legacyIds.includes(a.id))pending.legacyIds.push(a.id);plan.report.accountDuplicates++;continue;}
    const ins={channel,displayName:a.displayName??"",handle:a.handle??"",url:a.url||null,legacyIds:[a.id]};
    pendingNew.set(key,ins);plan.accountInserts.push(ins);
   }
  }
 }
 for(const [id,s] of pendingUpd)plan.accountLegacyIdUpdates.push({id,legacyIds:[...s]});
 // Links: se o cliente ja tem qualquer linha de link, o cadastro novo e a fonte; nada e importado.
 if(links.length){plan.report.linkSkippedExisting=true;return plan;}
 const found:{url:string;title:string|null;shared:boolean;projectId:string}[]=[];
 for(const p of projects){const l=readPlanningLink(p.data);if(l)found.push({url:l.url,title:l.title??null,shared:l.sharedWithClient,projectId:p.id});}
 plan.report.legacyLinks=found.length;
 const byUrl=new Map<string,{url:string;title:string|null;shared:boolean;projectId:string}>();
 for(const f of found){const cur=byUrl.get(f.url);if(!cur)byUrl.set(f.url,{...f});else cur.shared=cur.shared&&f.shared;}
 const distinct=[...byUrl.values()];
 if(distinct.length===1)plan.linkInserts.push({url:distinct[0].url,title:distinct[0].title,sharedWithClient:distinct[0].shared,status:"active",legacyProjectId:distinct[0].projectId});
 else if(distinct.length>1){plan.report.linkConflict=true;for(const d of distinct)plan.linkInserts.push({url:d.url,title:d.title,sharedWithClient:d.shared,status:"conflict",legacyProjectId:d.projectId});}
 return plan;
}
export const planIsEmpty=(p:BackfillPlan)=>!p.accountInserts.length&&!p.accountLegacyIdUpdates.length&&!p.linkInserts.length;

/** Leitura em modo legado (cliente sem nenhuma linha nas tabelas novas): contas derivadas do JSON, somente leitura. */
export function legacyAccountsView(clientId:string,projects:Proj[]):RegistryAccount[]{
 const plan=planBackfill(projects,[],[]);
 return plan.accountInserts.map(a=>({id:a.legacyIds[0],clientId,channel:a.channel,displayName:a.displayName,handle:a.handle,url:a.url,active:true,legacyIds:a.legacyIds,source:"legacy"}));
}
export function legacyLinkView(clientId:string,projects:Proj[]):{links:RegistryLink[];conflict:boolean}{
 const plan=planBackfill(projects,[],[]);
 return {conflict:plan.report.linkConflict,links:plan.linkInserts.map(l=>({id:"legacy:"+l.legacyProjectId,clientId,url:l.url,title:l.title,sharedWithClient:l.sharedWithClient,status:l.status,legacyProjectId:l.legacyProjectId,source:"backfill" as const}))};
}
