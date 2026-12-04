"use client";

import {useEffect,useId,useRef,useState,type CSSProperties,type KeyboardEvent,type ReactNode} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {taskPriorityFlag,taskPriorityFlags,type TaskPriority} from "@/lib/operations/taskPriority";
import TaskPriorityFlag from "./TaskPriorityFlag";
import styles from "./TaskCenterCells.module.css";

type Choice={id:string;label:string;color?:string;icon?:ReactNode;run:()=>void|Promise<void|boolean>};
function placeMenu(anchor:HTMLElement,popup:HTMLElement){
 const rect=anchor.getBoundingClientRect();
 const width=Math.min(250,window.innerWidth-16);
 const height=popup.offsetHeight;
 popup.style.width=width+"px";
 popup.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-width-8))+"px";
 popup.style.top=Math.max(8,Math.min(rect.bottom+4+height<=window.innerHeight-8?rect.bottom+4:rect.top-height-4,window.innerHeight-height-8))+"px";
}

type CellProps={label:string;value:string;color?:string;icon?:ReactNode;choices?:Choice[];compact?:boolean;formField?:boolean;disabled?:boolean};

// Prefer white when it meets WCAG AA, otherwise black always clears 4.5:1.
function statusStyle(color?:string):CSSProperties | undefined {
 if(!color)return undefined;
 const channels=[1,3,5].map(start=>{
  const srgb=parseInt(color.slice(start,start+2),16)/255;
  return srgb<=0.04045?srgb/12.92:((srgb+0.055)/1.055)**2.4;
 });
 const luminance=0.2126*channels[0]+0.7152*channels[1]+0.0722*channels[2];
 return {"--task-status":color,"--task-status-foreground":1.05/(luminance+0.05)>=4.5?"#fff":"#000"} as CSSProperties;
}

function CellMenu({label,value,color,icon,choices=[],compact,formField=false,disabled=false}:CellProps){
 const id=useId(), trigger=useRef<HTMLButtonElement>(null), menu=useRef<HTMLDivElement>(null);
 const pending=useRef(false);
 const [open,setOpen]=useState(false),[feedback,setFeedback]=useState<"busy"|"saved"|string>("");
 const interactive=choices.length>0&&!disabled;
 function close(restore=false){
  menu.current?.hidePopover();
  setOpen(false);
  if(restore)trigger.current?.focus({preventScroll:true});
 }
 function show(last=false){
  const anchor=trigger.current, popup=menu.current;
  if(!anchor||!popup||pending.current)return;
  if(popup.matches(":popover-open")){close(true);return;}
  placeMenu(anchor,popup);
  popup.showPopover();
  placeMenu(anchor,popup);
  setOpen(true);
  const buttons=popup.querySelectorAll("button");
  buttons[last?buttons.length-1:0]?.focus({preventScroll:true});
 }
 useEffect(()=>{
  if(!open)return;
  function outside(event:PointerEvent){if(!menu.current?.contains(event.target as Node)&&!trigger.current?.contains(event.target as Node))close();}
  function moved(){if(trigger.current&&menu.current)placeMenu(trigger.current,menu.current);}
  document.addEventListener("pointerdown",outside);
  window.addEventListener("scroll",moved,true);
  window.addEventListener("resize",moved);
  return()=>{document.removeEventListener("pointerdown",outside);window.removeEventListener("scroll",moved,true);window.removeEventListener("resize",moved);};
 },[open]);
 useEffect(()=>{
  if(feedback!=="saved")return;
  const timer=window.setTimeout(()=>setFeedback(""),1600);
  return()=>window.clearTimeout(timer);
 },[feedback]);
 function navigate(event:KeyboardEvent<HTMLDivElement>){
  const buttons=Array.from(event.currentTarget.querySelectorAll("button"));
  const current=buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next=event.key==="ArrowDown"?(current+1)%buttons.length:event.key==="ArrowUp"?(current+buttons.length-1)%buttons.length:event.key==="Home"?0:event.key==="End"?buttons.length-1:null;
  if(next!==null){event.preventDefault();buttons[next]?.focus({preventScroll:true});}
  if(event.key==="Escape"||event.key==="Tab"){
   event.stopPropagation();
   if(event.key==="Escape")event.preventDefault();
   close(true);
  }
 }
 async function select(choice:Choice){
  if(pending.current)return;
  close(true);
  pending.current=true;
  setFeedback("busy");
  try{
   const result=choice.run();
   if(result){const saved=await result;setFeedback(saved===false?"":"saved");}else setFeedback("");
  }catch(error){setFeedback(error instanceof Error?error.message:"Não foi possível salvar a alteração.");}
  finally{pending.current=false;}
 }
 const display=<>{icon}<span>{value}</span>{feedback==="busy"&&<span className={styles.spinner} aria-hidden="true"/>}{feedback==="saved"&&<RotevoTablerIcon name="check" size={13}/>}</>;
 const className=[styles.value,color?styles.status:styles.priority,compact?styles.compact:"",formField?styles.formField:""].join(" ");
 const style=statusStyle(color);
 return <div className={styles.cell}>
  {interactive?<button ref={trigger} type="button" className={className} style={style} aria-label={label+" · "+value} aria-controls={open?id:undefined}
   aria-haspopup="menu" aria-expanded={open} aria-busy={feedback==="busy"} aria-disabled={feedback==="busy"||undefined} onClick={()=>show()}
   onKeyDown={event=>{if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();show(event.key==="ArrowUp");}}}>{display}{formField&&<RotevoTablerIcon name="chevron-down" size={15}/>}</button>:
   <span className={className} style={style}>{display}</span>}
  {interactive&&<div ref={menu} id={id} popover="manual" role="menu" aria-label={label} className={styles.menu} onKeyDown={navigate}>
   {choices.map(choice=><button key={choice.id} type="button" role="menuitem" className={choice.color?styles.statusOption:undefined} style={statusStyle(choice.color)} onClick={()=>void select(choice)}>
    {choice.icon}<span>{choice.label}</span>
   </button>)}
  </div>}
  {(feedback==="saved"||feedback==="busy")&&<span role="status" className="sr-only">{feedback==="saved"?"Alteração salva.":"Salvando alteração."}</span>}
  {feedback&&feedback!=="saved"&&feedback!=="busy"&&<p role="alert" className="px-2 py-1 text-xs text-[#9C3340]">{feedback}</p>}
 </div>;
}

