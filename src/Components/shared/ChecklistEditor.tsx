"use client";
import {useState} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";

export type ChecklistStep={id:string;text:string;done:boolean};
/** Checklist compacto: marcação, edição na própria linha, remoção, adição por Enter e indicador de progresso. */
export default function ChecklistEditor<T extends ChecklistStep>({steps,onChange,audience,max=50,disabled=false}:{steps:T[];onChange:(steps:T[])=>void;audience:"internal"|"client";max?:number;disabled?:boolean}){
 const [text,setText]=useState("");
 const done=steps.filter(step=>step.done).length;
 const percent=steps.length?Math.round(done/steps.length*100):0;
 const add=()=>{const value=text.trim();if(!value||steps.length>=max)return;onChange([...steps,{id:crypto.randomUUID(),text:value,done:false} as T]);setText("");};
 const move=(index:number,delta:-1|1)=>{const target=index+delta;if(target<0||target>=steps.length)return;const next=[...steps];[next[index],next[target]]=[next[target],next[index]];onChange(next);};
 const patch=(id:string,change:Partial<ChecklistStep>)=>onChange(steps.map(step=>step.id===id?{...step,...change}:step));
 return <div data-rv-checklist={audience} className="rounded-lg border border-[#E3E7F0] bg-white p-2.5">
  <div className="flex flex-wrap items-center gap-2">
   <p className="text-xs font-semibold text-[#323647]">Checklist</p>
   <span className={"rounded-full px-2 py-0.5 text-[10px] font-semibold "+(audience==="client"?"bg-[#E5F1FF] text-[#0060B9]":"bg-[#EDF0F6] text-[#4A5368]")}>{audience==="client"?"Compartilhado com o cliente":"Interno"}</span>
   <span aria-live="polite" className="ml-auto text-[11px] text-[#5B6578]">{done}/{steps.length} · {percent}%</span>
  </div>
  <div role="progressbar" aria-label="Progresso do checklist" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-2 h-1 overflow-hidden rounded-full bg-[#E3E7F0]"><div className="h-full rounded-full bg-[#00C875] transition-all" style={{width:percent+"%"}}/></div>
  <ul className="mt-1.5">
   {steps.map((step,index)=><li key={step.id} data-checklist-done={step.done} className="group flex min-w-0 items-center gap-2 rounded-md px-1 py-1 hover:bg-[#F7F8FB]">
    <input type="checkbox" aria-label={"Concluir etapa "+step.text} checked={step.done} disabled={disabled} onChange={e=>patch(step.id,{done:e.target.checked})} className="h-4 w-4 shrink-0 cursor-pointer accent-[#00C875]"/>
    <input aria-label="Etapa do checklist" value={step.text} maxLength={240} required disabled={disabled} onChange={e=>patch(step.id,{text:e.target.value})} className={"min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm outline-none focus:border-[#0073EA] "+(step.done?"text-[#7B8499] line-through":"text-[#283247]")}/>
    <span className="flex shrink-0 opacity-60 group-hover:opacity-100 focus-within:opacity-100"><button type="button" aria-label={"Mover etapa para cima: "+step.text} disabled={disabled||index===0} onClick={()=>move(index,-1)} className="cursor-pointer rounded p-1 text-[#8A93A6] hover:bg-[#EAF3FF] hover:text-[#0060B9] disabled:cursor-default disabled:opacity-30"><span className="block rotate-180"><RotevoTablerIcon name="chevron-down" size={14} stroke={1.8}/></span></button><button type="button" aria-label={"Mover etapa para baixo: "+step.text} disabled={disabled||index===steps.length-1} onClick={()=>move(index,1)} className="cursor-pointer rounded p-1 text-[#8A93A6] hover:bg-[#EAF3FF] hover:text-[#0060B9] disabled:cursor-default disabled:opacity-30"><RotevoTablerIcon name="chevron-down" size={14} stroke={1.8}/></button></span>
    <button type="button" aria-label={"Remover etapa "+step.text} disabled={disabled} onClick={()=>onChange(steps.filter(x=>x.id!==step.id))} className="shrink-0 cursor-pointer rounded p-1 text-[#8A93A6] opacity-60 hover:bg-[#FDE9EC] hover:text-[#B33653] hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"><RotevoTablerIcon name="trash" size={15} stroke={1.8}/></button>
   </li>)}
  </ul>
  <div className="mt-1 flex items-center gap-2 px-1">
   <RotevoTablerIcon name="square-rounded-plus" size={15} stroke={1.8}/>
   <input aria-label="Nova etapa do checklist" value={text} maxLength={240} disabled={disabled||steps.length>=max} placeholder={steps.length>=max?"Limite de "+max+" etapas":"Adicionar etapa e pressionar Enter"} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();add();}}} onBlur={add} className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-1 text-sm outline-none placeholder:text-[#8A93A6] focus:border-[#0073EA]"/>
  </div>
 </div>;
}
