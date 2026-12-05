import type {CSSProperties} from "react";
import {RotevoTablerIcon,type RotevoIconName} from "@/Components/RotevoTablerIcon";

const numberFormat=new Intl.NumberFormat("pt-BR");

export function OperationalMetric({title,icon,color,value,href,onClick,compact,emphasized,hint}:{
 title:string;icon:RotevoIconName;color:string;value:number|string;href?:string;onClick?:()=>void;
 compact?:boolean;emphasized?:boolean;hint?:string;
}){
 const unavailable=value==="-"||value==="—";
 const props={
  className:"rv-ds-metric "+(compact?"rv-overview-metric-compact":""),
  "data-aj-metric":href&&/-(today|overdue|approvals)$/.test(href)?href.split("-").pop():undefined,
  "data-emphasized":emphasized&&!unavailable&&value!==0?"true":undefined,
  style:{"--rv-metric-accent":color} as CSSProperties
 };
 const content=<>
  <span className="rv-overview-metric-icon" aria-hidden="true"><RotevoTablerIcon name={icon} size={compact?17:21} stroke={1.8}/></span>
  <span className="rv-overview-metric-copy">
   <span className="rv-overview-metric-label">{title}</span>
   <strong>{unavailable?<><span aria-hidden="true">—</span><span className="sr-only">Indisponível</span></>:typeof value==="number"?numberFormat.format(value):value}</strong>
   {hint&&<span className="rv-overview-metric-hint">{hint}</span>}
  </span>
 </>;
 if(href)return <a href={href} {...props}>{content}</a>;
 if(onClick)return <button type="button" onClick={onClick} {...props}>{content}</button>;
 return <div {...props}>{content}</div>;
}