export function TaskStatusCell(props:CellProps){return <CellMenu {...props}/>;}

export function TaskPriorityCell({value,onChange,disabled,compact=false,label="Prioridade"}:{
 value?:TaskPriority|null;onChange?:(priority:TaskPriority)=>void|Promise<void|boolean>;disabled?:boolean;compact?:boolean;label?:string;
}){
 const flag=taskPriorityFlag(value);
 const icon=(key:unknown)=>taskPriorityFlag(key)?<TaskPriorityFlag priority={key} decorative/>:<span style={{color:"#788496"}}><RotevoTablerIcon name="flag" size={16} stroke={1.8}/></span>;
 const choices=onChange&&!disabled?(Object.keys(taskPriorityFlags) as TaskPriority[]).filter(key=>key!==value).map(key=>({
  id:key,label:taskPriorityFlags[key].name,icon:icon(key),run:()=>onChange(key)
 })):[];
 return <CellMenu label={label} compact={compact} value={flag?.name??(onChange?"Definir prioridade":"Sem prioridade")} icon={icon(value)} choices={choices}/>;
}

export type VisualChoice={value:string;label:string;icon?:ReactNode};
export function VisualSelect({label,value,options,onChange,disabled=false}:{label:string;value:string;options:readonly VisualChoice[];onChange:(value:string)=>void;disabled?:boolean}){
 const selected=options.find(option=>option.value===value);
 const choices=options.some(option=>option.value===value)?options:[{value,label:value?value+" (legado)":"Não especificado"},...options];
 return <CellMenu formField disabled={disabled} label={label} value={selected?.label??(value?value+" (legado)":"Não especificado")} icon={selected?.icon} choices={choices.map(option=>({id:option.value,label:option.label,icon:option.icon,run:()=>onChange(option.value)}))}/>;
}
export function PrioritySelect({value,onChange,disabled=false}:{value?:TaskPriority|null;onChange:(value:TaskPriority)=>void;disabled?:boolean}){
 return <VisualSelect label="Prioridade" value={value??""} disabled={disabled} options={(Object.keys(taskPriorityFlags) as TaskPriority[]).map(key=>({value:key,label:taskPriorityFlags[key].name,icon:<TaskPriorityFlag priority={key} decorative/>}))} onChange={key=>{if(taskPriorityFlag(key))onChange(key as TaskPriority);}}/>;
}
