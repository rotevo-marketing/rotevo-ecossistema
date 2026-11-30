import {sameCompanyData} from "./companyAnalysis.ts";
import {companyRecord} from "./companyAnalysisRichText.ts";

export const canvasLabels = {
  segments: "Segmentos de clientes", proposition: "Proposta de valor", channels: "Canais",
  relationships: "Relacionamento com clientes", revenue: "Fontes de receita", resources: "Recursos principais",
  activities: "Atividades principais", partners: "Parcerias principais", costs: "Estrutura de custos",
} as const;
export type CanvasKey = keyof typeof canvasLabels;
export const canvasKeys = Object.keys(canvasLabels) as CanvasKey[];

export const situationLabels = { operating: "Em operação", implementing: "Em implantação", intended: "Intenção" } as const;
type Situation = keyof typeof situationLabels | "";
type Entry = { id: string; title: string; description: string };
export type BusinessFront = Entry & { situation: Situation };
export type RevenueStream = BusinessFront & { monetization: string; payer: string };
export type BusinessModel = {
  id: string; referenceDate: string; name: string; description: string;
  fronts: BusinessFront[]; creation: string; delivery: string; capture: string;
  canvas: Record<CanvasKey, string[]>; revenues: RevenueStream[]; costs: Entry[];
  analysis: string; findings: Entry[]; conclusion: string;
};
export type BusinessModelSnapshot = { models: BusinessModel[] };
export type BusinessModelDraft = BusinessModelSnapshot & { status: "draft" | "review" | "approved" };

export function newBusinessModel(id: string): BusinessModel {
  return { id, referenceDate: "", name: "", description: "", fronts: [], creation: "", delivery: "", capture: "",
    canvas: { segments: [], proposition: [], channels: [], relationships: [], revenue: [], resources: [], activities: [], partners: [], costs: [] },
    revenues: [], costs: [], analysis: "", findings: [], conclusion: "" };
}

function shortText(value: unknown): value is string {
  return typeof value === "string" && value.length <= 240;
}
function longText(value: unknown): value is string {
  return typeof value === "string" && value.length <= 12000;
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
  if (!companyRecord(value) || !id(value.id) || !shortText(value.title) || !longText(value.description)) return null;
  return { id: value.id, title: value.title, description: value.description };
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
    if (!Array.isArray(items) || items.length > 100 || !items.every(shortText)) return null;
    result[key] = items;
  }
  return result;
}
function model(value: unknown): BusinessModel | null {
  if (!companyRecord(value)) return null;
  const { id: key, referenceDate, name, description, creation, delivery, capture, analysis, conclusion } = value;
  if (!id(key) || !date(referenceDate) || !shortText(name) || !longText(description) || !longText(creation) ||
      !longText(delivery) || !longText(capture) || !longText(analysis) || !longText(conclusion)) return null;
  const fronts = list(value.fronts, front, 60);
  const revenues = list(value.revenues, revenue, 60);
  const costs = list(value.costs, entry, 60);
  const findings = list(value.findings, entry, 60);
  const grid = canvas(value.canvas);
  if (!fronts || !revenues || !costs || !findings || !grid) return null;
  return { id: key, referenceDate, name, description, creation, delivery, capture, analysis, conclusion, fronts, revenues, costs, findings, canvas: grid };
}

export function readBusinessModelSnapshot(value: unknown): BusinessModelSnapshot | null {
  if (!companyRecord(value) || JSON.stringify(value).length > 350000) return null;
  const models = list(value.models, model, 20);
  return models ? { models } : null;
}

export function readBusinessModelDraft(value: unknown): BusinessModelDraft | null {
  if (!companyRecord(value) || !["draft", "review", "approved"].includes(String(value.status))) return null;
  const snapshot = readBusinessModelSnapshot(value);
  if (!snapshot) return null;
  const draft = { ...snapshot, status: value.status as BusinessModelDraft["status"] };
  return sameCompanyData(value, draft) ? draft : null;
}

export function businessModelReady(value: BusinessModelSnapshot): boolean {
  return value.models.length > 0 && value.models.every(item =>
    item.name.trim() && item.referenceDate && item.description.trim() &&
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
  if (next.status === "draft") return before == null || !!readBusinessModelDraft(before);
  const previous = readBusinessModelDraft(before);
  if (!previous || !businessModelReady(next) || !sameCompanyData(previous.models, next.models)) return false;
  return (previous.status === "draft" && next.status === "review") || (previous.status === "review" && next.status === "approved");
}
