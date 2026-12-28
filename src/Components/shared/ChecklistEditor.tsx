"use client";
import {useState,type DragEvent} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";

export type ChecklistStep={id:string;text:string;done:boolean;owner?:string;dueDate?:string};
/**
 * Checklist reutilizável (tarefas, subtarefas e, depois, Conteúdo): círculo de conclusão, edição direta,
 * adição rápida por Enter, reordenação por arrastar (com setas como alternativa acessível), progresso e
 * identificação interno/compartilhado. withMeta exibe responsável e prazo por etapa quando o contrato permite.
 */
export default function ChecklistEditor<T extends ChecklistStep>({steps,onChange,audience,max=50,disabled=false,withMeta=false,title="Checklist"}:{steps:T[];onChange:(steps:T[])=>void;audience:"internal"|"client";max?:number;disabled?:boolean;withMeta?:boolean;title?:string}){
 const [text,setText]=useState("");
 const [dragId,setDragId]=useState<string|null>(null);
 const [overId,setOverId]=useState<string|null>(null);
 const done=steps.filter(step=>step.done).length;
 const percent=steps.length?Math.round(done/steps.length*100):0;
 const add=()=>{const value=text.trim();if(!value||steps.length>=max)return;onChange([...steps,{id:crypto.randomUUID(),text:value,done:false} as T]);setText("");};
 const move=(index:number,delta:-1|1)=>{const target=index+delta;if(target<0||target>=steps.length)return;const next=[...steps];[next[index],next[target]]=[next[target],next[index]];onChange(next);};
 const dropOn=(targetId:string)=>{if(!dragId||dragId===targetId)return;const from=steps.findIndex(step=>step.id===dragId),to=steps.findIndex(step=>step.id===targetId);if(from<0||to<0)return;const next=[...steps];const [item]=next.splice(from,1);next.splice(to,0,item);onChange(next);};
 const patch=(id:string,change:Partial<ChecklistStep>)=>onChange(steps.map(step=>step.id===id?{...step,...change}:step));
 const icon="shrink-0 cursor-pointer rounded p-1 text-[#8A93A6] hover:bg-[#EAF3FF] hover:text-[#0060B9] disabled:cursor-default disabled:opacity-30";
 return <div data-rv-checklist={audience} className="min-w-0">
  <div className="flex flex-wrap items-center gap-2">
   <p className="text-xs font-semibold text-[#323647]">{title}</p>
   <span className={"rounded-full px-2 py-0.5 text-[10px] font-semibold "+(audience==="client"?"bg-[#E5F1FF] text-[#0060B9]":"bg-[#EDF0F6] text-[#4A5368]")}>{audience==="client"?"Compartilhado com o cliente":"Interno"}</span>
   <span aria-live="polite" className="ml-auto text-[11px] text-[#5B6578]">{done}/{steps.length} · {percent}%</span>
  </div>
  <div role="progressbar" aria-label="Progresso do checklist" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#E3E7F0]"><div className="h-full rounded-full bg-[#00C875] transition-all" style={{width:percent+"%"}}/></div>
  <ul className="mt-1">
   {steps.map((step,index)=><li key={step.id} data-checklist-done={step.done} draggable={!disabled&&steps.length>1}
    onDragStart={(event:DragEvent)=>{if((event.target as HTMLElement).closest("input[type=text],input[type=date]")){event.preventDefault();return;}event.dataTransfer.setData("text/plain",step.id);event.dataTransfer.effectAllowed="move";setDragId(step.id);}}
    onDragOver={(event:DragEvent)=>{if(dragId){event.preventDefault();setOverId(step.id);}}}
    onDrop={(event:DragEvent)=>{event.preventDefault();dropOn(step.id);setDragId(null);setOverId(null);}}
    onDragEnd={()=>{setDragId(null);setOverId(null);}}
    className={"group flex min-w-0 items-center gap-2 rounded-md px-1 py-0.5 hover:bg-[#F5F7FB] "+(dragId===step.id?"opacity-40 ":"")+(overId===step.id&&dragId&&dragId!==step.id?"border-t-2 border-[#0073EA]":"border-t-2 border-transparent")}>
    <span aria-hidden="true" className="hidden shrink-0 cursor-grab text-[#B4BBCB] group-hover:inline-flex"><svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.2"/><circle cx="9" cy="3" r="1.2"/><circle cx="3" cy="7" r="1.2"/><circle cx="9" cy="7" r="1.2"/><circle cx="3" cy="11" r="1.2"/><circle cx="9" cy="11" r="1.2"/></svg></span>
    <input type="checkbox" className="rv-check-circle" aria-label={"Concluir etapa "+step.text} checked={step.done} disabled={disabled} onChange={e=>patch(step.id,{done:e.target.checked})}/>
    <input type="text" aria-label="Etapa do checklist" value={step.text} maxLength={240} required disabled={disabled} onChange={e=>patch(step.id,{text:e.target.value})} className={"min-w-0 flex-1 rounded border-0 bg-transparent px-1 py-1 text-sm outline-none focus:bg-white focus:ring-1 focus:ring-[#0073EA] "+(step.done?"text-[#8A93A6] line-through":"text-[#283247]")}/>
    {withMeta&&<>
     <input aria-label={"Responsável pela etapa "+step.text} value={step.owner??""} maxLength={120} placeholder="Responsável" disabled={disabled} onChange={e=>patch(step.id,{owner:e.target.value})} className="hidden w-28 shrink-0 rounded border-0 bg-transparent px-1 py-1 text-xs text-[#5B6578] outline-none placeholder:text-[#B4BBCB] hover:bg-white focus:bg-white focus:ring-1 focus:ring-[#0073EA] sm:block"/>
     <input type="date" aria-label={"Prazo da etapa "+step.text} value={step.dueDate??""} disabled={disabled} onChange={e=>patch(step.id,{dueDate:e.target.value})} className="w-[132px] shrink-0 rounded border-0 bg-transparent px-1 py-1 text-xs text-[#5B6578] outline-none hover:bg-white focus:bg-white focus:ring-1 focus:ring-[#0073EA]"/>
    </>}
    <span className="flex shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
     <button type="button" aria-label={"Mover etapa para cima: "+step.text} disabled={disabled||index===0} onClick={()=>move(index,-1)} className={icon}><span className="block rotate-180"><RotevoTablerIcon name="chevron-down" size={14} stroke={1.8}/></span></button>
     <button type="button" aria-label={"Mover etapa para baixo: "+step.text} disabled={disabled||index===steps.length-1} onClick={()=>move(index,1)} className={icon}><RotevoTablerIcon name="chevron-down" size={14} stroke={1.8}/></button>
     <button type="button" aria-label={"Remover etapa "+step.text} disabled={disabled} onClick={()=>onChange(steps.filter(x=>x.id!==step.id))} className="shrink-0 cursor-pointer rounded p-1 text-[#8A93A6] hover:bg-[#FDE9EC] hover:text-[#B33653]"><RotevoTablerIcon name="trash" size={14} stroke={1.8}/></button>
    </span>
   </li>)}
  </ul>
  <div className="mt-0.5 flex items-center gap-2 px-1">
   <span aria-hidden="true" className="text-[#8A93A6]"><RotevoTablerIcon name="square-rounded-plus" size={16} stroke={1.8}/></span>
   <input type="text" aria-label="Nova etapa do checklist" value={text} maxLength={240} disabled={disabled||steps.length>=max} placeholder={steps.length>=max?"Limite de "+max+" etapas":"Adicionar etapa (Enter)"} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();add();}}} onBlur={add} className="min-w-0 flex-1 rounded border-0 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-[#8A93A6] focus:bg-white focus:ring-1 focus:ring-[#0073EA]"/>
  </div>
 </div>;
}
