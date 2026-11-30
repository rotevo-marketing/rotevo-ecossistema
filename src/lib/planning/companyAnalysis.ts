import { companyRecord, companyTextFromPlain, emptyCompanyText, hasCompanyText, normalizeCompanyText, type CompanyRichNode } from "./companyAnalysisRichText.ts";

export type NamedNote = { id: string; title: string; description: string; evidence?: string };
export type HistoricalMilestone = NamedNote & { period: string };
export type OrganizationalEntry = NamedNote & { kind: "department" | "workstream" | "person" | "external"; parentId?: string };
export type DecisionEntry = NamedNote & { responsible: string };
export type ConditionEntry = NamedNote & { caveat?: string };
export type LegacyCompanyAnalysis = {
  identity: { displayName: string; mainActivity: string; businessNature: string; sector: string; specialty: string; niche: string; founded: string; referenceLocation: string; geographicScope: string; operatingMode: string; deliveryProfile: string; summary: string; traits: NamedNote[] };
  history: { milestones: HistoricalMilestone[]; reading: string };
  organization: { organizationName: string; lead: string; leadRole: string; description: string; entries: OrganizationalEntry[] };
  governance: { summary: string; decisionMakers: string; responsibilities: DecisionEntry[]; conclusion: string };
  conditions: { stage: string; description: string; items: ConditionEntry[] };
  synthesis: { conclusion: string; explanation: string; findings: NamedNote[]; caveats: string };
};
export const EMPTY_COMPANY_ANALYSIS: LegacyCompanyAnalysis = {
  identity:{displayName:"",mainActivity:"",businessNature:"",sector:"",specialty:"",niche:"",founded:"",referenceLocation:"",geographicScope:"",operatingMode:"",deliveryProfile:"",summary:"",traits:[]},
  history:{milestones:[],reading:""},
  organization:{organizationName:"",lead:"",leadRole:"",description:"",entries:[]},
  governance:{summary:"",decisionMakers:"",responsibilities:[],conclusion:""},
  conditions:{stage:"",description:"",items:[]},
  synthesis:{conclusion:"",explanation:"",findings:[],caveats:""}
};
export function parseCompanyAnalysis(value: unknown): LegacyCompanyAnalysis {
  if(!value || typeof value!=="object" || Array.isArray(value))return structuredClone(EMPTY_COMPANY_ANALYSIS);
  const v=value as Record<string,unknown>;
  const result=structuredClone(EMPTY_COMPANY_ANALYSIS);
  const text=(x:unknown)=>typeof x==="string"?x.slice(0,12000):"";
  for(const section of Object.keys(result) as (keyof LegacyCompanyAnalysis)[]){
    const original=v[section];
    if(!original || typeof original!=="object" || Array.isArray(original))continue;
    const incoming=original as Record<string,unknown>;
    const target=result[section] as unknown as Record<string,unknown>;
    for(const key of Object.keys(target)){
      if(Array.isArray(target[key])){
        target[key]=Array.isArray(incoming[key])?(incoming[key] as unknown[]).slice(0,100).filter(e=>!!e && typeof e==="object" && !Array.isArray(e)).map(e=>{
          const item=e as Record<string,unknown>;
          return {id:text(item.id),title:text(item.title),description:text(item.description),evidence:text(item.evidence),period:text(item.period),kind:["department","workstream","person","external"].includes(text(item.kind))?text(item.kind):"workstream",parentId:text(item.parentId),responsible:text(item.responsible),caveat:text(item.caveat)};
        }):[];
      }else target[key]=text(incoming[key]);
    }
  }
  return result;
}

