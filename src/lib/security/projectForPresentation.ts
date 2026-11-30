import { isPlanningV5, PLANNING_V5 } from "../planning/v5.ts";
import {publicCompanyAnalysis} from "../planning/companyAnalysis.ts";
import {publicBusinessModel} from "../planning/businessModel.ts";
import { projectForClient } from "./projectForClient.ts";
import {safeLink,projectModules,type PortalModule} from "../operations/model.ts";
import {validRichContent} from "../planning/richContent.ts";
import {normalizedPlanningAreaSchedule} from "../planning/areaSchedule.ts";
import {ecosystemDocuments} from "../../data/ecosystem2027.ts";
// Projection exclusively for the Ecossistema de Crescimento 2027.
// Never forward unapproved planning JSON to customers.
type O=Record<string,unknown>;
const object=(v:unknown):O|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as O:null;
const strings=(v:unknown):string[]=>Array.isArray(v)?v.filter((x):x is string=>typeof x==="string"):[];

export type PresentationProjectRow={
 id:string;client_id:string;title:string;slug:string;description:string|null;status:string;
 data:unknown;clients:unknown
};

export function projectForPresentation(row:PresentationProjectRow,strategist:boolean,clientModules?:readonly PortalModule[]){
 const data=object(row.data)??{};
 if(isPlanningV5(data))return projectForActivePresentation(row,strategist,clientModules);
 const ecosystem=object(data.ecosystem2027);
 if(!ecosystem)return null;
 if(strategist)return row;
 if(!projectModules(data).includes("planning"))return null;
 const schedule=object(data.deliverySchedule);
 const deliverySchedule=Object.fromEntries(Object.entries(schedule??{})
  .filter(([key,value])=>/^[a-z0-9-]{1,80}$/.test(key)&&typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)));
 const coverImageUrl=safeLink(data.coverImageUrl,false)?data.coverImageUrl:null;
 const hiddenAreas=new Set(normalizedPlanningAreaSchedule(data.planningAreaSchedule).filter(stage=>!stage.visibleToClient).map(stage=>stage.area.slice(0,2)));
 const selected=strings(ecosystem.selectedDocumentCodes).filter(code=>/^\d{2}\.\d{2}$/.test(code)&&!hiddenAreas.has(code.slice(0,2)));
 const presented=new Set(strings(ecosystem.presentedDocumentCodes).filter(code=>/^\d{2}\.\d{2}$/.test(code)));
 // Project visibility and individual publication are independent.
 // Only in-progress or explicitly published projects can expose approved snapshots.
 // Draft projects require an explicit strategist opt-in before gradual releases.
 const releaseEnabled=row.status==="published"||((row.status==="in_progress"||row.status==="draft")&&data.planningClientAccessEnabled===true);
 const visible=releaseEnabled?selected.filter(code=>presented.has(code)):[];
 const storedDocuments=object(ecosystem.documents)??{};
 const hiddenExecutive=new Set(strings(ecosystem.hiddenExecutiveDocumentCodes));
 const executiveDocuments=Object.fromEntries(!releaseEnabled?[]:Array.from({length:7},(_,i)=>"00.0"+(i+1)).filter(code=>!hiddenExecutive.has(code)).flatMap(code=>{const doc=object(storedDocuments[code]);if(!doc||typeof doc.publishedContent!=="string"||doc.publishedContent.length>200000||!doc.publishedAt)return [];return [[code,{content:doc.publishedContent,...(validRichContent(doc.publishedRichContent)?{richContent:doc.publishedRichContent}:{})}]];}));
 const documents=Object.fromEntries(visible.flatMap(code=>{
  const doc=object(storedDocuments[code]);
  if(!doc||typeof doc.publishedContent!=="string"||doc.publishedContent.length>200000||!doc.publishedAt)return [];
  return [[code,{content:doc.publishedContent,...(validRichContent(doc.publishedRichContent)?{richContent:doc.publishedRichContent}:{})}]];
 }));
 return {
  id:row.id,client_id:row.client_id,title:row.title,slug:row.slug,
  description:row.description,status:row.status,clients:row.clients,
  data:{coverImageUrl,deliverySchedule,
   planningAreaSchedule:normalizedPlanningAreaSchedule(data.planningAreaSchedule).filter(stage=>stage.visibleToClient),
   ecosystem2027:{version:ecosystem.version===1?1:undefined,
    catalogDocumentCodes:selected.filter(code=>code!=="01.01"&&!code.startsWith("00.")&&ecosystemDocuments.some(d=>d.code===code)),
    selectedDocumentCodes:visible,presentedDocumentCodes:visible,documents,executiveDocuments}}
 };
}


/** Active V5 view. Legacy documents stay in storage for recovery. */
export function projectForActivePresentation(row:PresentationProjectRow,strategist:boolean,clientModules?:readonly PortalModule[]){
 const data=object(row.data)??{};
 const nativeV5=isPlanningV5(data);
 const progressive=!nativeV5&&(row.status==="draft"||row.status==="in_progress")&&data.planningClientAccessEnabled===true;
 const released=row.status==="published"||progressive;
 if(!strategist&&(!projectModules(data).includes("planning")||
    (clientModules&&!clientModules.includes("planning"))||(nativeV5&&!released)))return null;
 const {executionTimeline,portalModules}=projectForClient({...row,updated_at:""},clientModules).data;
 const businessModel0202=released?publicBusinessModel(data.publishedBusinessModel0202):null;
 return {
  id:row.id,client_id:row.client_id,title:row.title,slug:row.slug,description:row.description,status:row.status,clients:row.clients,
  data:{
   planningStructureVersion:PLANNING_V5,
   companyAnalysis0201:released?publicCompanyAnalysis(data.publishedCompanyAnalysis0201):null,
   ...(businessModel0202 && {businessModel0202}),
   timeline:(released||strategist)&&portalModules.includes("execution")?{executionTimeline}:null,
  },
 };
}
