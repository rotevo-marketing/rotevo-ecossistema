// Assinatura AWS SigV4 minima (compativel com Cloudflare R2), sem dependencias externas.
// Usada somente no servidor. As chaves nunca chegam ao navegador; so URLs assinadas e curtas.
import {createHash,createHmac} from "node:crypto";
const hex=(b:Buffer|string)=>createHash("sha256").update(b).digest("hex");
const hmac=(k:Buffer|string,d:string)=>createHmac("sha256",k).update(d).digest();
const enc=(s:string)=>encodeURIComponent(s).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
export type S3Target={host:string;region:string;accessKeyId:string;secretAccessKey:string};
export const encodePath=(p:string)=>p.split("/").map(enc).join("/");
const stamp=(d:Date)=>d.toISOString().replace(/[:-]|\.\d{3}/g,"");
function signingKey(secret:string,date:string,region:string){return hmac(hmac(hmac(hmac("AWS4"+secret,date),region),"s3"),"aws4_request");}
/** URL assinada (query) para GET/PUT/DELETE de um objeto. */
export function presign(t:S3Target,method:"GET"|"PUT"|"DELETE"|"HEAD",path:string,expires:number,now=new Date(),extra:Record<string,string>={},signed:Record<string,string>={}){
 const amz=stamp(now),date=amz.slice(0,8),scope=date+"/"+t.region+"/s3/aws4_request";
 const q:Record<string,string>={"X-Amz-Algorithm":"AWS4-HMAC-SHA256","X-Amz-Credential":t.accessKeyId+"/"+scope,"X-Amz-Date":amz,"X-Amz-Expires":String(expires),"X-Amz-SignedHeaders":["host",...Object.keys(signed)].map(n=>n.toLowerCase()).sort().join(";"),...extra};
 const canonicalQuery=Object.keys(q).sort().map(k=>enc(k)+"="+enc(q[k])).join("&");
 const canonicalPath=encodePath(path);
 // Cabecalhos assinados (ex.: content-type, content-length) obrigam o cliente a enviar exatamente esses valores.
 const hdr:Record<string,string>={host:t.host,...Object.fromEntries(Object.entries(signed).map(([k,v])=>[k.toLowerCase(),String(v).trim()]))};
 const hn=Object.keys(hdr).sort();
 const canonical=[method,canonicalPath,canonicalQuery,hn.map(n=>n+":"+hdr[n]+"\n").join(""),hn.join(";"),"UNSIGNED-PAYLOAD"].join("\n");
 const sts=["AWS4-HMAC-SHA256",amz,scope,hex(canonical)].join("\n");
 const sig=createHmac("sha256",signingKey(t.secretAccessKey,date,t.region)).update(sts).digest("hex");
 return "https://"+t.host+canonicalPath+"?"+canonicalQuery+"&X-Amz-Signature="+sig;
}
/** Cabecalhos Authorization para chamadas servidor-a-servidor (PUT/DELETE com corpo conhecido). */
export function signedHeaders(t:S3Target,method:string,path:string,body:Buffer,contentType?:string,now=new Date(),more:Record<string,string>={}){
 const amz=stamp(now),date=amz.slice(0,8),scope=date+"/"+t.region+"/s3/aws4_request",payload=hex(body);
 const h:Record<string,string>={host:t.host,"x-amz-content-sha256":payload,"x-amz-date":amz,...(contentType?{"content-type":contentType}:{}),...more};
 const names=Object.keys(h).sort();
 const canonical=[method,encodePath(path),"",...names.map(n=>n+":"+h[n]),"",names.join(";"),payload].join("\n");
 const sts=["AWS4-HMAC-SHA256",amz,scope,hex(canonical)].join("\n");
 const sig=createHmac("sha256",signingKey(t.secretAccessKey,date,t.region)).update(sts).digest("hex");
 const {host:_h,...rest}=h;void _h;
 return {...rest,authorization:"AWS4-HMAC-SHA256 Credential="+t.accessKeyId+"/"+scope+", SignedHeaders="+names.join(";")+", Signature="+sig};
}
