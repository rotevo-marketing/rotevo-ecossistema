"use client";
import {useEffect,useRef,useState} from "react";
import type {AgendaItem} from "@/Components/admin/OperationalAgenda";
import {meetingInterval} from "@/lib/googleCalendar/meetingTiming";
type Entry={item:AgendaItem;context:string};
const zone="America/Sao_Paulo";
const date=(n:number)=>new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).format(n);
const clock=(n:number)=>new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(n);
const add=(d:string,n:number)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const monday=(d:string)=>add(d,-((new Date(d+"T12:00:00Z").getUTCDay()+6)%7));
const minute=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
const colors={meeting:["#D8EAFE","#0073EA"],followup:["#D9F0E5","#00865F"],checkpoint:["#FDE9C9","#AD701E"]};
export default function WeeklyAgenda({entries,onOpen}:{entries:Entry[];onOpen?:()=>void}){
 const [now,setNow]=useState(()=>Date.now()),[selected,setSelected]=useState(()=>date(Date.now()));
 const scrollRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(scrollRef.current)scrollRef.current.scrollTop=7*60*0.7;},[]);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(t)},[]);
 const days=Array.from({length:7},(_,i)=>add(monday(selected),i));
 const segments=entries.flatMap<Entry & {day:string;start:number|null;end:number|null}>(({item,context})=>{
 const interval=meetingInterval(item.date,item.time??"",item.timing);
 if(!interval||item.timing?.allDay)return [{item,context,day:item.date,start:null,end:null}];
 return days.flatMap(day=>{if(day<date(interval.start)||day>date(interval.end))return [];const start=day===date(interval.start)?minute(clock(interval.start)):0,end=day===date(interval.end)?minute(clock(interval.end)):1440;return end>start?[{item,context,day,start,end}]:[];});
 });
 const dayRows=segments.filter(x=>x.day===selected).sort((a,b)=>(a.start??1440)-(b.start??1440));
 return <div className="rv-aj-week"><div className="flex items-center gap-3 py-2"><button type="button" onClick={()=>setSelected(date(now))}>Hoje</button><button type="button" aria-label="Semana anterior" onClick={()=>setSelected(add(selected,-7))}>‹</button><strong>{days[0].split("-").reverse().join("/")} – {days[6].split("-").reverse().join("/")}</strong><button type="button" aria-label="Próxima semana" onClick={()=>setSelected(add(selected,7))}>›</button></div><div className="rv-aj-week-layout"><div className="overflow-x-auto"><div className="rv-aj-week-head"><span/>{days.map((d,i)=><button type="button" key={d} aria-pressed={selected===d} onClick={()=>setSelected(d)} className={selected===d?"bg-[#EDF5FF] text-[#0058B5]":""}>{["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"][i]} {d.slice(-2)}</button>)}</div><div ref={scrollRef} className="rv-aj-week-scroll" role="region" aria-label="Agenda da semana" tabIndex={0}><div className="rv-aj-week-grid"><div>{Array.from({length:24},(_,h)=><div key={h} className="rv-aj-hour">{String(h).padStart(2,"0")}:00</div>)}</div>{days.map(d=><div key={d} className="rv-aj-week-day" onClick={()=>setSelected(d)}>{segments.filter(x=>x.day===d&&x.start!==null&&x.end!==null).map(x=><button type="button" key={x.item.id} onClick={()=>setSelected(d)} className="rv-aj-week-event" style={{top:x.start!*0.7,height:(x.end!-x.start!)*0.7,background:colors[x.item.kind]?.[0]??"#EDF5FF",borderLeftColor:colors[x.item.kind]?.[1]??"#0073EA"}} title={x.item.title+" · "+x.context}>{x.item.title}<br/>{x.context}</button>)}{d===date(now)&&<div className="rv-aj-now" style={{top:minute(clock(now))*0.7}}/>}</div>)}</div></div></div><aside className="border-l border-[#DFE1E6] pl-3"><h4 className="text-sm font-semibold">Agenda de {selected.split("-").reverse().join("/")}</h4>{dayRows.map(x=><div key={x.item.id} className="mt-2 rounded p-2 text-xs" style={{background:colors[x.item.kind]?.[0]??"#EDF5FF",borderLeft:"4px solid "+(colors[x.item.kind]?.[1]??"#0073EA")}}><strong>{x.item.title}</strong><p>{x.context}</p><p>{x.start===null?(x.item.timing?.allDay?"Dia inteiro":x.item.time||"Sem horário"):String(Math.floor(x.start/60)).padStart(2,"0")+":"+String(x.start%60).padStart(2,"0")+" – "+String(Math.floor(x.end!/60)).padStart(2,"0")+":"+String(x.end!%60).padStart(2,"0")}</p></div>)}{!dayRows.length&&<p className="text-xs py-3">Nenhum compromisso nesta data.</p>}{onOpen&&<button type="button" className="rv-overview-action mt-3" onClick={onOpen}>Ver agenda completa</button>}</aside></div></div>;
}
