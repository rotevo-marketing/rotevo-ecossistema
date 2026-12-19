import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {presign,signedHeaders} from "../../src/lib/media/s3sign.ts";
import {formatTier,mediaLimits,uploadAllowed,externalLink} from "../../src/lib/media/policy.ts";
import {activeBackend,r2Config,putObject,removeObject,signedUrl} from "../../src/lib/media/storage.ts";
import {validateMedia,mediaAssetIds} from "../../src/lib/editorial/media.ts";

test("SigV4 reproduz o vetor oficial da AWS (URL pre-assinada de GET)",()=>{
 const t={host:"examplebucket.s3.amazonaws.com",region:"us-east-1",accessKeyId:"AKIAIOSFODNN7EXAMPLE",secretAccessKey:"wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"};
 const url=presign(t,"GET","/test.txt",86400,new Date("2013-05-24T00:00:00Z"));
 assert.match(url,/X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
});
test("politica: formatos leves ficam na Rotevo; video longo, live e podcast so por link",()=>{
 for(const f of ["Reels","Stories","Imagem estática","Carrossel","Short","Reels / vídeo vertical 9:16","Carrossel de 7 slides","Artigo"])assert.equal(formatTier(f),"light",f);
 for(const f of ["Vídeo","Vídeo horizontal 16:9","Live","Podcast"])assert.equal(formatTier(f),"heavy",f);
});
test("limites de envio sao configuraveis e nunca passam do teto do envio intermediado",()=>{
 const d=mediaLimits({});assert.equal(d.imageBytes,4*1024*1024);
 const c=mediaLimits({ROTEVO_MEDIA_MAX_IMAGE_MB:"2",ROTEVO_MEDIA_MAX_SHORT_VIDEO_MB:"3"});assert.equal(c.imageBytes,2*1024*1024);assert.equal(c.shortVideoBytes,3*1024*1024);
 assert.equal(mediaLimits({ROTEVO_MEDIA_MAX_IMAGE_MB:"500"}).imageBytes,4*1024*1024);
 assert.equal(mediaLimits({ROTEVO_MEDIA_MAX_IMAGE_MB:"abc"}).imageBytes,4*1024*1024);
 assert.equal(uploadAllowed("image/png",3*1024*1024,c).ok,false);
 assert.equal(uploadAllowed("video/mp4",3*1024*1024,c).ok,true);
 const r=uploadAllowed("video/mp4",9*1024*1024,c);assert.equal(r.ok,false);assert.match(r.reason,/Google Drive|YouTube/);
 assert.equal(uploadAllowed("image/png",0,c).ok,false);
});
test("link externo: so https de Drive/YouTube, sem credenciais",()=>{
 assert.ok(externalLink("https://drive.google.com/file/d/abc/view"));assert.ok(externalLink("https://youtu.be/abc"));
 for(const bad of ["http://drive.google.com/x","https://evil.example/x","https://user:pw@drive.google.com/x","javascript:alert(1)","https://drive.google.com.evil.example/x",42,"https://drive.google.com/"+"a".repeat(2100)])assert.equal(externalLink(bad),null,String(bad).slice(0,40));
});
test("manifesto aceita slide de link, sem ativo copiado, e recusa link inseguro",()=>{
 const ok=validateMedia({slides:[{id:"l1",kind:"link",url:"https://drive.google.com/file/d/abc/view",title:"Bruto"}]});
 assert.equal(ok.slides[0].kind,"link");assert.deepEqual(mediaAssetIds(ok),[]);
 assert.equal(validateMedia({slides:[{id:"l1",kind:"link",url:"https://evil.example/x"}]}),null);
 assert.equal(validateMedia({slides:[{id:"l1",kind:"link",url:"https://youtu.be/a",asset:"asset://11111111-1111-4111-8111-111111111111"}]}),null);
});
test("backend: R2 so quando configurado; padrao continua Supabase",()=>{
 assert.equal(activeBackend({}),"supabase");assert.equal(activeBackend({ROTEVO_MEDIA_BACKEND:"r2"}),"supabase");
 const env={ROTEVO_MEDIA_BACKEND:"r2",R2_ACCOUNT_ID:"0123456789abcdef0123456789abcdef",R2_BUCKET:"rotevo-midia-lab",R2_ACCESS_KEY_ID:"AK",R2_SECRET_ACCESS_KEY:"SK"};
 assert.equal(activeBackend(env),"r2");assert.equal(r2Config({...env,R2_BUCKET:"X_"}),null);
});
test("R2: PUT/DELETE assinados, URL de leitura curta e privada, sem tocar a rede real",async()=>{
 const env={ROTEVO_MEDIA_BACKEND:"r2",R2_ACCOUNT_ID:"0123456789abcdef0123456789abcdef",R2_BUCKET:"rotevo-midia-lab",R2_ACCESS_KEY_ID:"AK",R2_SECRET_ACCESS_KEY:"SK"};
 const calls=[];const fetcher=async(u,o)=>{calls.push([u,o.method,o.headers]);return {ok:true}};
 assert.equal(await putObject({},"r2","c/p/x.png",new Uint8Array([1,2,3]),"image/png",env,fetcher),true);
 await removeObject({},"r2","c/p/x.png",env,fetcher);
 assert.equal(calls[0][0],"https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/rotevo-midia-lab/c/p/x.png");
 assert.equal(calls[0][1],"PUT");assert.match(calls[0][2].authorization,/^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
 assert.equal(calls[1][1],"DELETE");
 const url=await signedUrl({},"r2","c/p/x.png",99999,"a b.png",env);
 assert.match(url,/^https:\/\/0123456789abcdef0123456789abcdef\.r2\.cloudflarestorage\.com\/rotevo-midia-lab\/c\/p\/x\.png\?/);
 assert.match(url,/X-Amz-Expires=3600/);assert.doesNotMatch(url,/SK/);assert.match(url,/response-content-disposition/);
 assert.equal(await signedUrl({},"r2","x",60,undefined,{}),null);
 assert.equal(await putObject({},"r2","x",new Uint8Array([1]),"image/png",{},fetcher),false);
});
test("rota de envio usa a politica e o backend; formato pesado nao aceita video armazenado",()=>{
 const a=readFileSync("src/app/api/assets/route.ts","utf8"),u=readFileSync("src/app/api/admin/project/update/route.ts","utf8"),m=readFileSync("supabase/migrations/20261219160000_media_storage_backend.sql","utf8");
 assert.match(a,/uploadAllowed\(file\.type,file\.size\)/);assert.match(a,/activeBackend\(\)/);
 assert.match(u,/formatTier\([^)]*\)==="heavy"&&media\.slides\.some\(s=>s\.kind==="video"\)/);
 assert.match(m,/default 'supabase'/);assert.doesNotMatch(m,/delete|update public|truncate/i);
});
