import type {SupabaseClient} from "@supabase/supabase-js";
import {accountFromRow,accountKey,legacyAccountsView,legacyLinkView,linkFromRow,planBackfill,planIsEmpty,validAccountInput,type AccountRow,type LinkRow,type RegistryAccount,type RegistryLink} from "@/lib/clientRegistry/model";
import {validatePlanningLink} from "@/lib/planning/externalLink";

const ACCOUNT_COLS="id,client_id,channel,display_name,handle,url,active,legacy_ids,source";
const LINK_COLS="id,client_id,url,title,shared_with_client,status,legacy_project_id,source";
export type RegistryState={accounts:RegistryAccount[];links:RegistryLink[];mode:"registry"|"legacy";linkConflict:boolean};
export class RegistryError extends Error{constructor(public status:number,message:string,public extra?:Record<string,unknown>){super(message);}}

async function projectsOf(db:SupabaseClient,clientId:string){
 const r=await db.from("planning_projects").select("id,data").eq("client_id",clientId).order("created_at",{ascending:true});
 if(r.error)throw new RegistryError(503,"Falha ao consultar os projetos do cliente.");
 return (r.data??[]) as {id:string;data:unknown}[];
}
async function rowsOf(db:SupabaseClient,clientId:string){
 const [a,l]=await Promise.all([db.from("client_social_accounts").select(ACCOUNT_COLS).eq("client_id",clientId).order("created_at",{ascending:true}),db.from("client_planning_links").select(LINK_COLS).eq("client_id",clientId).order("created_at",{ascending:true})]);
 if(a.error||l.error)throw new RegistryError(503,"Falha ao consultar o cadastro do cliente.");
 return {accounts:((a.data??[]) as AccountRow[]).map(accountFromRow),links:((l.data??[]) as LinkRow[]).map(linkFromRow)};
}
/** Leitura. Cliente sem nenhuma linha nas tabelas novas: fallback legado (somente leitura, nada e gravado). */
export async function loadRegistry(db:SupabaseClient,clientId:string):Promise<RegistryState>{
 const rows=await rowsOf(db,clientId);
 if(rows.accounts.length||rows.links.length)return {...rows,mode:"registry",linkConflict:rows.links.some(l=>l.status==="conflict")&&!rows.links.some(l=>l.status==="active")};
 const projects=await projectsOf(db,clientId);
 const lv=legacyLinkView(clientId,projects);
 return {accounts:legacyAccountsView(clientId,projects),links:lv.links,mode:"legacy",linkConflict:lv.conflict};
}
/**
 * Backfill de UM cliente, idempotente. Chamado antes da primeira escrita no cadastro novo (e pelo script de laboratorio),
 * para que registros legados nao sumam nem reapareçam depois. Nunca altera o JSON de origem.
 */
export async function backfillClient(db:SupabaseClient,clientId:string,dryRun=false){
 const [projects,rows]=await Promise.all([projectsOf(db,clientId),rowsOf(db,clientId)]);
 const plan=planBackfill(projects,rows.accounts,rows.links);
 if(dryRun||planIsEmpty(plan))return plan;
 for(const a of plan.accountInserts){
  const r=await db.from("client_social_accounts").insert({client_id:clientId,channel:a.channel,display_name:a.displayName,handle:a.handle,url:a.url,legacy_ids:a.legacyIds,source:"backfill"});
  if(r.error&&r.error.code!=="23505")throw new RegistryError(503,"Falha no backfill de contas.");
 }
 for(const u of plan.accountLegacyIdUpdates){const r=await db.from("client_social_accounts").update({legacy_ids:u.legacyIds}).eq("id",u.id).eq("client_id",clientId);if(r.error)throw new RegistryError(503,"Falha no backfill de contas.");}
 for(const l of plan.linkInserts){
  const r=await db.from("client_planning_links").insert({client_id:clientId,url:l.url,title:l.title,shared_with_client:l.sharedWithClient,status:l.status,legacy_project_id:l.legacyProjectId,source:"backfill"});
  if(r.error&&r.error.code!=="23505")throw new RegistryError(503,"Falha no backfill de links.");
 }
 return plan;
}
const findAccount=(accounts:RegistryAccount[],id:string)=>accounts.find(a=>a.id===id)??accounts.find(a=>a.legacyIds.includes(id));

