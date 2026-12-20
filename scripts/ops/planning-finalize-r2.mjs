// Etapa final da migracao dos buckets de planejamento. SO EXECUTAR apos o candidato com leitura/envio via R2 estar publicado e validado.
//   node scripts/ops/planning-finalize-r2.mjs refs   [--apply]   reescreve URLs publicas do Supabase em planning_projects.data para /api/planning-file/...
//   node scripts/ops/planning-finalize-r2.mjs remove [--apply]   reconfere SHA-256 no R2 e remove os originais pela API oficial de Storage
// Sem --apply apenas informa. Nunca apaga registros relacionais; nao toca em auth, permissoes ou vinculos.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {createClient} from "@supabase/supabase-js";
import {planningReadUrl} from "../../src/lib/media/planningPublic.ts";
const [modo,flag]=process.argv.slice(2);const apply=flag==="--apply";const env={...process.env,ROTEVO_MEDIA_BACKEND:"r2"};
const home=process.env.HOME||process.env.USERPROFILE;const manifest=process.env.PLANNING_MANIFEST||home+"/.rotevo/estado/planning-r2.jsonl";
const db=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const ORIGEM=process.env.PUBLIC_ORIGIN||"https://app.rotevo.com.br";
if(modo==="refs"){
 const re=new RegExp("https://[a-z0-9]+\\.supabase\\.co/storage/v1/object/public/(planning-media|planning-covers)/([^\"\\s\\\\)]+)","g");
 const {data,error}=await db.from("planning_projects").select("id,data");if(error)throw error;let n=0,urls=0;
 for(const r of data){const txt=JSON.stringify(r.data);let c=0;const novo=txt.replace(re,(_,b,p)=>{c++;return ORIGEM+"/api/planning-file/"+b+"/"+p;});
  if(!c)continue;n++;urls+=c;console.log(r.id,"URLs:",c);
  if(apply){const u=await db.from("planning_projects").update({data:JSON.parse(novo)}).eq("id",r.id);if(u.error)throw u.error;}}
 console.log(JSON.stringify({projetos:n,urls,aplicado:apply}));
}else if(modo==="remove"){
 const man=readFileSync(manifest,"utf8").split("\n").filter(Boolean).map(JSON.parse).filter(x=>x.ok);
 let bad=0;const porBucket={};
 for(const m of man){const [,bucket,...rest]=m.key.split("/");const path=rest.join("/");
  const res=await fetch(planningReadUrl(bucket,path,env));const h=createHash("sha256").update(Buffer.from(await res.arrayBuffer())).digest("hex");
  if(!res.ok||h!==m.sha256){bad++;console.error("DIVERGENTE",m.key);continue;}(porBucket[bucket]??=[]).push(path);}
 console.log("verificados no R2:",man.length-bad,"divergentes:",bad);if(bad){process.exit(1);}
 if(!apply){console.log("simulacao: nada removido");process.exit(0);}
 for(const [b,paths] of Object.entries(porBucket)){const r=await db.storage.from(b).remove(paths);if(r.error)throw r.error;console.log(b,"removidos:",r.data.length);}
}else{console.error("uso: refs|remove [--apply]");process.exit(2);}
