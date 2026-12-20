// Transferencia controlada de midias existentes (Supabase Storage -> R2). NUNCA apaga o original.
// Fases (cada uma explicita, nenhuma e padrao):
//   (padrao)      relatorio: so metadados (sem download, sem egress relevante)
//   --copy        baixa do Supabase, confere SHA-256, grava no R2 e confere tamanho; escreve manifesto .jsonl (sem alterar o banco)
//   --switch-db   para ids com copia verificada no manifesto, marca storage_backend='r2' (reversivel: o original permanece)
// --copy e --switch-db exigem ROTEVO_TRANSFER_AUTHORIZED=SIM e credenciais R2_* + SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY.
// Limites: --max-bytes (padrao 200 MB por execucao, para proteger o egress do Supabase), --limit (padrao 100).
import {createHash} from "node:crypto";
import {appendFileSync,existsSync,readFileSync} from "node:fs";
import {r2Config} from "../../src/lib/media/storage.ts";
import {signedHeaders,encodePath} from "../../src/lib/media/s3sign.ts";
const BUCKET="rotevo-private";
export async function transfer({db,env=process.env,mode="report",manifest="media-transfer-manifest.jsonl",maxBytes=200*1024*1024,limit=100,fetcher=fetch,origin}){
 let {data:rows,error}=await db.from("project_assets").select("id,storage_path,mime_type,size_bytes,storage_backend").eq("storage_backend","supabase").order("created_at",{ascending:true}).limit(limit);
 // Producao sem a migration 160000 (coluna storage_backend ausente): todos os ativos estao no Supabase; copiar e permitido, alternar so apos a migration.
 let semColuna=false;if(error&&/storage_backend/.test(error.message)){semColuna=true;({data:rows,error}=await db.from("project_assets").select("id,storage_path,mime_type,size_bytes").order("created_at",{ascending:true}).limit(limit));if(!error)rows=rows.map(x=>({...x,storage_backend:"supabase"}))}
 if(error)throw Error("Falha ao listar ativos: "+error.message);
 const pending=rows??[],total=pending.reduce((s,r)=>s+r.size_bytes,0);
 if(mode==="report")return {mode,pending:pending.length,bytes:total,copied:0,switched:0};
 if(env.ROTEVO_TRANSFER_AUTHORIZED!=="SIM")throw Error("Transferencia bloqueada: defina ROTEVO_TRANSFER_AUTHORIZED=SIM somente com autorizacao expressa.");
 const c=r2Config(env);if(!c)throw Error("Credenciais R2 ausentes ou invalidas.");
 const base=origin??"https://"+c.target.host,done=new Map();
 if(origin)c.target={...c.target,host:new URL(origin).host}; // somente testes locais (simulador em loopback)
 if(existsSync(manifest))for(const l of readFileSync(manifest,"utf8").split("\n").filter(Boolean)){const m=JSON.parse(l);if(m.ok)done.set(m.id,m);}

 if(mode==="switch"){
  if(semColuna)throw Error("Alternancia bloqueada: a migration 160000 (storage_backend) ainda nao foi aplicada em producao.");
  let switched=0;
  for(const r of pending){const m=done.get(r.id);if(!m||m.path!==r.storage_path||m.size!==r.size_bytes)continue;
   const u=await db.from("project_assets").update({storage_backend:"r2"}).eq("id",r.id).eq("storage_backend","supabase");if(!u.error)switched++;}
  return {mode,pending:pending.length,bytes:total,copied:0,switched};
 }
 let copied=0,bytes=0,failed=0;
 for(const r of pending){
  if(done.has(r.id))continue;
  if(bytes+r.size_bytes>maxBytes)break;
  const rec={id:r.id,path:r.storage_path,size:r.size_bytes,at:new Date().toISOString(),ok:false};
  try{
   const dl=await db.storage.from(BUCKET).download(r.storage_path);if(dl.error||!dl.data)throw Error("download");
   const buf=Buffer.from(await dl.data.arrayBuffer());if(buf.length!==r.size_bytes)throw Error("tamanho");
   rec.sha256=createHash("sha256").update(buf).digest("hex");
   const p="/"+c.bucket+"/"+r.storage_path;
   const put=await fetcher(base+encodePath(p),{method:"PUT",headers:signedHeaders(c.target,"PUT",p,buf,r.mime_type),body:buf});if(!put.ok)throw Error("put "+put.status);
   const head=await fetcher(base+encodePath(p),{method:"HEAD",headers:signedHeaders(c.target,"HEAD",p,Buffer.alloc(0))});
   if(!head.ok||Number(head.headers.get("content-length"))!==buf.length)throw Error("verificacao");
   rec.ok=true;copied++;bytes+=buf.length;
  }catch(e){rec.error=String(e.message);failed++;}
  appendFileSync(manifest,JSON.stringify(rec)+"\n");
 }
 return {mode,pending:pending.length,bytes:total,copied,failed,copiedBytes:bytes,switched:0};
}
if(import.meta.url===new URL(process.argv[1]??"","file:///").href||process.argv[1]?.endsWith("media-transfer-r2.mjs")){
 const a=process.argv.slice(2),mode=a.includes("--switch-db")?"switch":a.includes("--copy")?"copy":"report";
 const num=(f,d)=>{const i=a.indexOf(f);return i>=0?Number(a[i+1]):d};
 const {createClient}=await import("@supabase/supabase-js");
 const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
 console.log(JSON.stringify(await transfer({db,mode,manifest:a.includes("--manifest")?a[a.indexOf("--manifest")+1]:undefined,maxBytes:num("--max-bytes",200*1024*1024),limit:num("--limit",100)})));
}
