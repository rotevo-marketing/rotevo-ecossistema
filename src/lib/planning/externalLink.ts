/** Planejamento estrategico por link externo, armazenado no proprio projeto do cliente (sem estrutura paralela). */
export type PlanningExternalLink={url:string;title?:string;sharedWithClient:boolean;updatedAt?:string};
export function validatePlanningLink(value:unknown):PlanningExternalLink|null|undefined{
 if(value===undefined||value===null)return undefined;
 if(typeof value!=="object"||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(typeof v.url!=="string")return null;
 let u:URL;try{u=new URL(v.url.trim());}catch{return null;}
 if(u.protocol!=="https:"||u.username||u.password||u.href.length>2048)return null;
 const title=typeof v.title==="string"?v.title.trim().slice(0,120):undefined;
 return {url:u.href,...(title?{title}:{}),sharedWithClient:v.sharedWithClient===true,...(typeof v.updatedAt==="string"?{updatedAt:v.updatedAt}:{})};
}
export function readPlanningLink(data:unknown):PlanningExternalLink|undefined{
 const raw=data&&typeof data==="object"?(data as Record<string,unknown>).planningExternalLink:undefined;
 const v=validatePlanningLink(raw);return v?v:undefined;
}
