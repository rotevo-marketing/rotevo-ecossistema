"use client";
import type {EditorialMedia} from "@/lib/editorial/media";
import {getEditorialChannel} from "@/lib/editorial/channels";
import {OperationalBoardColumn,useBoardDrag} from "@/Components/shared/OperationalWorkspace";
import {TaskAvatar} from "@/Components/admin/TaskGridCells";
import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";
import {taskPriorityFlags,type TaskPriority} from "@/lib/operations/taskPriority";
import {EditorialChannelIcon} from "./EditorialChannelIdentity";

type Row={id:string;projectId:string;projectTitle:string;title:string;channel:string;format:string;publishDate:string;deadlineDate?:string;status:string;priority?:string;owner?:string;ownerUserId?:string;media?:EditorialMedia;visibleToClient?:boolean};
type Props={rows:Row[];mode:"kanban";statusOf:(row:Row)=>string;statusLabel:(status:string)=>string;statusColor?:(status:string)=>string;clientOf?:(row:Row)=>{name:string;photo?:string|null}|undefined;ownerPhoto?:(row:Row)=>string|null|undefined;onSelect:(key:string)=>void;boardMove?:(row:Row,status:string)=>Promise<boolean>;onMessage?:(text:string)=>void};

/* Mesmo item, mesmo detalhe, mesmo motor de aprovação: o quadro só reorganiza os conteúdos filtrados.
   Cada situação editorial própria tem a sua coluna (revisão interna, aprovação do cliente e ajustes não se misturam). */
const stages:{id:string;label:string;statuses:string[];color:string}[]=[
 {id:"ideas",label:"Ideias",statuses:["idea","idea_approved"],color:"idea"},
 {id:"idea_pending",label:"Ideia em aprovação",statuses:["idea_pending"],color:"idea_pending"},
 {id:"production",label:"Em produção",statuses:["production","recording"],color:"production"},
 {id:"review",label:"Revisão interna",statuses:["review"],color:"review"},
 {id:"awaiting",label:"Aguardando aprovação",statuses:["awaiting_client"],color:"awaiting_client"},
 {id:"changes",label:"Ajustes solicitados",statuses:["idea_changes","changes_requested"],color:"changes_requested"},
 {id:"approved",label:"Aprovados e agendados",statuses:["approved","scheduled"],color:"approved"},
 {id:"published",label:"Publicados",statuses:["published"],color:"published"}
];
/* Movimento manual só entre estas etapas. Aprovação, agendamento, publicação, ajustes e envio ao cliente seguem por fluxo próprio. */
const dropStatus:Record<string,string>={ideas:"idea",production:"production",review:"review"};
const movableFrom=new Set(["idea","production","recording","review"]);
const known=new Set(stages.flatMap(s=>s.statuses));
const keyOf=(r:Row)=>r.projectId+":"+r.id;
const dateLabel=(v?:string)=>v&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.slice(8)+"/"+v.slice(5,7):"";

export default function EditorialBoards({rows,statusOf,statusLabel,statusColor,clientOf,ownerPhoto,onSelect,boardMove,onMessage}:Props){
 const byKey=new Map(rows.map(r=>[keyOf(r),r]));
 const drag=useBoardDrag({
  canMove:(id,column)=>{const row=byKey.get(id);if(!row)return"Conteúdo não encontrado.";const target=dropStatus[column];if(!target)return"Esta etapa não aceita movimento manual. Aprovação, ajustes, agendamento e publicação seguem o fluxo do cliente ou o status do conteúdo.";if(!movableFrom.has(statusOf(row)))return"Este conteúdo está em aprovação, aprovado ou publicado e não pode ser movido por arrastar. Use o status no detalhe.";return statusOf(row)===target?"O conteúdo já está nesta etapa.":null;},
  onMove:async(id,column)=>{const row=byKey.get(id);if(!row||!boardMove)return false;onMessage?.("");return boardMove(row,dropStatus[column]);},
  onMessage:(text)=>onMessage?.(text)
 });
 const columns=stages.map(s=>({...s,rows:rows.filter(r=>s.statuses.includes(statusOf(r))).sort((a,b)=>(a.publishDate||"9").localeCompare(b.publishDate||"9"))}));
 const other=rows.filter(r=>!known.has(statusOf(r)));
 if(other.length)columns.push({id:"other",label:"Sem etapa definida",statuses:[],color:"idea",rows:other});
 const shown=columns.filter(c=>c.id!=="published"||c.rows.length);
 return <div className="rv-work-board mt-4" role="region" aria-label="Quadro de conteúdos por situação" tabIndex={0}>
  {shown.map(c=><OperationalBoardColumn key={c.id} dropProps={boardMove?drag.columnProps(c.id):undefined} name={c.label} count={c.rows.length} color={statusColor?.(c.color)??"#8994A7"}>
   {c.rows.map(r=>{
    const ch=getEditorialChannel(r.channel),client=clientOf?.(r),flag=r.priority&&Object.hasOwn(taskPriorityFlags,r.priority)?taskPriorityFlags[r.priority as TaskPriority]:null;
    const when=dateLabel(r.publishDate),deadline=dateLabel(r.deadlineDate);
    return <article key={keyOf(r)} {...(boardMove?drag.cardProps(keyOf(r),movableFrom.has(statusOf(r))):{})} className="rv-ui3-kanban-card rounded-xl border border-[#E2E6ED] bg-white p-3 shadow-[0_1px_2px_rgba(9,13,28,0.035)] transition-colors hover:border-[#B8D7F8]">
     <button type="button" onClick={()=>onSelect(keyOf(r))} className="block w-full cursor-pointer text-left text-[13px] font-medium leading-5 text-[#283247] hover:text-[#0060B9] focus-visible:outline-2 focus-visible:outline-[#0073EA]">{r.title}</button>
     <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[11px] text-[#586274]"><EditorialChannelIcon value={r.channel} size={13}/><span className="truncate">{ch.label}{r.format?" · "+r.format:""}</span></p>
     <p className="mt-1 text-[11px] font-medium" style={{color:statusColor?.(statusOf(r))??"#586274"}}>{statusLabel(statusOf(r))}</p>
     <div className="mt-2 flex items-center gap-2 border-t border-[#EEF0F5] pt-2 text-[11px] text-[#586274]">
      {client&&<span title={client.name} className="inline-flex min-w-0 items-center gap-1"><TaskAvatar name={client.name} src={client.photo} size={22}/><span className="max-w-[70px] truncate">{client.name}</span></span>}
      {r.owner&&<span title={"Responsável: "+r.owner} className="inline-flex"><TaskAvatar name={r.owner} src={ownerPhoto?.(r)} size={22}/></span>}
      <span className="ml-auto flex items-center gap-2">
       {when&&<span title="Data de publicação" className="inline-flex items-center gap-0.5"><RotevoTablerIcon name="calendar-week" size={12}/>{when}</span>}
       {deadline&&<span title="Prazo de conclusão" className="text-[#8A93A6]">prazo {deadline}</span>}
       {flag&&<span title={"Prioridade "+flag.name} style={{color:flag.color}}><RotevoTablerIcon name="flag" size={14}/></span>}
      </span>
     </div>
    </article>;
   })}
   {!c.rows.length&&<p className="px-1 py-3 text-xs text-[#586274]">Nenhum conteúdo nesta situação.</p>}
  </OperationalBoardColumn>)}
 </div>;
}
