// Copia os buckets publicos de planejamento (planning-media, planning-covers) do Supabase Storage para o R2 sob o prefixo public/<bucket>/<path>.
// Somente COPIA: nao apaga, nao altera referencias. Fonte: exportacao local incremental (exportBuckets) ja verificada por SHA-256.
// Uso: node scripts/ops/planning-copy-r2.mjs <dir_exportacao> <manifesto.jsonl>
import {createHash} from "node:crypto";
import {readFileSync,appendFileSync,existsSync} from "node:fs";
import {join,extname} from "node:path";
import {createClient} from "@supabase/supabase-js";
import {exportBuckets} from "./media-export.mjs";
import {putObject,signedUrl,r2Config} from "../../src/lib/media/storage.ts";
const CT={".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".gif":"image/gif",".svg":"image/svg+xml",".avif":"image/avif",".mp4":"video/mp4",".webm":"video/webm",".pdf":"application/pdf"};
const [dir,manifest]=process.argv.slice(2);const env={...process.env,ROTEVO_MEDIA_BACKEND:"r2"};
if(!r2Config(env)){console.error("FALHA credenciais R2 ausentes");process.exit(1)}
const db=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const ex=await exportBuckets({db,dir});console.log("exportacao:",JSON.stringify(ex));
const rows=readFileSync(join(dir,"BUCKETS.jsonl"),"utf8").split("\n").filter(Boolean).map(JSON.parse);
const done=new Set(existsSync(manifest)?readFileSync(manifest,"utf8").split("\n").filter(Boolean).map(JSON.parse).filter(x=>x.ok).map(x=>x.key):[]);
let ok=0,fail=0;
for(const r of rows){const key="public/"+r.bucket+"/"+r.path;if(done.has(key)){ok++;continue}
 const buf=readFileSync(join(dir,"buckets",r.bucket,r.path));const sha=createHash("sha256").update(buf).digest("hex");
 let good=false;try{
  const ct=CT[extname(r.path).toLowerCase()]??"application/octet-stream";
  if(!await putObject(null,"r2",key,buf,ct,env))throw Error("PUT recusado");
  const res=await fetch(await signedUrl(null,"r2",key,60,undefined,env));const back=createHash("sha256").update(Buffer.from(await res.arrayBuffer())).digest("hex");
  good=res.ok&&back===sha;}catch(e){console.error("falha",key,e.message)}
 appendFileSync(manifest,JSON.stringify({key,size:buf.length,sha256:sha,ok:good,at:new Date().toISOString()})+"\n");good?ok++:fail++;}
console.log(JSON.stringify({arquivos:rows.length,copiados_verificados:ok,falhas:fail}));process.exit(fail?1:0);
