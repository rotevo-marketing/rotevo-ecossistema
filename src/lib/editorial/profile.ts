/**
 * Perfis sociais. Duas camadas:
 *  - Cadastro do cliente (somente equipe): tabela client_social_accounts (fonte principal); project.data.socialProfiles[canal] é o formato legado, lido só como fallback/backfill
 *  - Instantâneo no conteúdo: item.publicationProfile (é o que o Portal do Cliente enxerga).
 * Nada é inventado: sem cadastro nem informação no conteúdo, a identificação volta ao nome do cliente.
 */
export type SocialAccount={id:string;displayName?:string;handle?:string;url?:string};
export type PublicationProfile={channel?:string;accountId?:string;displayName?:string;handle?:string;url?:string};
const text=(v:unknown,max=160)=>typeof v==="string"?v.trim().slice(0,max):"";
export const cleanHandle=(v:unknown)=>text(v,60).replace(/^@+/,"").replace(/\s+/g,"");
export function validProfileUrl(value:unknown):string{
 const raw=text(value,2048);if(!raw)return "";
 try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return "";}
}
export function readSocialAccounts(data:unknown,channel:string|undefined):SocialAccount[]{
 const d=(data&&typeof data==="object"?data:{}) as Record<string,unknown>;
 const reg=d.socialProfiles&&typeof d.socialProfiles==="object"&&!Array.isArray(d.socialProfiles)?(d.socialProfiles as Record<string,unknown>):{};
 const list=Array.isArray(reg[channel??""])?(reg[channel??""] as unknown[]):[];
 const out:SocialAccount[]=[];
 for(const raw of list){
  if(!raw||typeof raw!=="object")continue;const r=raw as Record<string,unknown>;
  const id=text(r.id,60);if(!id)continue;
  const displayName=text(r.displayName),handle=cleanHandle(r.handle),url=validProfileUrl(r.url);
  if(displayName||handle)out.push({id,displayName,handle,url});
 }
 return out;
}
export function readAllSocialAccounts(data:unknown):Record<string,SocialAccount[]>{
 const d=(data&&typeof data==="object"?data:{}) as Record<string,unknown>;
 const reg=d.socialProfiles&&typeof d.socialProfiles==="object"&&!Array.isArray(d.socialProfiles)?Object.keys(d.socialProfiles as object):[];
 const out:Record<string,SocialAccount[]>={};for(const k of reg){const a=readSocialAccounts(data,k);if(a.length)out[k]=a;}return out;
}
export const profileLabel=(p:{displayName?:string;handle?:string}|undefined|null)=>p?(p.handle?"@"+cleanHandle(p.handle):(p.displayName??"")):"";
export const newAccountId=()=>"sp_"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
/** Nome exibido na publicação: instantâneo do conteúdo > cadastro do cliente (única conta do canal) > nome do cliente. */
export function resolveSocialProfile(data:unknown,channel:string|undefined,fallbackName:string,snapshot?:PublicationProfile|null,registryAccounts?:SocialAccount[]):string{
 if(snapshot&&(!snapshot.channel||snapshot.channel===channel)){const l=profileLabel(snapshot);if(l)return l;}
 const accounts=registryAccounts??readSocialAccounts(data,channel);
 if(accounts.length===1){const l=profileLabel(accounts[0]);if(l)return l;}
 return fallbackName;
}
