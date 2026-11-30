import {sameCompanyData} from "./companyAnalysis.ts";
import {companyRecord, hasCompanyText, normalizeCompanyText, type CompanyRichNode} from "./companyAnalysisRichText.ts";

export const canvasLabels = {
  segments: "Segmentos de clientes", proposition: "Proposta de valor", channels: "Canais",
  relationships: "Relacionamento com clientes", revenue: "Fontes de receita", resources: "Recursos principais",
  activities: "Atividades principais", partners: "Parcerias principais", costs: "Estrutura de custos",
} as const;
export type CanvasKey = keyof typeof canvasLabels;
export const canvasKeys = Object.keys(canvasLabels) as CanvasKey[];

export const situationLabels = { operating: "Em operação", implementing: "Em implantação", developing: "Em desenvolvimento", intended: "Intenção", unconfirmed: "Realização não confirmada" } as const;
export type Situation = keyof typeof situationLabels | "";
export type BusinessText = string | CompanyRichNode;
type Entry = { id: string; title: string; description: BusinessText };
export type BusinessAnalysis = { analysis: BusinessText; findings: Entry[]; conclusion: BusinessText; relations?: BusinessText; comparison?: BusinessText };
export type BusinessFront = Entry & { situation: Situation };
export type RevenueStream = BusinessFront & { monetization: string; payer: string };
export type SharedFront = BusinessFront & { modelIds: string[] };
export type SharedRevenue = RevenueStream & { modelId: string; notes: BusinessText; frequency: string; caveats: BusinessText };
export type SharedCost = Entry & { modelIds: string[]; nature: string; caveats: BusinessText };
export type BusinessExtra = Entry & { kind: "text" | "table" | "flow"; rows: string[][] };
export type BusinessOverview = {
  referenceDate: string; name: string; description: BusinessText; situation: Situation; context: BusinessText;
  fronts: SharedFront[]; revenues: SharedRevenue[]; costs: SharedCost[];
  valueContext: BusinessText; monetizationContext: BusinessText; extras: BusinessExtra[];
};
export type BusinessModel = {
  id: string; referenceDate: string; name: string; description: BusinessText; situation?: Situation;
  fronts: BusinessFront[]; creation: BusinessText; delivery: BusinessText; capture: BusinessText;
  canvas: Record<CanvasKey, string[]>; revenues: RevenueStream[]; costs: Entry[];
  canvasContext?: Partial<Record<CanvasKey, BusinessText>>;
} & BusinessAnalysis;
export type BusinessModelSnapshot = { models: BusinessModel[]; integratedAnalysis?: BusinessAnalysis; overview?: BusinessOverview };
export type BusinessModelDraft = BusinessModelSnapshot & { status: "draft" | "review" | "approved" };

export function newBusinessModel(id: string): BusinessModel {
  return { id, referenceDate: "", name: "", description: "", situation: "", fronts: [], creation: "", delivery: "", capture: "",
    canvas: { segments: [], proposition: [], channels: [], relationships: [], revenue: [], resources: [], activities: [], partners: [], costs: [] },
    revenues: [], costs: [], analysis: "", findings: [], conclusion: "" };
}

export function businessOverview(value: BusinessModelSnapshot): BusinessOverview {
  if (value.overview) return value.overview;
  const [first] = value.models;
  const single = value.models.length === 1 ? first : undefined;
  const used = new Set<string>();
  let index = 0;
  function preservedId(key: string) {
    let result = key;
    while (used.has(result)) result = `legacy-${++index}-${key.slice(0, 64)}`;
    used.add(result);
    return result;
  }
  return {
    referenceDate: first && value.models.every(model => model.referenceDate === first.referenceDate) ? first.referenceDate : "",
    name: single?.name ?? "", description: single?.description ?? "", situation: single?.situation ?? "", context: "",
    fronts: value.models.flatMap(model => model.fronts.map(row => ({ ...row, id: preservedId(row.id), modelIds: [model.id] }))),
    revenues: value.models.flatMap(model => model.revenues.map(row => ({ ...row, id: preservedId(row.id), modelId: model.id, notes: "", frequency: "", caveats: "" }))),
    costs: value.models.flatMap(model => model.costs.map(row => ({ ...row, id: preservedId(row.id), modelIds: [model.id], nature: "", caveats: "" }))),
    valueContext: "", monetizationContext: "", extras: [],
  };
}

export function businessModelRelations(overview: BusinessOverview, id: string) {
  return [...overview.fronts.filter(row => row.modelIds.includes(id)), ...overview.revenues.filter(row => row.modelId === id),
    ...overview.costs.filter(row => row.modelIds.includes(id))];
}

export function businessMonetization(rows: SharedRevenue[]) {
  return [...new Map(rows.filter(row => row.monetization.trim()).map(row => {
    const name = row.monetization.trim();
    return [JSON.stringify([name.toLocaleLowerCase("pt-BR"), row.situation]), { name, situation: row.situation }];
  })).values()];
}

