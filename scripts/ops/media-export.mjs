// Exporta TODAS as midias registradas (Supabase Storage e R2) para uma pasta local, para entrar no pacote de backup cifrado.
// Somente leitura nas origens. Incremental: reutiliza arquivos ja exportados (mesmo id e tamanho), limitando egress.
// Saida: <dir>/<storage_path> + <dir>/MIDIAS.jsonl (id, caminho, backend, tamanho, sha256). Falha (exit 1) se qualquer arquivo nao puder ser lido/conferido.
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,writeFileSync,statSync} from "node:fs";
import {dirname,join} from "node:path";
import {r2Config} from "../../src/lib/media/storage.ts";
import {signedHeaders,encodePath} from "../../src/lib/media/s3sign.ts";
// Buckets adicionais do Supabase Storage (publicos de planejamento) entram no backup por listagem recursiva.
async function listAll(db,bucket,prefix=""){const out=[];for(let off=0;;off+=100){const r=await db.storage.from(bucket).list(prefix,{limit:100,offset:off});if(r.error)throw Error("listagem "+bucket+": "+r.error.message);for(const it of r.data){const path=prefix?prefix+"/"+it.name:it.name;if(it.id===null||it.id===undefined)out.push(...await listAll(db,bucket,path));else out.push({path,size:it.metadata?.size})}if(r.data.length<100)break}return out}
export async function exportBuckets({db,dir,buckets=["planning-media","planning-covers"]}){let n=0,reused=0,bytes=0;const idx=join(dir,"BUCKETS.jsonl"),rows=[];
 for(const b of buckets)for(const f of await listAll(db,b)){const file=join(dir,"buckets",b,f.path);if(existsSync(file)&&f.size!==undefined&&statSync(file).size===f.size){reused++;bytes+=f.size;rows.push({bucket:b,path:f.path,size:f.size});continue}
  const d=await db.storage.from(b).download(f.path);if(d.error||!d.data)throw Error("Storage indisponivel: "+b+"/"+f.path);const buf=Buffer.from(await d.data.arrayBuffer());mkdirSync(dirname(file),{recursive:true});writeFileSync(file,buf);n++;bytes+=buf.length;rows.push({bucket:b,path:f.path,size:buf.length,sha256:createHash("sha256").update(buf).digest("hex")})}
 writeFileSync(idx,rows.map(x=>JSON.stringify(x)).join("\n")+(rows.length?"\n":""));return{buckets:buckets.length,arquivos:rows.length,baixados:n,reutilizados:reused,bytes}}
export async function exportMedia({db,env=process.env,dir,fetcher=fetch,origin}){
 const rows=[];
 for(let from=0;;from+=1000){
  let r=await db.from("project_assets").select("id,storage_path,size_bytes,storage_backend").order("created_at",{ascending:true}).range(from,from+999);
  // Producao ainda sem a migration 160000 (coluna storage_backend): todos os ativos estao no Supabase Storage.
  if(r.error&&/storage_backend/.test(r.error.message)){r=await db.from("project_assets").select("id,storage_path,size_bytes").order("created_at",{ascending:true}).range(from,from+999);if(!r.error)r.data=r.data.map(x=>({...x,storage_backend:"supabase"}))}
  if(r.error)throw Error("listagem: "+r.error.message);rows.push(...r.data);if(r.data.length<1000)break;
 }
 const c=rows.some(x=>x.storage_backend==="r2")?r2Config(env):null;
 if(rows.some(x=>x.storage_backend==="r2")&&!c)throw Error("Ha midias no R2, mas as credenciais R2_* estao ausentes.");
 const target=c&&origin?{...c.target,host:new URL(origin).host}:c?.target,base=origin??(c?"https://"+c.target.host:"");
 mkdirSync(dir,{recursive:true});const prev=new Map();const idx=join(dir,"MIDIAS.jsonl");
 if(existsSync(idx))for(const l of readFileSync(idx,"utf8").split("\n").filter(Boolean)){const m=JSON.parse(l);prev.set(m.id,m);}
 const out=[];let downloaded=0,reused=0;
 for(const r of rows){
  const file=join(dir,"arquivos",r.storage_path),old=prev.get(r.id);
  if(old&&old.size===r.size_bytes&&existsSync(file)&&statSync(file).size===r.size_bytes){out.push(old);reused++;continue;}
  let buf;
  if(r.storage_backend==="r2"){
   const p="/"+c.bucket+"/"+r.storage_path,res=await fetcher(base+encodePath(p),{headers:signedHeaders(target,"GET",p,Buffer.alloc(0))});
   if(!res.ok)throw Error("R2 "+res.status+" em "+r.id);buf=Buffer.from(await res.arrayBuffer());
  }else{
   const d=await db.storage.from("rotevo-private").download(r.storage_path);if(d.error||!d.data)throw Error("Supabase Storage indisponivel para "+r.id);buf=Buffer.from(await d.data.arrayBuffer());
  }
  if(buf.length!==r.size_bytes)throw Error("tamanho divergente em "+r.id);
  mkdirSync(dirname(file),{recursive:true});writeFileSync(file,buf);downloaded++;
  out.push({id:r.id,path:r.storage_path,backend:r.storage_backend,size:buf.length,sha256:createHash("sha256").update(buf).digest("hex")});
 }
 writeFileSync(idx,out.map(x=>JSON.stringify(x)).join("\n")+(out.length?"\n":""));
 return {total:rows.length,downloaded,reused,bytes:out.reduce((s,x)=>s+x.size,0)};
}
if(process.argv[1]?.endsWith("media-export.mjs")){
 const {createClient}=await import("@supabase/supabase-js");
 const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
 try{const a=await exportMedia({db,dir:process.argv[2]});const b=await exportBuckets({db,dir:process.argv[2]});console.log(JSON.stringify({ativos:a,buckets:b}));}catch(e){console.error("FALHA exportacao de midia: "+e.message);process.exit(1);}
}
