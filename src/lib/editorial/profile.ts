/**
 * Identificação do perfil social exibida na publicação. Usa apenas dados já cadastrados no projeto:
 * `socialProfiles[canal]` (quando existir) ou, para o Instagram, o perfil do módulo estratégico.
 * Nada é inventado: sem cadastro, volta ao nome do cliente.
 */
type Reg={handle?:unknown;displayName?:unknown};
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
export function resolveSocialProfile(data:unknown,channel:string|undefined,fallbackName:string):string{
 const d=(data&&typeof data==="object"?data:{}) as Record<string,unknown>;
 const byChannel=(d.socialProfiles&&typeof d.socialProfiles==="object"?(d.socialProfiles as Record<string,Reg>)[channel??""]:undefined);
 const insta=channel==="Instagram"&&d.instagram&&typeof d.instagram==="object"?((d.instagram as {profile?:Reg}).profile):undefined;
 for(const r of [byChannel,insta]){
  if(!r||typeof r!=="object")continue;
  const h=text(r.handle).replace(/^@+/,"");
  if(h)return "@"+h;
  const n=text(r.displayName);
  if(n)return n;
 }
 return fallbackName;
}