const stringKeys={
 identity:["displayName","mainActivity","businessNature","sector","specialty","niche","founded","referenceLocation","geographicScope","operatingMode","deliveryProfile","summary"],
 history:["reading"],
 organization:["organizationName","lead","leadRole","description"],
 governance:["summary","decisionMakers","conclusion"],
 conditions:["stage","description"],
 synthesis:["conclusion","explanation","caveats"]
} as const;
const listKeys={identity:"traits",history:"milestones",organization:"entries",governance:"responsibilities",conditions:"items",synthesis:"findings"} as const;
function validLegacyCompanyAnalysis(value:unknown):value is LegacyCompanyAnalysis{
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 if(JSON.stringify(value).length>250000)return false;
 const record=value as Record<string,unknown>;
 for(const section of Object.keys(stringKeys) as (keyof typeof stringKeys)[]){
  const raw=record[section];
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
  const data=raw as Record<string,unknown>;
  if(!stringKeys[section].every(key=>typeof data[key]==="string"&&(data[key] as string).length<=12000))return false;
  const items=data[listKeys[section]];
  if(!Array.isArray(items)||items.length>100)return false;
  const ids=new Set<string>();
  for(const item of items){
   if(!item||typeof item!=="object"||Array.isArray(item))return false;
   const v=item as Record<string,unknown>;
   if(typeof v.id!=="string"||!v.id||v.id.length>100||ids.has(v.id))return false;
   ids.add(v.id);
   if(typeof v.title!=="string"||v.title.length>12000||typeof v.description!=="string"||v.description.length>12000)return false;
   for(const key of ["evidence","period","parentId","responsible","caveat"]){
    if(v[key]!==undefined&&(typeof v[key]!=="string"||(v[key] as string).length>12000))return false;
   }
   if(section==="organization"&&!["department","workstream","person","external"].includes(String(v.kind)))return false;
  }
 }
 return true;
}
function publicLegacyCompanyAnalysis(value:unknown):LegacyCompanyAnalysis|null{
 if(!validLegacyCompanyAnalysis(value))return null;
 const copy=parseCompanyAnalysis(value);
 // Explicit allowlist for every public collection; internal evidences never leave the strategist context.
 copy.identity.traits=copy.identity.traits.map(({id,title,description})=>({id,title,description}));
 copy.history.milestones=copy.history.milestones.map(({id,title,description,period})=>({id,title,description,period}));
 copy.organization.entries=copy.organization.entries.map(({id,title,description,kind,parentId})=>({id,title,description,kind,parentId}));
 copy.governance.responsibilities=copy.governance.responsibilities.map(({id,title,description,responsible})=>({id,title,description,responsible}));
 copy.conditions.items=copy.conditions.items.map(({id,title,description,caveat})=>({id,title,description,caveat}));
 copy.synthesis.findings=copy.synthesis.findings.map(({id,title,description})=>({id,title,description}));
 return Object.values(copy).some(section=>Object.values(section).some(value=>
  typeof value==="string"?value.trim():Array.isArray(value)&&value.some(item=>item.title.trim())
 ))?copy:null;
}
// Operational states already used in Rotevo's registrations. This selector stays internal.
export const companyAreaStatuses = { "": "Não informada", active: "Ativa", paused: "Pausada", archived: "Arquivada" } as const;
export type AreaStatus = keyof typeof companyAreaStatuses;
export type CompanyArea = { id: string; name: string; description: CompanyRichNode; status: AreaStatus };
export type CompanyAnalysisReview = "draft" | "review" | "approved";
export type CompanyAnalysisContent = {
  formatVersion: 3;
  about: CompanyRichNode;
  areas: CompanyArea[];
  context: CompanyRichNode;
  conclusion: CompanyRichNode;
};
export type CompanyAnalysisDraft = CompanyAnalysisContent & {
  reviewStatus: CompanyAnalysisReview;
  legacySnapshot?: Record<string, unknown>;
};
export type CompanyAnalysis = LegacyCompanyAnalysis | CompanyAnalysisDraft | CompanyAnalysisContent;

function recognized(value: unknown): value is Record<string, unknown> & { formatVersion: 3 } {
  return companyRecord(value) && value.formatVersion === 3;
}

export function sameCompanyData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => sameCompanyData(item, b[i]));
  if (!companyRecord(a) || !companyRecord(b) || Object.keys(a).length !== Object.keys(b).length) return false;
  return Object.keys(a).every(key => Object.hasOwn(b, key) && sameCompanyData(a[key], b[key]));
}

function readCompanyContent(value: unknown): CompanyAnalysisContent | null {
  if (!recognized(value) || !Array.isArray(value.areas) || value.areas.length > 500) return null;
  const about = normalizeCompanyText(value.about);
  const context = normalizeCompanyText(value.context);
  const conclusion = normalizeCompanyText(value.conclusion);
  if (!about || !context || !conclusion) return null;
  const ids = new Set<string>();
  const areas: CompanyArea[] = [];
  for (const area of value.areas) {
    if (!companyRecord(area) || typeof area.id !== "string" || !/^[-\w]{1,100}$/.test(area.id) || ids.has(area.id) ||
        typeof area.name !== "string" || area.name.length > 160 || area.name.includes("\0") ||
        typeof area.status !== "string" || !Object.hasOwn(companyAreaStatuses, area.status)) return null;
    const description = normalizeCompanyText(area.description);
    if (!description) return null;
    ids.add(area.id);
    areas.push({ id: area.id, name: area.name, description, status: area.status as AreaStatus });
  }
  return { formatVersion: 3, about, areas, context, conclusion };
}

