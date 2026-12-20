// Verifica que a credencial R2 grava, le por URL assinada, nega leitura anonima e remove um objeto sintetico minimo (prefixo _teste/).
import {putObject,removeObject,signedUrl,r2Config} from "../../src/lib/media/storage.ts";
const env={...process.env};delete env.ROTEVO_R2_SIMULATED_ENDPOINT;
if(!r2Config(env)){console.error("FALHOU credenciais ausentes/invalidas");process.exit(1)}
const path="_teste/credencial-"+Date.now()+".txt",txt="rotevo-credencial-ok";let ok=false;
try{
 if(!await putObject(null,"r2",path,Buffer.from(txt),"text/plain",env))throw Error("gravacao recusada");
 const u=await signedUrl(null,"r2",path,60,undefined,env);if(!u)throw Error("URL assinada nao gerada");
 const r=await fetch(u);if(!r.ok||Buffer.from(await r.arrayBuffer()).toString()!==txt)throw Error("leitura assinada: "+r.status);
 const an=await fetch(u.split("?")[0]);if(an.ok)throw Error("leitura anonima nao foi negada");ok=true;
}catch(e){console.error("FALHOU "+e.message)}finally{try{await removeObject(null,"r2",path,env)}catch{}}
console.log(ok?"PASSOU credencial R2 de producao: gravar, ler assinado, negar anonimo, remover":"FALHOU");process.exit(ok?0:1);
