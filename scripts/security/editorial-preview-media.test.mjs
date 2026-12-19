import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const {validateMedia,readMedia,mediaAssetIds,previewSpec,MEDIA_LIMITS}=await import("../../src/lib/editorial/media.ts");
const A="asset://11111111-1111-4111-8111-111111111111",B="asset://22222222-2222-4222-8222-222222222222";
const slide=(id,over={})=>({id,kind:"image",asset:A,...over});

test("manifesto valido preserva ordem, capa e IDs estaveis de slide",()=>{
 const m=validateMedia({slides:[slide("a"),slide("b",{asset:B,alt:"Capa"})],coverId:"b"});
 assert.deepEqual(m.slides.map(s=>s.id),["a","b"]);assert.equal(m.coverId,"b");
});
test("manifesto invalido e recusado na gravacao",()=>{
 for(const bad of [{slides:"x"},{slides:[slide("a"),slide("a")]},{slides:[slide("a",{asset:"https://x.com/a.png"})]},{slides:[slide("a",{kind:"audio"})]},
  {slides:[slide("a")],coverId:"z"},{slides:[slide("a",{alt:"x".repeat(MEDIA_LIMITS.alt+1)})]},{slides:Array.from({length:MEDIA_LIMITS.slides+1},(_,i)=>slide("s"+i))},{slides:[slide("bad id!")]}])
  assert.equal(validateMedia(bad),null);
 assert.equal(validateMedia(undefined),undefined);
});
test("leitura tolerante descarta manifesto invalido sem lancar",()=>{assert.equal(readMedia({slides:[{x:1}]}),undefined);assert.equal(readMedia(null),undefined);});
test("ativos referenciados sao unicos (capa de video entra uma vez)",()=>{
 assert.deepEqual(mediaAssetIds({slides:[slide("a"),slide("b",{kind:"video",asset:B,poster:A})]}).sort(),[A.slice(8),B.slice(8)].sort());
});
test("proporcao e comportamento por canal e formato",()=>{
 assert.deepEqual([previewSpec("Instagram","Reels").kind,previewSpec("Instagram","Reels").ratio],["reel","9:16"]);
 assert.equal(previewSpec("Instagram","Stories").safeZone,true);
 assert.equal(previewSpec("Instagram","Carrossel").ratio,"4:5");assert.equal(previewSpec("LinkedIn","Carrossel").ratio,"1:1");
 assert.equal(previewSpec("YouTube","Vídeo").kind,"video");assert.equal(previewSpec("Site/Blog","Artigo").kind,"other");
});
test("projecao do cliente so repassa media valida e a rota admin valida, compara e confere posse dos ativos",()=>{
 const proj=readFileSync("src/lib/security/projectForClient.ts","utf8"),route=readFileSync("src/app/api/admin/project/update/route.ts","utf8");
 assert.match(proj,/readMedia\(/);
 assert.match(route,/validateMedia\(item\.media\)/);assert.match(route,/mediaChanged\(before,item\)/);
 assert.match(route,/from\("project_assets"\)[\s\S]{0,80}eq\("project_id",b\.projectId\)/);
 // a mudanca de midia nao conta como mudanca da ideia
 assert.doesNotMatch(route.match(/const referencesChanged=[^\n]*/)[0],/media/);
});
test("previa nao cria fluxo: sem chamadas de decisao, data ou publicacao",()=>{
 const c=readFileSync("src/Components/cliente/EditorialPreview.tsx","utf8");
 assert.doesNotMatch(c,/editorial\/decision|publishDate\s*:|\/api\/admin|publish\(/);
 assert.match(c,/preload="metadata"/);assert.match(c,/Reproduzir vídeo/);assert.match(c,/ArrowRight/);
});
test("autorizacao de midia do cliente exige modulo Conteudo e referencia na projecao publicada",()=>{
 const a=readFileSync("src/lib/operations/assets.ts","utf8");
 assert.match(a,/allowed\.modules\.includes\("content"\)&&assetReferences\(projectForClient\(/);
 assert.match(a,/if\(!asset\.project_id\|\|!\(allowed\?\.modules\.includes\("planning"\)\|\|allowed\?\.modules\.includes\("content"\)\)\)return false;/);
 const m=readFileSync("supabase/migrations/20261219150000_editorial_preview_media.sql","utf8");
 assert.match(m,/video\/mp4/);assert.doesNotMatch(m,/delete|truncate|drop table/i);
});
