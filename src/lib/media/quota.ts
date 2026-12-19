// Controle de consumo de midia armazenada (leve). Limites globais e individuais configuraveis por ambiente.
// Bloqueia novos envios ao atingir o teto; nunca apaga nem move arquivos existentes.
type Env=Record<string,string|undefined>;
export type MediaCaps={globalBytes:number;clientBytes:number;projectBytes:number;warnRatio:number};
export type MediaUsage={global_bytes:number;global_count:number;r2_bytes:number;client_bytes:number;project_bytes:number};
const gb=(v:string|undefined,d:number)=>{const n=Number(v);return Math.round((Number.isFinite(n)&&n>0&&n<=100000?n:d)*1024*1024);};
export function mediaCaps(env:Env=process.env):MediaCaps{
 // Padroes conservadores: abaixo da camada gratuita de 10 GB do R2, com folga para backups e historico.
 return {globalBytes:gb(env.ROTEVO_MEDIA_GLOBAL_CAP_MB,8192),clientBytes:gb(env.ROTEVO_MEDIA_CLIENT_CAP_MB,1024),projectBytes:gb(env.ROTEVO_MEDIA_PROJECT_CAP_MB,512),warnRatio:0.8};
}
const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:0;
export function readUsage(raw:unknown):MediaUsage|null{
 if(!raw||typeof raw!=="object")return null;const r=raw as Record<string,unknown>;
 return {global_bytes:num(r.global_bytes),global_count:num(r.global_count),r2_bytes:num(r.r2_bytes),client_bytes:num(r.client_bytes),project_bytes:num(r.project_bytes)};
}
/** Decide se um novo arquivo cabe nos tres limites. Retorna a mensagem em portugues quando nao cabe. */
export function quotaDecision(usage:MediaUsage,size:number,caps:MediaCaps,scope:{hasClient:boolean;hasProject:boolean}):{ok:true}|{ok:false;reason:string}{
 if(usage.global_bytes+size>caps.globalBytes)return {ok:false,reason:"O limite global de armazenamento de mídias foi atingido. Use um link do Google Drive ou do YouTube ou peça a revisão dos limites."};
 if(scope.hasClient&&usage.client_bytes+size>caps.clientBytes)return {ok:false,reason:"O limite de armazenamento deste cliente foi atingido. Use um link externo para materiais pesados."};
 if(scope.hasProject&&usage.project_bytes+size>caps.projectBytes)return {ok:false,reason:"O limite de armazenamento deste projeto foi atingido. Use um link externo para materiais pesados."};
 return {ok:true};
}
export const usageLevel=(used:number,cap:number,warn:number)=>used>=cap?"blocked":used>=cap*warn?"warning":"ok";
