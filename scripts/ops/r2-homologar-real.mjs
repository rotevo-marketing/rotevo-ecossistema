// Homologacao REAL do R2 (somente bucket de laboratorio/homologacao e arquivos sinteticos).
// Credenciais so por variaveis de ambiente (R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY). Nada e impresso alem de PASSOU/FALHOU.
// Reusa o codigo de producao: issueDirectUpload / verifyDirectUpload / presign. Uso: node scripts/ops/r2-homologar-real.mjs
import {randomUUID,randomBytes} from "node:crypto";
import {issueDirectUpload,verifyDirectUpload,directAllowed,directTarget} from "../../src/lib/media/direct.ts";
import {presign,signedHeaders,encodePath} from "../../src/lib/media/s3sign.ts";
const env={...process.env,ROTEVO_MEDIA_BACKEND:"r2",ROTEVO_MEDIA_DIRECT:"1",ROTEVO_UPLOAD_TICKET_SECRET:randomBytes(32).toString("hex")};
// Autoteste: R2_HOM_SELFTEST_ENDPOINT aponta para o simulador local (loopback). Fora disso, sempre o R2 real.
if(process.env.R2_HOM_SELFTEST_ENDPOINT)env.ROTEVO_R2_SIMULATED_ENDPOINT=process.env.R2_HOM_SELFTEST_ENDPOINT;else delete env.ROTEVO_R2_SIMULATED_ENDPOINT;
if(!/(sintetico|hml|homolog|lab)/i.test(env.R2_BUCKET??"")){console.error("BLOQUEADO: o bucket precisa ser de laboratorio/homologacao (nome contendo sintetico, hml, homolog ou lab).");process.exit(2);}
const d=directTarget(env);if(!d||(d.simulated&&!process.env.R2_HOM_SELFTEST_ENDPOINT)){console.error("BLOQUEADO: variaveis R2_* ausentes ou invalidas.");process.exit(2);}
const run=randomUUID(),C1=randomUUID(),C2=randomUUID(),P=randomUUID();
const UID=randomUUID();
const png=n=>{const b=Buffer.alloc(n);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);return b};
const mp4=n=>{const b=Buffer.alloc(n);b.write("ftypisom",4,"latin1");return b};
const O=u=>u.replace("https://"+d.target.host,d.origin);
const keys=new Set();const results=[];
const ok=(n,c,extra="")=>{results.push([n,!!c]);console.log((c?"PASSOU  ":"FALHOU  ")+n+(c?"":" "+extra));};
const base=m=>({id:randomUUID(),purpose:"planning",mime:m.mime,size:m.size,clientId:m.client??C1,projectId:P,invoiceId:null,uid:UID,name:"sintetico",visibleToClient:false});
const put=(url,body,headers)=>fetch(url,{method:"PUT",body,headers,signal:AbortSignal.timeout(60000)});
async function issue(mime,size,client){const i=base({mime,size,client});const up=issueDirectUpload(i,env);if(!up)throw Error("issue falhou");keys.add(up.path);return {i,up};}
const del=async p=>{try{const path="/"+d.bucket+"/"+p;await fetch(d.origin+encodePath(path),{method:"DELETE",headers:signedHeaders(d.target,"DELETE",path,Buffer.alloc(0))});}catch{}};
try{
 // limites (politica local)
 ok("limite imagem 8 MB",directAllowed("planning","image/png",8*1024*1024).ok&&!directAllowed("planning","image/png",9*1024*1024).ok);
 ok("limite video curto 45 MB",directAllowed("planning","video/mp4",45*1024*1024).ok&&!directAllowed("planning","video/mp4",46*1024*1024).ok);
 ok("limite documento 10 MB",directAllowed("contract","application/pdf",10*1024*1024).ok&&!directAllowed("contract","application/pdf",11*1024*1024).ok);
 // 1: PNG 6 MB, PUT assinado, verificacao
 let {i,up}=await issue("image/png",6*1024*1024);
 let r=await put(up.uploadUrl,png(6*1024*1024),up.headers);ok("PUT assinado PNG 6 MB aceito (200)",r.status===200,"status "+r.status);
 const t=(await import("../../src/lib/media/direct.ts")).readTicket(up.ticket,UID,env);
 ok("verificacao tamanho/tipo/assinatura de conteudo",t&&(await verifyDirectUpload(t,env)).ok);
 // leitura privada: sem assinatura = negado; com assinatura = ok; assinatura adulterada = negado
 const objUrl=d.origin+encodePath("/"+d.bucket+"/"+up.path);
 // O R2 responde 400 (InvalidArgument: Authorization) a requisicao S3 anonima; o simulador responde 403. Qualquer resposta sem 2xx e sem corpo do objeto = negado.
 const anon=await fetch(objUrl);const anonBody=Buffer.from(await anon.arrayBuffer());
 ok("leitura sem assinatura negada (bucket privado)",[400,401,403].includes(anon.status)&&!anonBody.includes(Buffer.from([137,80,78,71])),"status "+anon.status);
 const get=O(presign(d.target,"GET","/"+d.bucket+"/"+up.path,60));
 ok("leitura por URL assinada (GET)",(await fetch(get,{headers:{range:"bytes=0-7"}})).status<300);
 ok("assinatura adulterada recusada",(await fetch(get.replace(/X-Amz-Signature=./,m=>m.endsWith("0")?"X-Amz-Signature=1":"X-Amz-Signature=0"))).status===403);
 // isolamento: URL assinada para o cliente A nao serve para o cliente B
 ok("URL do cliente A nao acessa caminho do cliente B",(await fetch(get.replace("/"+C1+"/","/"+C2+"/"))).status===403);
 // content-type diferente
 ({i,up}=await issue("image/png",5000));
 ok("content-type diferente recusado",(await put(up.uploadUrl,png(5000),{"content-type":"application/pdf"})).status===403);
 // tamanho diferente
 ({i,up}=await issue("image/png",5000));
 ok("tamanho diferente recusado",(await put(up.uploadUrl,png(5001),up.headers)).status===403);
 // expirada
 const exp=O(presign(d.target,"PUT","/"+d.bucket+"/"+C1+"/"+P+"/exp-"+run+".png",1,new Date(),{},{"content-type":"image/png","content-length":"100"}));
 await new Promise(r=>setTimeout(r,3500));ok("URL expirada recusada",(await put(exp,png(100),{"content-type":"image/png"})).status===403);
 // conteudo falso (.png com texto)
 ({i,up}=await issue("image/png",2000));const bad=Buffer.from("x".repeat(2000));
 await put(up.uploadUrl,bad,up.headers);const tb=(await import("../../src/lib/media/direct.ts")).readTicket(up.ticket,UID,env);
 ok("conteudo que nao e PNG recusado e objeto removido",!(await verifyDirectUpload(tb,env)).ok&&(await fetch(O(presign(d.target,"GET","/"+d.bucket+"/"+up.path,60)))).status===404);
 // video curto 40 MB
 ({i,up}=await issue("video/mp4",40*1024*1024));
 r=await put(up.uploadUrl,mp4(40*1024*1024),up.headers);ok("PUT assinado MP4 40 MB aceito",r.status===200,"status "+r.status);
 // CORS (informativo): preflight com a origem configurada em R2_CORS_ORIGIN
 if(process.env.R2_CORS_ORIGIN){const o=await fetch(up.uploadUrl,{method:"OPTIONS",headers:{origin:process.env.R2_CORS_ORIGIN,"access-control-request-method":"PUT","access-control-request-headers":"content-type"}});ok("CORS permite PUT da origem configurada",o.status<300&&o.headers.get("access-control-allow-origin")!==null,"status "+o.status);
  const n=await fetch(up.uploadUrl,{method:"OPTIONS",headers:{origin:"https://origem-nao-autorizada.example","access-control-request-method":"PUT","access-control-request-headers":"content-type"}});ok("CORS recusa origem nao autorizada",n.status>=400&&n.headers.get("access-control-allow-origin")===null,"status "+n.status);}
 else console.log("INFO    CORS nao testado (defina R2_CORS_ORIGIN=https://dominio)");
}catch(e){ok("execucao sem excecao",false,String(e.message).slice(0,120));}
finally{for(const p of keys)await del(p);await del(C1+"/"+P+"/exp-"+run+".png");}
const f=results.filter(x=>!x[1]).length;console.log("\nRESULTADO: "+(results.length-f)+"/"+results.length+(f?" - FALHOU":" - APROVADO")+" (objetos sinteticos removidos)");process.exit(f?1:0);
