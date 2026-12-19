"use client";
import {useId,useState} from "react";
import {buildItems,previewImport,IMPORT_LIMITS,type ImportRow,type ExistingItem} from "@/lib/editorial/scriptImport";
import {editorialChannels} from "@/lib/editorial/channels";
const STATUS:Record<ImportRow["status"],string>={novo:"Novo",duplicado_existente:"Já existe",duplicado_lote:"Repetido no lote",erro:"Erro"};
type NewItem=ReturnType<typeof buildItems>[number];
/** Importacao de roteiros em lote com previa. Nada e gravado antes da confirmacao; itens nascem como ideia privada. */
export default function ScriptImportPanel({existing,disabled,onConfirm}:{existing:ExistingItem[];disabled:boolean;onConfirm:(items:NewItem[])=>Promise<boolean>}){
 const id=useId(),[text,setText]=useState(""),[rows,setRows]=useState<ImportRow[]|null>(null),[fatal,setFatal]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState("");
 const creatable=rows?.filter(r=>r.status==="novo").length??0;
 function preview(value=text){setDone("");const r=previewImport(value,existing,editorialChannels.map(c=>c.value));setFatal(r.fatal??"");setRows(r.fatal?null:r.rows);}
 async function pick(file:File|undefined){if(!file)return;if(file.size>400000){setFatal("Arquivo acima de 400 KB.");setRows(null);return;}const value=await file.text();setText(value);preview(value);}
 async function confirm(){if(!rows||!creatable||busy)return;setBusy(true);const items=buildItems(rows,()=>crypto.randomUUID());const ok=await onConfirm(items);setBusy(false);if(ok){setDone(items.length+" conteúdo(s) importado(s) como ideia privada.");setRows(null);setText("");}}
 return <details className="border-t border-[#E3E6ED] py-3">
  <summary className="min-h-9 cursor-pointer rounded-lg px-2 py-2 text-xs font-medium text-[#0060B9] hover:bg-[#E5F1FF]">Importar roteiros em lote</summary>
  <div className="mt-2 space-y-3 text-xs">
   <p>Cole uma tabela (planilha, CSV ou TSV) com cabeçalho: <strong>título, data</strong> (obrigatórios), canal, formato, roteiro (até {IMPORT_LIMITS.summary} caracteres) e link. Até {IMPORT_LIMITS.rows} linhas por vez. Os conteúdos entram como ideia privada, sem compartilhamento nem aprovação.</p>
   <label htmlFor={id+"-t"} className="block font-medium">Tabela de roteiros</label>
   <textarea id={id+"-t"} rows={5} value={text} maxLength={400000} onChange={e=>setText(e.target.value)} className="block w-full rounded-lg border px-3 py-2 font-mono text-xs"/>
   <div className="flex flex-wrap items-center gap-2">
    <label className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border px-3 py-1.5 font-semibold focus-within:ring-2 focus-within:ring-[#0073EA]">Carregar arquivo CSV/TSV<input type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" className="sr-only" disabled={disabled||busy} onChange={e=>{void pick(e.currentTarget.files?.[0]);e.currentTarget.value="";}}/></label>
    <button type="button" disabled={disabled||busy||!text.trim()} onClick={()=>preview()} className="min-h-9 rounded-lg border px-3 py-1.5 font-semibold disabled:opacity-50">Pré-visualizar</button>
   </div>
   {fatal&&<p role="alert" className="rounded-lg bg-red-50 p-2 text-red-800">{fatal}</p>}
   {done&&<p role="status" className="rounded-lg bg-emerald-50 p-2 text-emerald-800">{done}</p>}
   {rows&&<div role="region" aria-label="Prévia da importação" tabIndex={0} className="overflow-x-auto">
    <table className="w-full min-w-[560px] text-left"><caption className="mb-1 text-left font-medium">{creatable} de {rows.length} linha(s) serão importadas.</caption>
     <thead><tr><th scope="col" className="p-1">Linha</th><th scope="col" className="p-1">Situação</th><th scope="col" className="p-1">Título</th><th scope="col" className="p-1">Canal</th><th scope="col" className="p-1">Data</th><th scope="col" className="p-1">Observação</th></tr></thead>
     <tbody>{rows.map(r=><tr key={r.line} className="border-t"><td className="p-1">{r.line}</td><td className="p-1 font-semibold">{STATUS[r.status]}</td><td className="p-1">{r.item?.title??"—"}</td><td className="p-1">{r.item?.channel??"—"}</td><td className="p-1">{r.item?.publishDate??"—"}</td><td className="p-1">{r.errors.join(" ")}</td></tr>)}</tbody></table>
    <button type="button" disabled={disabled||busy||!creatable} onClick={()=>void confirm()} className="mt-2 min-h-9 rounded-lg bg-[#0073EA] px-3 py-1.5 font-semibold text-white disabled:opacity-50">{busy?"Importando…":"Importar "+creatable+" conteúdo(s)"}</button>
   </div>}
  </div>
 </details>;
}