export async function addAccount(db:SupabaseClient,clientId:string,input:unknown,userId:string){
 const v=validAccountInput(input);if(!v)throw new RegistryError(400,"Dados do perfil inválidos.");
 await backfillClient(db,clientId);
 const {accounts}=await rowsOf(db,clientId);
 const dup=accounts.find(a=>accountKey(a)===accountKey(v));
 if(dup)throw new RegistryError(409,"Este perfil já está cadastrado para o cliente.",{account:dup});
 const r=await db.from("client_social_accounts").insert({client_id:clientId,channel:v.channel,display_name:v.displayName,handle:v.handle,url:v.url,source:"app",created_by:userId}).select(ACCOUNT_COLS).single();
 if(r.error){if(r.error.code==="23505")throw new RegistryError(409,"Este perfil já está cadastrado para o cliente.");throw new RegistryError(503,"Não foi possível salvar o perfil.");}
 return accountFromRow(r.data as AccountRow);
}
export async function updateAccount(db:SupabaseClient,clientId:string,id:string,patch:{displayName?:unknown;url?:unknown;active?:unknown}){
 await backfillClient(db,clientId);
 const {accounts}=await rowsOf(db,clientId);const cur=findAccount(accounts,id);
 if(!cur)throw new RegistryError(404,"Perfil não encontrado para este cliente.");
 const upd:Record<string,unknown>={};
 if(patch.displayName!==undefined){if(typeof patch.displayName!=="string")throw new RegistryError(400,"Nome inválido.");const n=patch.displayName.trim().slice(0,120);if(!n&&!cur.handle)throw new RegistryError(400,"Informe o nome ou o username.");upd.display_name=n;}
 if(patch.url!==undefined){if(patch.url===null||patch.url==="")upd.url=null;else{const v=validAccountInput({channel:cur.channel,displayName:"x",url:patch.url});if(!v?.url)throw new RegistryError(400,"A URL deve ser HTTPS válida.");upd.url=v.url;}}
 if(patch.active!==undefined){if(typeof patch.active!=="boolean")throw new RegistryError(400,"Estado inválido.");upd.active=patch.active;}
 if(!Object.keys(upd).length)return cur;
 const r=await db.from("client_social_accounts").update(upd).eq("id",cur.id).eq("client_id",clientId).select(ACCOUNT_COLS).single();
 if(r.error){if(r.error.code==="23505")throw new RegistryError(409,"Já existe um perfil com esta identificação.");throw new RegistryError(503,"Não foi possível atualizar o perfil.");}
 return accountFromRow(r.data as AccountRow);
}
export async function setLink(db:SupabaseClient,clientId:string,input:{url?:unknown;title?:unknown;sharedWithClient?:unknown},userId:string){
 const v=validatePlanningLink({url:input.url,title:input.title,sharedWithClient:input.sharedWithClient});
 if(!v)throw new RegistryError(400,"Informe um endereço HTTPS válido, sem usuário ou senha.");
 await backfillClient(db,clientId);
 const {links}=await rowsOf(db,clientId);
 const active=links.find(l=>l.status==="active");
 if(!active&&links.some(l=>l.status==="conflict"))throw new RegistryError(409,"Há links legados em conflito. Resolva escolhendo um deles antes de cadastrar outro.");
 const body={url:v.url,title:v.title??null,shared_with_client:v.sharedWithClient};
 const r=active?await db.from("client_planning_links").update(body).eq("id",active.id).eq("client_id",clientId).select(LINK_COLS).single()
  :await db.from("client_planning_links").insert({...body,client_id:clientId,status:"active",source:"app",created_by:userId}).select(LINK_COLS).single();
 if(r.error)throw new RegistryError(503,"Não foi possível salvar o link.");
 return linkFromRow(r.data as LinkRow);
}
export async function removeLink(db:SupabaseClient,clientId:string){
 await backfillClient(db,clientId);
 const r=await db.from("client_planning_links").update({status:"removed",shared_with_client:false}).eq("client_id",clientId).eq("status","active").select("id");
 if(r.error)throw new RegistryError(503,"Não foi possível remover o link.");
 return {removed:r.data?.length??0};
}
export async function resolveLinkConflict(db:SupabaseClient,clientId:string,ref:string){
 // ref: id do link ou "legacy:<projeto>" (cliente ainda em modo legado: registra os conflitos antes de resolver).
 await backfillClient(db,clientId);
 const {links}=await rowsOf(db,clientId);
 const chosen=links.find(l=>(l.id===ref||(ref.startsWith("legacy:")&&l.legacyProjectId===ref.slice(7)))&&l.status==="conflict");
 const id=chosen?.id??"";
 if(!chosen)throw new RegistryError(404,"Link em conflito não encontrado.");
 if(links.some(l=>l.status==="active"))throw new RegistryError(409,"Já existe um link ativo.");
 const d=await db.from("client_planning_links").update({status:"discarded",shared_with_client:false}).eq("client_id",clientId).eq("status","conflict").neq("id",id);
 if(d.error)throw new RegistryError(503,"Não foi possível resolver o conflito.");
 const r=await db.from("client_planning_links").update({status:"active"}).eq("id",id).eq("client_id",clientId).select(LINK_COLS).single();
 if(r.error)throw new RegistryError(503,"Não foi possível resolver o conflito.");
 return linkFromRow(r.data as LinkRow);
}

/**
 * Validacao de servidor para o conteudo editorial: a conta escolhida precisa pertencer ao cliente do projeto,
 * ao canal do conteudo e (para nova selecao) estar ativa. Retorna null se valido, ou mensagem de erro.
 */
export async function validatePublicationProfile(db:SupabaseClient,clientId:string,channel:unknown,profile:unknown,projectData:unknown):Promise<string|null>{
 if(profile===undefined||profile===null)return null;
 if(typeof profile!=="object"||Array.isArray(profile))return "Perfil da publicação inválido.";
 const p=profile as Record<string,unknown>;
 if(typeof channel!=="string"||(p.channel!==undefined&&p.channel!==channel))return "O perfil não corresponde ao canal do conteúdo.";
 if(typeof p.accountId!=="string"||!p.accountId)return "Selecione um perfil cadastrado do cliente.";
 const rows=await rowsOf(db,clientId);
 let account:RegistryAccount|undefined;
 if(rows.accounts.length)account=findAccount(rows.accounts,p.accountId);
 else account=findAccount(legacyAccountsView(clientId,[{id:"",data:projectData}]),p.accountId);
 if(!account)return "O perfil selecionado não pertence a este cliente.";
 if(account.channel!==channel)return "O perfil selecionado não pertence a este canal.";
 if(!account.active)return "Perfil inativo não pode ser usado em novos conteúdos.";
 return null;
}
