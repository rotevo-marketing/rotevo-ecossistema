import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {startR2Simulator} from "./r2-simulator.mjs";
import {transfer} from "../ops/media-transfer-r2.mjs";
const ACC="0123456789abcdef0123456789abcdef",BUCKET="rotevo-lab-r2-selftest",AK="AKSIM",SK="sk-sintetica-0123456789";
function fakeDb(files){
 const rows=Object.entries(files).map(([path,b],i)=>({id:"id"+i,storage_path:path,mime_type:"image/png",size_bytes:b.length,storage_backend:"supabase"}));
 const updates=[],removed=[];
 const db={rows,updates,removed,
  from:()=>{let filter=null;const q={select(){return q},eq(c,v){filter=filter||[];filter.push([c,v]);return q},order(){return q},limit(){return Promise.resolve({data:rows.filter(r=>r.storage_backend==="supabase"),error:null})},
   update(p){return {eq(c,v){return {eq(){const r=rows.find(x=>x.id===v);if(r){Object.assign(r,p);updates.push(v)}return Promise.resolve({error:null})}}}}}};return q},
  storage:{from:()=>({download:async p=>files[p]?{data:new Blob([files[p]]),error:null}:{data:null,error:{}},remove:async x=>{removed.push(...x)}})}};
 return db;
}
test("transferencia: relatorio nao baixa nem exige autorizacao; copia exige autorizacao, confere hash, nunca apaga original e alternancia so ocorre para copias verificadas",async()=>{
 const sim=await startR2Simulator({accessKeyId:AK,secretAccessKey:SK,bucket:BUCKET});
 const env={R2_ACCOUNT_ID:ACC,R2_BUCKET:BUCKET,R2_ACCESS_KEY_ID:AK,R2_SECRET_ACCESS_KEY:SK};
 const files={"c1/p1/a.png":Buffer.from("a".repeat(100)),"c1/p1/b.png":Buffer.from("b".repeat(200)),"c2/p2/c.png":Buffer.from("c".repeat(300))};
 const manifest=join(mkdtempSync(join(tmpdir(),"mt-")),"m.jsonl");
 try{
  const db=fakeDb(files);
  const rep=await transfer({db,env,mode:"report",manifest,origin:sim.origin});
  assert.deepEqual([rep.pending,rep.bytes,rep.copied],[3,600,0]);assert.equal(sim.store.size,0);
  await assert.rejects(()=>transfer({db,env,mode:"copy",manifest,origin:sim.origin}),/bloqueada/);assert.equal(sim.store.size,0);
  await assert.rejects(()=>transfer({db,env:{...env,ROTEVO_TRANSFER_AUTHORIZED:"SIM",R2_BUCKET:""},mode:"copy",manifest,origin:sim.origin}),/R2/);
  const auth={...env,ROTEVO_TRANSFER_AUTHORIZED:"SIM"};
  const sw0=await transfer({db,env:auth,mode:"switch",manifest,origin:sim.origin});assert.equal(sw0.switched,0,"sem copia verificada nada alterna");
  const c1=await transfer({db,env:auth,mode:"copy",manifest,maxBytes:350,origin:sim.origin,fetcher:fetch});
  assert.equal(c1.copied,2,"respeita o teto de bytes por execucao");assert.equal(sim.store.size,2);
  const c2=await transfer({db,env:auth,mode:"copy",manifest,origin:sim.origin});assert.equal(c2.copied,1,"retoma sem duplicar");assert.equal(sim.store.size,3);
  const lines=readFileSync(manifest,"utf8").trim().split("\n").map(JSON.parse);assert.ok(lines.every(l=>l.ok&&/^[a-f0-9]{64}$/.test(l.sha256)));
  assert.equal(db.removed.length,0,"o original nunca e removido");
  const sw=await transfer({db,env:auth,mode:"switch",manifest,origin:sim.origin});assert.equal(sw.switched,3);assert.ok(db.rows.every(r=>r.storage_backend==="r2"));
 }finally{await sim.close()}
});
test("transferencia: arquivo corrompido na origem (tamanho diferente do registro) nao e copiado nem alternado",async()=>{
 const sim=await startR2Simulator({accessKeyId:AK,secretAccessKey:SK,bucket:BUCKET});
 const env={R2_ACCOUNT_ID:ACC,R2_BUCKET:BUCKET,R2_ACCESS_KEY_ID:AK,R2_SECRET_ACCESS_KEY:SK,ROTEVO_TRANSFER_AUTHORIZED:"SIM"};
 const files={"c1/p1/a.png":Buffer.from("a".repeat(100))},manifest=join(mkdtempSync(join(tmpdir(),"mt-")),"m.jsonl");
 try{const db=fakeDb(files);db.rows[0].size_bytes=999;
  const r=await transfer({db,env,mode:"copy",manifest,origin:sim.origin});assert.equal(r.copied,0);assert.equal(r.failed,1);assert.equal(sim.store.size,0);
  assert.equal((await transfer({db,env,mode:"switch",manifest,origin:sim.origin})).switched,0);
 }finally{await sim.close()}
});
