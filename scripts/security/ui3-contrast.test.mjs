import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const luminance=hex=>hex.match(/../g).map(x=>Number.parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
test('work console metadata meets WCAG AA small-text contrast on its white surface',()=>{
 const source=readFileSync(new URL('../../src/Components/admin/AdminWorkConsole.tsx',import.meta.url),'utf8');
 const colors=[...source.matchAll(/<p className="mt-1 text-xs text-\[#([0-9A-Fa-f]{6})\]"/g)].map(x=>x[1]);
 assert.ok(colors.length>=2,'project and deadline metadata remain present');
 for(const color of colors)assert.ok(1.05/(luminance(color)+.05)>=4.5,`${color} must reach 4.5:1 on white`);
});


test('strategist overview and work console secondary text meet WCAG AA on tinted cards',()=>{
 const work=readFileSync(new URL('../../src/Components/admin/AdminWorkConsole.tsx',import.meta.url),'utf8');
 const overview=['AdminOperationsOverview','CentralTarefas','FinanceAgenda','WorkflowFocusQueue'].map(n=>readFileSync(new URL('../../src/Components/admin/'+n+'.tsx',import.meta.url),'utf8')).join('\n'); // painel agora e composto por estes componentes
 for(const [file,colors] of [["work console",[...work.matchAll(/text-\[#([0-9a-fA-F]{6})\]/g)].map(m=>m[1])],["overview",[...overview.matchAll(/text-\[#([0-9a-fA-F]{6})\]/g)].map(m=>m[1])]]){
  if(file==='work console')assert.ok(colors.includes('606D82'),file+' must use accessible secondary color');
  const secondary=[...new Set(colors.filter(color=>["606D82","69778E","7A8799","697386"].includes(color.toUpperCase())))];
  for(const fg of secondary)for(const bg of ["FFFFFF","F6F7FB","F7F8FB"]){
   const ratio=(luminance(bg)+.05)/(luminance(fg)+.05);
   assert.ok(ratio>=4.5,file+': '+fg+' on '+bg+' should be >=4.5:1, got '+ratio.toFixed(2));
  }
 }
});

test('client execution status and priority pills use accessible contrast',async()=>{
 // Comportamento: o texto do chip e escolhido por statusStyle (branco se >=4.5:1, senao preto). Verifica a regra no codigo
 // e que, para TODA cor de status/prioridade em uso, a opcao escolhida atinge 4.5:1.
 const cells=readFileSync(new URL('../../src/Components/shared/TaskCenterCells.tsx',import.meta.url),'utf8');
 assert.match(cells,/1\.05\/\(luminance\+0\.05\)>=4\.5\?"#fff":"#000"/);
 const {clientActionColor}=await import('../../src/lib/workflow/clientActionsContract.ts');
 const source=readFileSync(new URL('../../src/Components/cliente/ProjectTimeline.tsx',import.meta.url),'utf8');
 const fixed=[...source.matchAll(/color:"#([0-9a-fA-F]{6})"/g)].map(m=>m[1]);
 const journey=['pending','in_progress','submitted','in_review','correction_requested','validated','cancelled'].flatMap(st=>[clientActionColor(st).slice(1),clientActionColor(st,true).slice(1)]);
 const colors=[...new Set([...fixed,...journey])];
 assert.ok(colors.length>=8,'all task status and priority colors tested');
 for(const bg of colors){
  const L=luminance(bg),white=1.05/(L+.05),black=(L+.05)/.05;
  const chosen=white>=4.5?white:black;
  assert.ok(chosen>=4.5,'chip '+bg+' text must reach 4.5:1, got '+chosen.toFixed(2));
 }
});

test('UI3 selected task filters use the unified blue to meet AA',()=>{
 const css=readFileSync(new URL('../../src/app/rotevo-ui3.css',import.meta.url),'utf8');
 assert.match(css,/\.rv-ui3 \.rv-ui2-client-execution button\[aria-pressed="true"\]/);
 assert.match(css,/color:#0060B9/);
 const fg=luminance('0060B9'),bg=luminance('E5F1FF');
 const ratio=(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
 assert.ok(ratio>=4.5,'selected filter must meet 4.5:1 contrast');
});
