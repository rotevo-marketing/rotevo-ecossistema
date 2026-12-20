import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {startR2Simulator} from "./r2-simulator.mjs";
import {directAllowed,directLimits,directEnabled,issueDirectUpload,readTicket,signTicket,verifyDirectUpload,directTarget} from "../../src/lib/media/direct.ts";
const ACC="0123456789abcdef0123456789abcdef",BUCKET="rotevo-midia-lab",AK="AKSIM",SK="sk-sintetica-0123456789",TS="t".repeat(40);
const png=n=>{const b=Buffer.alloc(n);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);return b};
const U1="11111111-1111-4111-8111-111111111111",U2="22222222-2222-4222-8222-222222222222",C1="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",P1="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",C2="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
async function setup(){
 const sim=await startR2Simulator({accessKeyId:AK,secretAccessKey:SK,bucket:BUCKET});
 const env={ROTEVO_MEDIA_BACKEND:"r2",ROTEVO_MEDIA_DIRECT:"1",R2_ACCOUNT_ID:ACC,R2_BUCKET:BUCKET,R2_ACCESS_KEY_ID:AK,R2_SECRET_ACCESS_KEY:SK,ROTEVO_UPLOAD_TICKET_SECRET:TS,ROTEVO_R2_SIMULATED_ENDPOINT:sim.origin};
 const req=(o={})=>({id:crypto.randomUUID(),purpose:"planning",mime:"image/png",size:6*1024*1024,clientId:C1,projectId:P1,invoiceId:null,uid:U1,name:"arte.png",visibleToClient:false,...o});
 return {sim,env,req};
}
const put=(u,body,headers)=>fetch(u,{method:"PUT",body,headers});
test("limites diretos: acima de 4 MB, configuraveis, com teto e regras por finalidade",()=>{
 const l=directLimits({});assert.equal(l.imageBytes,8*1024*1024);assert.equal(l.shortVideoBytes,45*1024*1024);assert.equal(l.documentBytes,10*1024*1024);
 assert.equal(directLimits({ROTEVO_MEDIA_DIRECT_MAX_IMAGE_MB:"900"}).imageBytes,8*1024*1024);
 assert.equal(directAllowed("planning","image/png",8*1024*1024).ok,true);
 assert.equal(directAllowed("planning","image/png",8*1024*1024+1).ok,false);
 assert.equal(directAllowed("planning","video/mp4",45*1024*1024).ok,true);
 const v=directAllowed("planning","video/mp4",45*1024*1024+1);assert.equal(v.ok,false);assert.match(v.reason,/Google Drive|YouTube/);
 for(const [p,m] of [["contract","video/mp4"],["planning","application/pdf"],["avatar","application/pdf"],["planning","image/gif"],["x","image/png"]])assert.equal(directAllowed(p,m,1000).ok,false,p+m);
 assert.equal(directAllowed("contract","application/pdf",10*1024*1024).ok,true);assert.equal(directAllowed("contract","application/pdf",10*1024*1024+1).ok,false);assert.equal(directAllowed("planning","image/png",0).ok,false);assert.equal(directAllowed("planning","image/png",1.5).ok,false);
});
test("ativacao exige backend r2, flag, segredo de tiquete e destino valido; simulador so em loopback",()=>{
 const {env}={env:{ROTEVO_MEDIA_BACKEND:"r2",ROTEVO_MEDIA_DIRECT:"1",R2_ACCOUNT_ID:ACC,R2_BUCKET:BUCKET,R2_ACCESS_KEY_ID:AK,R2_SECRET_ACCESS_KEY:SK,ROTEVO_UPLOAD_TICKET_SECRET:TS}};
 assert.equal(directEnabled(env),true);assert.equal(directEnabled({...env,ROTEVO_MEDIA_DIRECT:"0"}),false);assert.equal(directEnabled({...env,ROTEVO_UPLOAD_TICKET_SECRET:"curto"}),false);assert.equal(directEnabled({}),false);
 assert.equal(directTarget({...env,ROTEVO_R2_SIMULATED_ENDPOINT:"http://evil.example:80"}),null);
 assert.equal(directTarget({...env,ROTEVO_R2_SIMULATED_ENDPOINT:"https://127.0.0.1:99"}),null);
 assert.equal(directTarget(env).simulated,false);
});
test("fluxo feliz: URL assinada -> envio direto de 6 MB -> conferencia -> aceito",async()=>{
 const {sim,env,req}=await setup();try{
  const i=req(),up=issueDirectUpload(i,env);assert.ok(up);assert.match(up.uploadUrl,/X-Amz-Expires=900/);assert.match(up.uploadUrl,/X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost/);
  assert.ok(up.path.startsWith(C1+"/"+P1+"/"));assert.doesNotMatch(JSON.stringify(up),new RegExp(SK));
  const body=png(i.size);assert.equal((await put(up.uploadUrl,body,up.headers)).status,200);
  const t=readTicket(up.ticket,U1,env);assert.ok(t);assert.deepEqual(await verifyDirectUpload(t,env),{ok:true});
  assert.equal(sim.store.size,1);
 }finally{await sim.close()}
});
test("URL assinada recusa tipo diferente, tamanho diferente, assinatura adulterada, outra chave e URL expirada",async()=>{
 const {sim,env,req}=await setup();try{
  const i=req({size:5000}),up=issueDirectUpload(i,env);
  assert.equal((await put(up.uploadUrl,png(5000),{"content-type":"application/pdf"})).status,403,"tipo");
  assert.equal((await put(up.uploadUrl,png(5001),up.headers)).status,403,"tamanho");
  assert.equal((await put(up.uploadUrl.replace(/Signature=(.)/,(_,c)=>"Signature="+(c==="0"?"1":"0")),png(5000),up.headers)).status,403,"assinatura");
  assert.equal((await put(up.uploadUrl.replace(i.id,crypto.randomUUID()),png(5000),up.headers)).status,403,"outra chave");
  assert.equal((await put(up.uploadUrl.replace("/"+C1+"/","/"+C2+"/"),png(5000),up.headers)).status,403,"outro cliente");
  const old=issueDirectUpload(i,env,Date.now()-2*3600*1000);assert.equal((await put(old.uploadUrl,png(5000),old.headers)).status,403,"expirada");
  assert.equal(sim.store.size,0);
 }finally{await sim.close()}
});
test("tiquete: adulterado, de outro usuario ou vencido e recusado; escopo nao pode ser trocado",()=>{
 const {env}={env:{ROTEVO_UPLOAD_TICKET_SECRET:TS}};
 const t={v:1,id:U1,path:C1+"/"+P1+"/x.png",mime:"image/png",size:10,purpose:"planning",clientId:C1,projectId:P1,invoiceId:null,uid:U1,name:"a.png",vis:false,exp:Date.now()+60000};
 const raw=signTicket(t,env);assert.ok(readTicket(raw,U1,env));
 assert.equal(readTicket(raw,U2,env),null,"outro usuario");
 const [b,s]=raw.split(".");const forged=Buffer.from(JSON.stringify({...t,clientId:C2,path:C2+"/"+P1+"/x.png"})).toString("base64url");
 assert.equal(readTicket(forged+"."+s,U1,env),null,"corpo trocado");assert.equal(readTicket(b+"."+s.slice(0,-2)+"AA",U1,env),null,"assinatura");
 assert.equal(readTicket(signTicket({...t,exp:Date.now()-1},env),U1,env),null,"vencido");
 assert.equal(readTicket(signTicket({...t,path:"../x.png"},env),U1,env),null,"path traversal");
 assert.equal(readTicket(raw,U1,{ROTEVO_UPLOAD_TICKET_SECRET:"o".repeat(40)}),null,"outro segredo");assert.equal(signTicket(t,{}),null);
});
test("conferencia recusa e remove objeto com conteudo falso, tamanho divergente ou ausente",async()=>{
 const {sim,env,req}=await setup();try{
  const i=req({size:3000}),up=issueDirectUpload(i,env);
  await put(up.uploadUrl,Buffer.alloc(3000,65),up.headers);
  const r=await verifyDirectUpload(readTicket(up.ticket,U1,env),env);assert.equal(r.ok,false);assert.match(r.reason,/conteúdo/);assert.equal(sim.store.size,0,"objeto falso removido");
  const j=issueDirectUpload(req({size:3000}),env);const miss=await verifyDirectUpload(readTicket(j.ticket,U1,env),env);assert.equal(miss.ok,false);assert.match(miss.reason,/não encontrado/);
  const k=req({size:3000}),upk=issueDirectUpload(k,env);await put(upk.uploadUrl,png(3000),upk.headers);
  const tk=readTicket(upk.ticket,U1,env);assert.equal((await verifyDirectUpload({...tk,size:2999},env)).ok,false);assert.equal(sim.store.size,0,"divergente removido");
 }finally{await sim.close()}
});
test("isolamento: credenciais erradas ou assinatura de outro segredo nao acessam o armazenamento",async()=>{
 const {sim,env,req}=await setup();try{
  const up=issueDirectUpload(req({size:2000}),env);await put(up.uploadUrl,png(2000),up.headers);
  const t=readTicket(up.ticket,U1,env);
  const bad=await verifyDirectUpload(t,{...env,R2_SECRET_ACCESS_KEY:"outro-segredo-qualquer"});assert.equal(bad.ok,false);assert.equal(sim.store.size,1,"objeto intacto");
 }finally{await sim.close()}
});
test("rotas: autorizacao igual ao envio intermediado, cota antes e depois, idempotencia e sem chaves no cliente",()=>{
 const i=readFileSync("src/app/api/assets/direct/route.ts","utf8"),c=readFileSync("src/app/api/assets/direct/complete/route.ts","utf8"),s=readFileSync("src/lib/media/scope.ts","utf8"),o=readFileSync("src/app/api/assets/route.ts","utf8");
 for(const f of [i,c]){assert.match(f,/identity\(request\)/);assert.match(f,/resolveUploadScope/);assert.match(f,/quotaDecision/);assert.doesNotMatch(f,/R2_SECRET|SECRET_ACCESS/);}
 assert.match(i,/directEnabled\(\)/);assert.match(i,/directAllowed\(/);assert.match(c,/readTicket\(/);assert.match(c,/verifyDirectUpload\(/);
 assert.match(c,/project_assets"\)\.insert/);assert.match(c,/existing/);
 assert.match(s,/authorizeProject\(/);assert.match(s,/financeWriter/);assert.match(s,/rotevo_finance_snapshot/);assert.match(o,/resolveUploadScope/);
});
import {uploadMedia} from "../../src/lib/media/clientUpload.ts";
test("cliente: <=4 MB usa a rota intermediada; maior usa URL assinada e conclui; 404 orienta link externo",async()=>{
 const calls=[];const f=async(u,o)=>{calls.push(u.replace(/\?.*/,""));
  if(u==="/api/assets")return Response.json({id:"a",url:"u",name:"n"},{status:201});
  if(u==="/api/assets/direct")return globalThis.__off?new Response("{}",{status:404}):Response.json({uploadUrl:"https://r2.example/x?sig",headers:{"content-type":"image/png"},ticket:"t"},{status:201});
  if(u.startsWith("https://r2.example/")){assert.equal(o.method,"PUT");assert.equal(o.headers.Authorization,undefined);return new Response(null,{status:200})}
  if(u==="/api/assets/direct/complete")return Response.json({id:"a",url:"u",name:"n"},{status:201});};
 const small=new File([new Uint8Array(10)],"a.png",{type:"image/png"}),big=new File([new Uint8Array(5*1024*1024)],"b.png",{type:"image/png"});
 await uploadMedia(small,{purpose:"planning",projectId:"p"},"tok",f);assert.deepEqual(calls,["/api/assets"]);
 calls.length=0;await uploadMedia(big,{purpose:"planning",projectId:"p"},"tok",f);assert.deepEqual(calls,["/api/assets/direct","https://r2.example/x","/api/assets/direct/complete"]);
 globalThis.__off=true;await assert.rejects(uploadMedia(big,{purpose:"planning",projectId:"p"},"tok",f),/Google Drive/);
});