function shortText(value: unknown): value is string {
  return typeof value === "string" && value.length <= 240;
}
function longText(value: unknown): BusinessText | null {
  if (typeof value === "string") return value.length <= 48000 ? value : null;
  return normalizeCompanyText(value, true);
}
export function hasBusinessText(value: BusinessText): boolean {
  return typeof value === "string" ? !!value.trim() : hasCompanyText(value);
}
function id(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,80}$/.test(value);
}
function date(value: unknown): value is string {
  if (value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}
function situation(value: unknown): value is Situation {
  return value === "" || (typeof value === "string" && Object.hasOwn(situationLabels, value));
}
function list<T extends { id: string }>(value: unknown, read: (item: unknown) => T | null, limit: number): T[] | null {
  if (!Array.isArray(value) || value.length > limit) return null;
  const result: T[] = [];
  const ids = new Set<string>();
  for (const row of value) {
    const item = read(row);
    if (!item || ids.has(item.id)) return null;
    ids.add(item.id);
    result.push(item);
  }
  return result;
}
function entry(value: unknown): Entry | null {
  if (!companyRecord(value) || !id(value.id) || !shortText(value.title)) return null;
  const description = longText(value.description);
  return description === null ? null : { id: value.id, title: value.title, description };
}
function front(value: unknown): BusinessFront | null {
  const base = entry(value);
  if (!base || !companyRecord(value) || !situation(value.situation)) return null;
  return { ...base, situation: value.situation };
}
function revenue(value: unknown): RevenueStream | null {
  const base = front(value);
  if (!base || !companyRecord(value) || !shortText(value.monetization) || !shortText(value.payer)) return null;
  return { ...base, monetization: value.monetization, payer: value.payer };
}
function canvas(value: unknown): BusinessModel["canvas"] | null {
  if (!companyRecord(value)) return null;
  const result = newBusinessModel("").canvas;
  for (const key of canvasKeys) {
    const items = value[key];
    if (!Array.isArray(items) || items.length > 250 || !items.every(item => typeof item === "string" && item.length <= 12000)) return null;
    result[key] = items;
  }
  return result;
}
function model(value: unknown): BusinessModel | null {
  if (!companyRecord(value)) return null;
  const { id: key, referenceDate, name } = value;
  if (!id(key) || !date(referenceDate) || !shortText(name) || (value.situation !== undefined && !situation(value.situation))) return null;
  const description = longText(value.description), creation = longText(value.creation), delivery = longText(value.delivery), capture = longText(value.capture);
  if (description === null || creation === null || delivery === null || capture === null) return null;
  const fronts = list(value.fronts, front, 60);
  const revenues = list(value.revenues, revenue, 60);
  const costs = list(value.costs, entry, 60);
  const analysis = readAnalysis(value);
  const grid = canvas(value.canvas);
  if (!fronts || !revenues || !costs || !analysis || !grid) return null;
  const canvasContext: BusinessModel["canvasContext"] = {};
  if (value.canvasContext !== undefined) {
    if (!companyRecord(value.canvasContext)) return null;
    for (const key of canvasKeys) {
      if (!Object.hasOwn(value.canvasContext, key)) continue;
      const content = longText(value.canvasContext[key]);
      if (content === null) return null;
      canvasContext[key] = content;
    }
  }
  return { id: key, referenceDate, name, description, creation, delivery, capture, ...analysis, fronts, revenues, costs, canvas: grid,
    ...(value.situation !== undefined && { situation: value.situation }), ...(value.canvasContext !== undefined && { canvasContext }) };
}

function readAnalysis(value: unknown): BusinessAnalysis | null {
  if (!companyRecord(value)) return null;
  const analysis = longText(value.analysis), conclusion = longText(value.conclusion), findings = list(value.findings, entry, 60);
  const relations = longText(value.relations ?? ""), comparison = longText(value.comparison ?? "");
  return analysis === null || conclusion === null || !findings || relations === null || comparison === null ? null : {
    analysis, findings, conclusion, ...(value.relations !== undefined && { relations }), ...(value.comparison !== undefined && { comparison }),
  };
}

function readOverview(value: unknown, models: BusinessModel[]): BusinessOverview | null {
  if (!companyRecord(value) || !date(value.referenceDate) || !shortText(value.name) || !situation(value.situation)) return null;
  const ids = new Set(models.map(item => item.id));
  const links = (value: unknown): string[] | null => Array.isArray(value) && value.length <= ids.size &&
    new Set(value).size === value.length && value.every(item => typeof item === "string" && ids.has(item)) ? value : null;
  const description = longText(value.description), context = longText(value.context), valueContext = longText(value.valueContext), monetizationContext = longText(value.monetizationContext);
  if (description === null || context === null || valueContext === null || monetizationContext === null) return null;
  const fronts = list(value.fronts, item => {
    const base = front(item);
    const modelIds = companyRecord(item) ? links(item.modelIds) : null;
    return base && modelIds ? { ...base, modelIds } : null;
  }, 1200);
  const revenues = list(value.revenues, item => {
    const base = revenue(item);
    if (!base || !companyRecord(item) || typeof item.modelId !== "string" || (item.modelId && !ids.has(item.modelId)) || !shortText(item.frequency)) return null;
    const notes = longText(item.notes), caveats = longText(item.caveats);
    return notes === null || caveats === null ? null : { ...base, modelId: item.modelId, notes, frequency: item.frequency, caveats };
  }, 1200);
  const costs = list(value.costs, item => {
    const base = entry(item);
    if (!base || !companyRecord(item) || !shortText(item.nature)) return null;
    const modelIds = links(item.modelIds), caveats = longText(item.caveats);
    return !modelIds || caveats === null ? null : { ...base, modelIds, nature: item.nature, caveats };
  }, 1200);
  const extras = list<BusinessExtra>(value.extras, item => {
    const base = entry(item);
    if (!base || !companyRecord(item) || (item.kind !== "text" && item.kind !== "table" && item.kind !== "flow") ||
        !Array.isArray(item.rows) || item.rows.length > 150 || !item.rows.every(row => Array.isArray(row) && row.length <= 30 &&
          row.every(cell => typeof cell === "string" && cell.length <= 12000))) return null;
    return { ...base, kind: item.kind, rows: item.rows };
  }, 60);
  return fronts && revenues && costs && extras ? { referenceDate: value.referenceDate, name: value.name, situation: value.situation,
    description, context, valueContext, monetizationContext, fronts, revenues, costs, extras } : null;
}

export function readBusinessModelSnapshot(value: unknown): BusinessModelSnapshot | null {
  if (!companyRecord(value) || JSON.stringify(value).length > 1800000) return null;
  const models = list(value.models, model, 20);
  if (!models) return null;
  const integratedAnalysis = value.integratedAnalysis === undefined ? undefined : readAnalysis(value.integratedAnalysis);
  const overview = value.overview === undefined ? undefined : readOverview(value.overview, models);
  if (integratedAnalysis === null || overview === null) return null;
  return { models, ...(integratedAnalysis && { integratedAnalysis }), ...(overview && { overview }) };
}

export function readBusinessModelDraft(value: unknown): BusinessModelDraft | null {
  if (!companyRecord(value) || !["draft", "review", "approved"].includes(String(value.status))) return null;
  const snapshot = readBusinessModelSnapshot(value);
  if (!snapshot) return null;
  const draft = { ...snapshot, status: value.status as BusinessModelDraft["status"] };
  return sameCompanyData(value, draft) ? draft : null;
}

export function businessModelReady(value: BusinessModelSnapshot): boolean {
  if (value.overview) {
    const { overview } = value;
    return value.models.length > 0 && !!overview.name.trim() && !!overview.referenceDate && hasBusinessText(overview.description) &&
      value.models.every(item => item.name.trim()) && (value.integratedAnalysis?.findings.every(row => row.title.trim()) ?? true) &&
      [...overview.fronts, ...overview.costs, ...overview.extras].every(row => row.title.trim()) &&
      overview.revenues.every(row => row.title.trim() && row.modelId);
  }
  return value.models.length > 0 && (value.integratedAnalysis?.findings.every(row => row.title.trim()) ?? true) && value.models.every(item =>
    item.name.trim() && item.referenceDate && hasBusinessText(item.description) &&
    [...item.fronts, ...item.revenues, ...item.costs, ...item.findings].every(row => row.title.trim()));
}

export function publicBusinessModel(value: unknown): BusinessModelSnapshot | null {
  const snapshot = readBusinessModelSnapshot(value);
  return snapshot && businessModelReady(snapshot) ? snapshot : null;
}

export function validBusinessModelTransition(before: unknown, after: unknown, publishedBefore: unknown, publishedAfter: unknown): boolean {
  const changed = !sameCompanyData(before, after);
  const released = !sameCompanyData(publishedBefore, publishedAfter);
  if (!changed && !released) return true;
  const next = readBusinessModelDraft(after);
  if (!next) return false;
  if (released) {
    const snapshot = publicBusinessModel(next);
    return !changed && next.status === "approved" && !!snapshot && sameCompanyData(snapshot, publishedAfter);
  }
  const previous = readBusinessModelDraft(before);
  if (next.status === "draft") return before == null || (!!previous && (!previous.overview || !!next.overview));
  if (!previous || !businessModelReady(next) || !sameCompanyData(previous.models, next.models) || !sameCompanyData(previous.overview, next.overview) ||
      !sameCompanyData(previous.integratedAnalysis, next.integratedAnalysis)) return false;
  return (previous.status === "draft" && next.status === "review") || (previous.status === "review" && next.status === "approved");
}
