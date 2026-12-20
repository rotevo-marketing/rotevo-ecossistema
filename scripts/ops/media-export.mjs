// Exporta TODAS as midias registradas (Supabase Storage e R2) para uma pasta local, para entrar no pacote de backup cifrado.
// Somente leitura nas origens. Incremental: reutiliza arquivos ja exportados (mesmo id e tamanho), limitando egress.
// Saida: <dir>/<storage_path> + <dir>/MIDIAS.jsonl (id, caminho, backend, tamanho, sha256). Falha (exit 1) se qualquer arquivo nao puder ser lido/conferido.
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,writeFileSync,statSync} from "node:fs";
import {dirname,join} from "node:path";
import {r2Config} from "../../src/lib/media/storage.ts";
import {signedHeaders,encodePath} from "../../src/lib/media/s3sign.ts";
export async function exportMedia({db,env=process.env,dir,fetcher=fetch,origin}){
 const rows=[];
 for(let from=0;;from+=1000){
  const r=await db.from("project_assets").select("id,storage_path,size_bytes,storage_backend").order("created_at",{ascending:true}).range(from,from+999);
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
 try{console.log(JSON.stringify(await exportMedia({db,dir:process.argv[2]})));}catch(e){console.error("FALHA exportacao de midia: "+e.message);process.exit(1);}
}
