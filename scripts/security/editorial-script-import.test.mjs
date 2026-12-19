import test from "node:test";
import assert from "node:assert/strict";
import {parseTable,previewImport,buildItems,IMPORT_LIMITS} from "../../src/lib/editorial/scriptImport.ts";
const CH=["Instagram","LinkedIn","YouTube","Tráfego pago"];
test("tabela: CSV com ;, TSV colado, aspas, quebra de linha e BOM",()=>{
 assert.deepEqual(parseTable("a;b\n1;2"),[["a","b"],["1","2"]]);
 assert.deepEqual(parseTable("a\tb\n1\t2\r\n"),[["a","b"],["1","2"]]);
 assert.deepEqual(parseTable('\uFEFFa,b\n"x, y","l1\nl2"\n"he said ""hi""",z'),[["a","b"],["x, y","l1\nl2"],['he said "hi"',"z"]]);
});
test("previa: valida, normaliza canal/data e nao inventa canal",()=>{
 const r=previewImport("Título;Canal;Formato;Data;Roteiro;Link\nAbertura;instagram;Reels;05/01/2027;Gancho em 3s;https://docs.google.com/document/d/1\nSem data;LinkedIn;Carrossel;;;\nCanal X;Orkut;Reels;2027-01-06;;\nLink ruim;YouTube;Vídeo;2027-01-07;;http://x.test\nData falsa;YouTube;Vídeo;31/02/2027;;",[],CH);
 assert.deepEqual(r.rows.map(x=>x.status),["novo","erro","erro","erro","erro"]);
 assert.deepEqual(r.rows[0].item,{title:"Abertura",channel:"Instagram",format:"Reels",publishDate:"2027-01-05",ideaSummary:"Gancho em 3s",briefUrl:"https://docs.google.com/document/d/1"});
 assert.match(r.rows[1].errors.join(),/Data inválida/);assert.match(r.rows[2].errors.join(),/Canal desconhecido/);assert.match(r.rows[3].errors.join(),/HTTPS/);assert.equal(r.creatable,1);
});
test("deduplicacao: contra o calendario (ignora excluidos) e dentro do lote; acento e caixa nao enganam",()=>{
 const ex=[{title:"Lançamento",channel:"Instagram",publishDate:"2027-02-01"},{title:"Velho",channel:"Instagram",publishDate:"2027-02-02",deletedAt:"2026-01-01T00:00:00Z"}];
 const r=previewImport("titulo,canal,data\nLANCAMENTO,Instagram,2027-02-01\nVelho,Instagram,2027-02-02\nNovo,YouTube,2027-02-03\nnovo ,youtube,03/02/2027",ex,CH);
 assert.deepEqual(r.rows.map(x=>x.status),["duplicado_existente","novo","novo","duplicado_lote"]);assert.equal(r.creatable,2);
});
test("limites: cabecalho obrigatorio, 50 linhas, roteiro longo, teto de 300 por projeto, caracteres de controle",()=>{
 assert.match(previewImport("so uma linha",[],CH).fatal,/cabeçalho/);
 assert.match(previewImport("canal,formato\nA,B",[],CH).fatal,/título/);
 const many="titulo,data\n"+Array.from({length:IMPORT_LIMITS.rows+1},(_,i)=>"t"+i+",2027-01-01").join("\n");assert.match(previewImport(many,[],CH).fatal,/50 linhas/);
 assert.match(previewImport("titulo,data,roteiro\nA,2027-01-01,"+"x".repeat(1201),[],CH).rows[0].errors.join(),/Roteiro/);
 const full=Array.from({length:299},(_,i)=>({title:"e"+i,channel:"Instagram",publishDate:"2027-01-01"}));
 const r=previewImport("titulo,data\nA,2027-01-01\nB,2027-01-02",full,CH);assert.deepEqual(r.rows.map(x=>x.status),["novo","erro"]);
 assert.equal(previewImport("titulo,data\nA\u0000B,2027-01-01",[],CH).rows[0].item.title,"AB");
});
test("itens gerados: ideia privada, versao 01, sem compartilhamento, ids novos; duplicados e erros ficam de fora",()=>{
 const r=previewImport("titulo,data\nA,2027-01-01\nA,2027-01-01\n,2027-01-01",[],CH);let n=0;
 const items=buildItems(r.rows,()=>"id"+ ++n);
 assert.equal(items.length,1);assert.deepEqual(items[0],{id:"id1",version:"01",status:"idea",visibleToClient:false,caption:"",title:"A",channel:"Instagram",format:"Reels",publishDate:"2027-01-01"});
});
