import {RotevoTablerIcon,type RotevoIconName} from "@/Components/RotevoTablerIcon";

export function OperationalMetric({title,icon,color,value,href,onClick,compact,emphasized}:{
 title:string;icon:RotevoIconName;color:string;value:number|"—";href?:string;onClick?:()=>void;compact?:boolean;emphasized?:boolean;
}){
 const className="rv-ds-metric flex min-w-0 items-center gap-3 rounded-xl border bg-white text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6846BD] "+
  (compact?"min-h-[74px] px-3 py-2":"min-h-[98px] p-4")+" "+(href||onClick?"cursor-pointer hover:brightness-[.98]":"");
 const style={color:emphasized?"#fff":color,borderColor:emphasized?"#b91c1c":"#E3E7F0",backgroundColor:emphasized?"#c51f25":undefined};
 const content=<><span className={(compact?"size-8":"size-10")+" flex shrink-0 items-center justify-center rounded-lg"} style={{backgroundColor:emphasized?"#a81820":color+"17"}}>
  <RotevoTablerIcon name={icon} size={compact?17:21} stroke={1.8}/>
 </span><span className="min-w-0"><span className="block text-xs font-semibold leading-4">{title}</span>
 <strong className={(compact?"text-xl":"text-[28px]")+" block font-semibold leading-tight tabular-nums"}>{value}</strong></span></>;
 if(href)return <a href={href} className={className} data-emphasized={emphasized?"true":undefined} style={style}>{content}</a>;
 if(onClick)return <button type="button" onClick={onClick} className={className} data-emphasized={emphasized?"true":undefined} style={style}>{content}</button>;
 return <div className={className} data-emphasized={emphasized?"true":undefined} style={style}>{content}</div>;
}