function readDraft(value: unknown): CompanyAnalysisDraft | null {
  if (!recognized(value) || JSON.stringify(value).length > 1400000) return null;
  const { reviewStatus, legacySnapshot } = value;
  if (reviewStatus !== "draft" && reviewStatus !== "review" && reviewStatus !== "approved") return null;
  if (legacySnapshot !== undefined && !companyRecord(legacySnapshot)) return null;
  const content = readCompanyContent(value);
  return content && { ...content, reviewStatus, ...(legacySnapshot && { legacySnapshot }) };
}

function emptyDraft(): CompanyAnalysisDraft {
  return { formatVersion: 3, about: emptyCompanyText(), areas: [], context: emptyCompanyText(), conclusion: emptyCompanyText(), reviewStatus: "draft" };
}

export function companyAnalysisForEditing(value: unknown): CompanyAnalysisDraft {
  const current = readDraft(value);
  if (current) return current;
  const draft = emptyDraft();
  if (!companyRecord(value)) return draft;
  draft.legacySnapshot = value;
  if (!validLegacyCompanyAnalysis(value)) return draft;
  const old = parseCompanyAnalysis(value);
  draft.about = companyTextFromPlain(old.identity.summary || old.identity.mainActivity || old.identity.displayName);
  draft.areas = old.organization.entries.filter(item => item.kind === "workstream").map((item, index) => ({
    // The legacy IDs are retained verbatim in the archive, where they may have different constraints.
    id: `legacy-area-${index + 1}`, name: item.title.slice(0, 160), description: companyTextFromPlain(item.description), status: "",
  }));
  draft.context = companyTextFromPlain([old.conditions.stage, old.conditions.description].filter(Boolean).join("\n\n"));
  draft.conclusion = companyTextFromPlain([old.synthesis.conclusion, old.synthesis.explanation].filter(Boolean).join("\n\n"));
  return draft;
}

export function companyAnalysisHasContent(value: CompanyAnalysisContent): boolean {
  return hasCompanyText(value.about) || hasCompanyText(value.context) || hasCompanyText(value.conclusion) || value.areas.some(area => area.name.trim());
}

export function companyAnalysisReviewReady(value: CompanyAnalysisContent): boolean {
  return companyAnalysisHasContent(value) && value.areas.every(area => area.name.trim() || !hasCompanyText(area.description));
}

export function validCompanyAnalysis(value: unknown): value is CompanyAnalysis {
  return recognized(value) ? sameCompanyData(value, readDraft(value)) : validLegacyCompanyAnalysis(value);
}

export function validCompanyAnalysisTransition(before: unknown, after: unknown, previousPublication: unknown, nextPublication: unknown): boolean {
  const draftChanged = !sameCompanyData(before, after);
  const publicationChanged = !sameCompanyData(previousPublication, nextPublication);
  if (!draftChanged && !publicationChanged) return true;
  const next = readDraft(after);
  if (!next || !sameCompanyData(after, next)) return false;
  if (publicationChanged) {
    const snapshot = next.reviewStatus === "approved" && publicCompanyAnalysis(next);
    return !draftChanged && !!snapshot && sameCompanyData(snapshot, nextPublication);
  }
  const previous = readDraft(before);
  const archive = previous ? previous.legacySnapshot : companyRecord(before) ? before : undefined;
  if (!sameCompanyData(archive, next.legacySnapshot)) return false;
  if (next.reviewStatus === "draft") return true;
  if (!previous || !companyAnalysisReviewReady(next) || !sameCompanyData(readCompanyContent(previous), readCompanyContent(next))) return false;
  return (previous.reviewStatus === "draft" && next.reviewStatus === "review") ||
    (previous.reviewStatus === "review" && next.reviewStatus === "approved");
}

export function publicCompanyAnalysis(value: unknown): CompanyAnalysisContent | LegacyCompanyAnalysis | null {
  if (!recognized(value)) return publicLegacyCompanyAnalysis(value);
  const content = readCompanyContent(value);
  if (!content || !companyAnalysisHasContent(content)) return null;
  return { ...content, areas: content.areas.filter(area => area.name.trim()).map(area => ({ ...area, status: "" })) };
}

export function companyAnalysisForPresentation(value: unknown): CompanyAnalysisContent {
  if (recognized(value)) return readCompanyContent(value) ?? emptyDraft();
  const legacy = publicLegacyCompanyAnalysis(value);
  return legacy ? companyAnalysisForEditing(legacy) : emptyDraft();
}
