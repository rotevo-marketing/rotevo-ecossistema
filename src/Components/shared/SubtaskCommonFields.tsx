"use client";
import {createContext,useContext,useState,type ReactNode} from "react";
import type {TaskPriority} from "@/lib/operations/taskPriority";
import {PrioritySelect} from "./TaskCenterCells";
import ChecklistEditor from "./ChecklistEditor";
import type {SubtaskMetadata} from "@/lib/workflow/clientActionsContract";
export type SubtaskDraft={title:string;startDate:string;dueDate:string;priority:TaskPriority|undefined;instructions:string;reference:string;checklist:SubtaskMetadata["checklist"]};
export const emptySubtask=():SubtaskDraft=>({title:"",startDate:"",dueDate:"",priority:"normal",instructions:"",reference:"",checklist:[]});
type DraftState={value:SubtaskDraft;patch:(patch:Partial<SubtaskDraft>)=>void};
const Context=createContext<DraftState|null>(null);
export function SubtaskDraftProvider({children}:{children:ReactNode}){
 const [value,setValue]=useState(emptySubtask);
 return <Context.Provider value={{value,patch:patch=>setValue(old=>({...old,...patch}))}}>{children}</Context.Provider>;
}
export function useSubtaskDraft(initial:SubtaskDraft){
 const common=useContext(Context);
 const [local,setLocal]=useState(initial);
 return common??{value:local,patch:(patch:Partial<SubtaskDraft>)=>setLocal(old=>({...old,...patch}))};
}
const field="mt-1 block w-full rounded-lg border border-[#E3E7F0] px-3 py-2 text-sm";
export function SubtaskCommonFields({draft,client=false,extra}:{draft:DraftState;client?:boolean;extra?:ReactNode}){
 const {value:v,patch}=draft;
 return <div className="rv-work-wide space-y-3">
 <label className="block text-xs font-medium">Nome da subtarefa<input className={field} required minLength={3} maxLength={140} value={v.title} onChange={e=>patch({title:e.target.value})}/></label>
 <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
 <label className="block text-xs font-medium">Data de início<input className={field} type="date" max={v.dueDate||undefined} value={v.startDate} onChange={e=>patch({startDate:e.target.value})}/></label>
 <label className="block text-xs font-medium">Prazo<input className={field} type="date" required={client} min={v.startDate||undefined} value={v.dueDate} onChange={e=>patch({dueDate:e.target.value})}/></label>
 </div>
 <div className="block text-xs font-medium">Prioridade<PrioritySelect value={v.priority} onChange={priority=>patch({priority})}/></div>
 <label className="block text-xs font-medium">Descrição e instruções<textarea className={field} aria-label="Instruções" required={client} minLength={client?3:undefined} maxLength={2000} rows={3} value={v.instructions} onChange={e=>patch({instructions:e.target.value})}/></label>
 <label className="block text-xs font-medium">{client?"Pasta ou documento no Drive (HTTPS)":"Referência"}<input className={field} type="url" maxLength={2048} placeholder={client?"https://drive.google.com/...":undefined} value={v.reference} onChange={e=>patch({reference:e.target.value})}/></label>
 {extra}
 <ChecklistEditor steps={v.checklist} onChange={checklist=>patch({checklist})} audience={client?"client":"internal"}/>

 </div>;
}
