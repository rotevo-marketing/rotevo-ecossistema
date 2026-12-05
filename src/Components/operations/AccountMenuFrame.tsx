"use client";
import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";

export default function AccountMenuFrame({name,email,avatarUrl,portal,children}:{name:string;email?:string;avatarUrl?:string|null;portal:"strategist"|"client";children:(close:()=>void)=>ReactNode}){
 const [open,setOpen]=useState(false),[failedAvatar,setFailedAvatar]=useState<string|null>(null);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const panelId=useId();
 const display=name.trim()||"Minha conta";
 const initials=display.split(/\s+/).slice(0,2).map(part=>part.charAt(0).toLocaleUpperCase("pt-BR")).join("");
 const close=()=>{setOpen(false);trigger.current?.focus();};
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!e.defaultPrevented&&!root.current?.querySelector("dialog[open]")){e.preventDefault();setOpen(false);trigger.current?.focus();}};
  document.addEventListener("pointerdown",outside);
  document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
 },[open]);
 return <div ref={root} className="relative min-w-0 shrink-0" data-rv-account-menu={portal}>
  <button ref={trigger} type="button" aria-label={"Abrir menu da conta de "+display} aria-expanded={open} aria-controls={panelId} onClick={()=>setOpen(v=>!v)} className="flex h-10 max-w-[220px] cursor-pointer items-center gap-2 rounded-md border border-[#E3E7F0] bg-white px-2 text-left text-[#323647] hover:bg-[#F6F7FB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0073EA]">
   <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E6F0FC] text-xs font-semibold text-[#0058B5]">{avatarUrl&&failedAvatar!==avatarUrl?<img src={avatarUrl} alt="" referrerPolicy="no-referrer" onError={()=>setFailedAvatar(avatarUrl)} className="h-full w-full rounded-full object-cover"/>:initials||"U"}</span>
   <span className="hidden min-w-0 truncate text-[13px] font-medium xl:block">{display}</span>
   <RotevoTablerIcon name={open?"chevron-up":"chevron-down"} size={16} stroke={1.7} className="shrink-0 text-[#697386]"/>
  </button>
  <div id={panelId} hidden={!open} className="absolute right-0 top-full z-[90] mt-2 w-[min(300px,calc(100vw-24px))] max-h-[calc(100dvh-80px)] overflow-y-auto rounded-lg border border-[#E3E7F0] bg-white p-2 text-[#090D1C] shadow-xl">
   <div className="border-b border-[#E3E7F0] px-2 pb-3 pt-1"><p className="truncate text-sm font-semibold">{display}</p>{email&&<p className="mt-1 truncate text-xs text-[#697386]">{email}</p>}</div>
   {open&&children(close)}
  </div>
 </div>;
}
