import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {startR2Simulator} from "./r2-simulator.mjs";
import {exportMedia} from "../ops/media-export.mjs";
import {signedHeaders,encodePath} from "../../src/lib/media/s3sign.ts";
const ACC="0123456789abcdef0123456789abcdef",B="rotevo-lab-r2-selftest",AK="AKSIM",SK="sk-sintetica-0123456789";
test("exportacao inclui Supabase e R2, e e incremental; falha se uma midia nao puder ser lida",async()=>{
 const sim=await startR2Simulator({accessKeyId:AK,secretAccessKey:SK,bucket:B});
 const env={R2_ACCOUNT_ID:ACC,R2_BUCKET:B,R2_ACCESS_KEY_ID:AK,R2_SECRET_ACCESS_KEY:SK};
 const target={host:new URL(sim.origin).host,region:"auto",accessKeyId:AK,secretAccessKey:SK};
 const p="/"+B+"/c2/p2/r2.png",body=Buffer.from("r".repeat(50));
 await fetch(sim.origin+encodePath(p),{method:"PUT",body,headers:signedHeaders(target,"PUT",p,body,"image/png")});
 const sb={"c1/p1/s.png":Buffer.from("s".repeat(40))};let dl=0;
 const rows=[{id:"1",storage_path:"c1/p1/s.png",size_bytes:40,storage_backend:"supabase"},{id:"2",storage_path:"c2/p2/r2.png",size_bytes:50,storage_backend:"r2"}];
 const db={from:()=>({select(){return this},order(){return this},range:async(a)=>({data:a===0?rows:[],error:null})}),storage:{from:()=>({download:async x=>{dl++;return sb[x]?{data:new Blob([sb[x]]),error:null}:{data:null,error:{}}}})}};
 const dir=mkdtempSync(join(tmpdir(),"mx-"));
 try{
  const a=await exportMedia({db,env,dir,origin:sim.origin});assert.deepEqual([a.total,a.downloaded,a.bytes],[2,2,90]);
  assert.equal(readFileSync(join(dir,"arquivos","c2/p2/r2.png"),"utf8"),"r".repeat(50));assert.ok(existsSync(join(dir,"MIDIAS.jsonl")));
  const b=await exportMedia({db,env,dir,origin:sim.origin});assert.deepEqual([b.downloaded,b.reused],[0,2]);assert.equal(dl,1,"segunda execucao nao baixa de novo");
  rows.push({id:"3",storage_path:"c9/p9/falta.png",size_bytes:10,storage_backend:"supabase"});
  await assert.rejects(()=>exportMedia({db,env,dir,origin:sim.origin}),/indisponivel/);
 }finally{await sim.close()}
});
