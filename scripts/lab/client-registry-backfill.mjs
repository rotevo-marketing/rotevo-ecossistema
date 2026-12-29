// Backfill do cadastro relacional (client_social_accounts / client_planning_links) a partir do JSON legado.
// Uso (de dentro do repositório):
//   node --experimental-transform-types --import ./scripts/lab/register-alias.mjs scripts/lab/client-registry-backfill.mjs [--apply] [--client <uuid>]
// Padrão: simulação (nada é gravado). --apply grava. Idempotente. Nunca altera nem apaga o JSON de origem.
// Segurança: recusa qualquer banco que não seja local, a menos que ROTEVO_BACKFILL_CONFIRM_REMOTE seja igual ao host do banco
// (uso reservado a autorização expressa de produção).
import {createClient} from "@supabase/supabase-js";
const {backfillClient}=await import("@/lib/clientRegistry/server");
const args=process.argv.slice(2);const apply=args.includes("--apply");const only=args.includes("--client")?args[args.indexOf("--client")+1]:null;
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key){console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.");process.exit(2);}
const host=new URL(url).host;const local=/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
if(!local&&process.env.ROTEVO_BACKFILL_CONFIRM_REMOTE!==host){console.error("Banco não local ("+host+"). Execução recusada sem confirmação expressa.");process.exit(3);}
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const q=db.from("clients").select("id,name,slug").order("created_at",{ascending:true});
const {data:clients,error}=only?await q.eq("id",only):await q;
if(error){console.error("Falha ao listar clientes.");process.exit(4);}
const out=[];
for(const c of clients??[]){
 const plan=await backfillClient(db,c.id,!apply);
 out.push({client:c.slug,contasNovas:plan.accountInserts.length,idsLegadosMapeados:plan.accountLegacyIdUpdates.length,duplicidades:plan.report.accountDuplicates,jaExistentes:plan.report.accountsSkippedExisting,linksLegados:plan.report.legacyLinks,linksParaInserir:plan.linkInserts.map(l=>l.status),conflitoDeLinks:plan.report.linkConflict,linkJaCadastrado:plan.report.linkSkippedExisting});
}
console.log(JSON.stringify({modo:apply?"APLICADO":"SIMULACAO",banco:local?"local":host,clientes:out},null,1));
