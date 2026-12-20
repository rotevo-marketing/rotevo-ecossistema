// Simulador local de R2/S3 (somente loopback, dados sinteticos, em memoria). Verifica SigV4 de verdade:
// recalcula a assinatura da URL pre-assinada (PUT) e dos cabecalhos Authorization (HEAD/GET/DELETE).
import http from "node:http";
import {presign,signedHeaders} from "../../src/lib/media/s3sign.ts";
export async function startR2Simulator({accessKeyId,secretAccessKey,bucket}){
 const store=new Map(),log=[];let host="";
 const t=()=>({host,region:"auto",accessKeyId,secretAccessKey});
 const srv=http.createServer(async(q,r)=>{
  const url=new URL(q.url,"http://x"),path=decodeURIComponent(url.pathname);
  const done=(c,h={})=>{r.writeHead(c,h);r.end()};
  const key=path.startsWith("/"+bucket+"/")?path.slice(bucket.length+2):null;if(!key)return done(404);
  const chunks=[];for await(const c of q)chunks.push(c);const body=Buffer.concat(chunks);
  if(q.method==="PUT"&&!url.searchParams.get("X-Amz-Signature")){
   // PUT servidor-a-servidor com cabecalho Authorization (SigV4 com hash do corpo).
   const au=q.headers.authorization??"",am=q.headers["x-amz-date"];if(!au||!am)return done(403);
   const w1=new Date(am.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,"$1-$2-$3T$4:$5:$6Z"));
   const e1=signedHeaders(t(),"PUT","/"+bucket+"/"+key,body,q.headers["content-type"],w1);
   if(e1.authorization!==au){log.push("badauth");return done(403);}
   store.set(key,{body,type:q.headers["content-type"]});return done(200);
  }
  if(q.method==="PUT"){
   // URL pre-assinada: valida expiracao, cabecalhos assinados e assinatura.
   const sp=url.searchParams,amz=sp.get("X-Amz-Date"),exp=Number(sp.get("X-Amz-Expires")),sig=sp.get("X-Amz-Signature");
   if(!amz||!sig)return done(403);
   const when=new Date(amz.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,"$1-$2-$3T$4:$5:$6Z"));
   if(Date.now()>when.getTime()+exp*1000){log.push("expired");return done(403);}
   const names=(sp.get("X-Amz-SignedHeaders")??"").split(";").filter(n=>n!=="host"),signed={};
   for(const n of names)signed[n]=n==="content-length"?String(body.length):String(q.headers[n]??"");
   const extra={};
   const expected=presign(t(),"PUT","/"+bucket+"/"+key,exp,when,extra,signed);
   if(new URL(expected).searchParams.get("X-Amz-Signature")!==sig){log.push("badsig");return done(403);}
   store.set(key,{body,type:q.headers["content-type"]});return done(200);
  }
  // GET com URL pre-assinada (leitura privada): valida expiracao e assinatura; o cabecalho Range nao e assinado.
  if(q.method==="GET"&&url.searchParams.get("X-Amz-Signature")){
   const sp=url.searchParams,amz0=sp.get("X-Amz-Date"),exp0=Number(sp.get("X-Amz-Expires"));
   const w=new Date(amz0.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,"$1-$2-$3T$4:$5:$6Z"));
   if(Date.now()>w.getTime()+exp0*1000)return done(403);
   const ex=presign(t(),"GET","/"+bucket+"/"+key,exp0,w,{},{});
   if(new URL(ex).searchParams.get("X-Amz-Signature")!==sp.get("X-Amz-Signature"))return done(403);
   const o0=store.get(key);if(!o0)return done(404);
   const m0=/bytes=(\d+)-(\d+)/.exec(q.headers.range??""),p0=m0?o0.body.subarray(+m0[1],+m0[2]+1):o0.body;
   r.writeHead(m0?206:200,{"content-length":p0.length,"content-type":o0.type});return r.end(p0);
  }
  // Cabecalhos Authorization (HEAD/GET/DELETE)
  const auth=q.headers.authorization??"",amz=q.headers["x-amz-date"];if(!auth||!amz)return done(403);
  const when=new Date(amz.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,"$1-$2-$3T$4:$5:$6Z"));
  if(Math.abs(Date.now()-when.getTime())>15*60*1000)return done(403);
  const more=q.headers.range?{range:q.headers.range}:{};
  const exp=signedHeaders(t(),q.method,"/"+bucket+"/"+key,Buffer.alloc(0),undefined,when,more);
  if(exp.authorization!==auth){log.push("badauth");return done(403);}
  const o=store.get(key);
  if(q.method==="DELETE"){store.delete(key);return done(204);}
  if(!o)return done(404);
  if(q.method==="HEAD")return done(200,{"content-length":o.body.length,"content-type":o.type});
  const m=/bytes=(\d+)-(\d+)/.exec(q.headers.range??""),part=m?o.body.subarray(+m[1],+m[2]+1):o.body;
  r.writeHead(m?206:200,{"content-length":part.length,"content-type":o.type});return r.end(part);
 });
 await new Promise(res=>srv.listen(0,"127.0.0.1",res));host="127.0.0.1:"+srv.address().port;
 return {origin:"http://"+host,store,log,close:()=>new Promise(res=>srv.close(res))};
}
