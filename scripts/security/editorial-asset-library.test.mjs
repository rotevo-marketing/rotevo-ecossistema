import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readLibrary,assetUsage,useAsset} from "../../src/lib/editorial/assetLibrary.ts";
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222";
const img={id:A,name:"a.png",mime:"image/png",size:10,createdAt:""},vid={id:B,name:"b.mp4",mime:"video/mp4",size:10,createdAt:""};
test("biblioteca: sanitiza resposta e descarta formato/id invalido",()=>{
 const l=readLibrary([{id:A,name:"a.png",mime:"image/png",size:5,createdAt:"x"},{id:"nao-uuid",mime:"image/png",size:5},{id:B,mime:"application/pdf",size:5},{id:B,mime:"video/mp4",size:0},null,"x"]);
 assert.equal(l.length,1);assert.equal(l[0].id,A);assert.deepEqual(readLibrary("x"),[]);
});
test("reuso: acrescenta sem copiar, recusa duplicata, excesso, e video em formato pesado",()=>{
 const m0={slides:[]};const r=useAsset(m0,img,false,()=>"s1");assert.equal(r.ok,true);assert.deepEqual(r.media.slides,[{id:"s1",kind:"image",asset:"asset://"+A}]);
 assert.equal(useAsset(r.media,img,false,()=>"s2").ok,false);
 assert.equal(useAsset(m0,vid,true,()=>"s").ok,false);assert.equal(useAsset(m0,vid,false,()=>"s").media.slides[0].kind,"video");
 const full={slides:Array.from({length:10},(_,i)=>({id:"x"+i,kind:"image",asset:"asset://"+crypto.randomUUID()}))};assert.match(useAsset(full,img,false,()=>"n").reason,/Limite/);
});
test("uso: conta conteudos ativos que usam cada ativo, ignora excluidos",()=>{
 const m={slides:[{id:"a",kind:"image",asset:"asset://"+A}]};
 const u=assetUsage([{media:m},{media:m},{media:m,deletedAt:"2026-01-01T00:00:00Z"},{}]);assert.equal(u.get(A),2);
});
test("rota: so equipe autorizada no projeto, sem URL nem caminho, escopo por projeto e finalidade",()=>{
 const r=readFileSync("src/app/api/assets/library/route.ts","utf8");
 assert.match(r,/authorizeProject\(a\.identity,projectId\)/);assert.match(r,/eq\("project_id",projectId\)/);assert.match(r,/eq\("purpose","planning"\)/);assert.doesNotMatch(r,/storage_path|signedUrl/);
 assert.match(r,/limit\(200\)/);
});
