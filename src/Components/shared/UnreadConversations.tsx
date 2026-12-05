"use client";
import {createContext,useContext,useEffect,useState,useCallback,useRef,type ReactNode} from "react";
import {supabase} from "@/lib/supabase";
import {request} from "@/lib/operations/api";
import {usePortalRefresh} from "@/hooks/usePortalRefresh";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
type Kind="task"|"content"|"assignment";
let pending:{projectId:string;resourceType:Kind;resourceId:string;expires:number}|null=null;
export function requestConversationFocus(projectId:string,resourceType:Kind,resourceId:string){pending={projectId,resourceType,resourceId,expires:Date.now()+15000};}
export function hasConversationFocus(projectId:string,resourceType:Kind,resourceId:string){return !!pending&&pending.expires>=Date.now()&&pending.projectId===projectId&&pending.resourceType===resourceType&&pending.resourceId===resourceId;}
export function consumeConversationFocus(projectId:string,resourceType:Kind,resourceId:string){if(pending&&pending.expires>=Date.now()&&pending.projectId===projectId&&pending.resourceType===resourceType&&pending.resourceId===resourceId){pending=null;return true;}return false;}

type Count={project_id:string;resource_type:Kind;resource_id:string;unread_count:number};
const Context=createContext<Count[]>([]);
export function UnreadConversationProvider({userId,children}:{userId:string|null;children:ReactNode}){
 const [rows,setRows]=useState<Count[]>([]);const revision=useRef(0);
 const refresh=useCallback(async()=>{const seq=++revision.current;if(!userId||process.env.NEXT_PUBLIC_ROTEVO_NOTIFICATIONS_ENABLED!=="true"){setRows([]);return;}try{const {data}=await supabase.auth.getUser();if(data.user?.id!==userId)throw Error("session");const result=await request<{counts:Count[];userId:string}>("/api/workflow/notifications?conversations=true");if(seq===revision.current&&result.userId===userId)setRows(result.counts);}catch{if(seq===revision.current)setRows([]);}},[userId]);
 useEffect(()=>{void refresh();const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(session?.user.id!==userId){revision.current++;setRows([]);}});return()=>{revision.current++;subscription.unsubscribe();};},[refresh,userId]);
 usePortalRefresh(refresh,!!userId);
 return <Context.Provider value={rows}>{children}</Context.Provider>;
}
export function UnreadConversationBadge({projectId,resourceType,resourceId,onOpen}:{projectId:string;resourceType:Kind;resourceId:string;onOpen?:()=>void}){
 const count=useContext(Context).find(r=>r.project_id===projectId&&r.resource_type===resourceType&&r.resource_id===resourceId)?.unread_count??0;
 if(!count&&!onOpen)return null;
 const label=count?count+" comentários não lidos":"Abrir comentários";
 const content=<><RotevoTablerIcon name="message-circle" size={18}/>{count>0&&<span className="rv-aj-conversation-count">{count}</span>}</>;
 const cls="rv-aj-conversation "+(count?"text-[#0073EA]":"text-[#676879]");
 return onOpen?<button type="button" className={cls} aria-label={label+": abrir conversa"} onClick={()=>{requestConversationFocus(projectId,resourceType,resourceId);onOpen();}}>{content}</button>:<span className={cls} aria-label={label}>{content}</span>;
}
