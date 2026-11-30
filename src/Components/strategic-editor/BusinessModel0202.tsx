"use client";

import { useRef, useState } from "react";
import { RotevoTablerIcon, type RotevoIconName, type RotevoContentIconName } from "@/Components/RotevoTablerIcon";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { sameCompanyData } from "@/lib/planning/companyAnalysis";
import { companyTextFromPlain } from "@/lib/planning/companyAnalysisRichText";
import {
  businessModelReady, businessOverview, businessModelRelations, businessMonetization, canvasKeys, canvasLabels, hasBusinessText, newBusinessModel, readBusinessModelDraft, situationLabels,
  type BusinessAnalysis, type BusinessModel, type BusinessModelDraft, type BusinessModelSnapshot, type BusinessText, type CanvasKey, type Situation, type BusinessOverview,
} from "@/lib/planning/businessModel";
import CompanyAnalysisRichEditor from "./CompanyAnalysisRichEditor";
import { RichText } from "./CompanyAnalysis0201Presentation";
import styles from "./BusinessModel0202.module.css";

type Props = {
  value?: BusinessModelDraft | null;
  published?: BusinessModelSnapshot | null;
  preview: boolean;
  onSave?: (value: BusinessModelDraft) => Promise<void>;
  onPublish?: () => Promise<void>;
};
type Row = { id: string; title: string; description: BusinessText };
type Field = { key: string; label: string; kind?: "long" | "situation" | "models" | "model" | "format" | "rows" };

const valueFields = { creation: "Criação de valor", delivery: "Entrega de valor", capture: "Captura de valor" } as const;
const valueKeys = Object.keys(valueFields) as (keyof typeof valueFields)[];
const situationField = { key: "situation", label: "Situação", kind: "situation" } as const;
const titleField = { key: "title", label: "Nome" };
const descriptionField = { key: "description", label: "Descrição", kind: "long" } as const;
const modelsField = { key: "modelIds", label: "Modelos de negócio relacionados", kind: "models" } as const;
const caveatsField = { key: "caveats", label: "Ressalvas ou condições", kind: "long" } as const;
const frontFields = [titleField, descriptionField, situationField, modelsField];
const revenueFields: Field[] = [{ ...titleField, label: "Nome da fonte de receita" }, { key: "modelId", label: "Modelo de negócio relacionado", kind: "model" },
  { ...descriptionField, label: "Origem da receita" }, { key: "notes", label: "Descrição complementar", kind: "long" },
  { key: "monetization", label: "Mecanismo de cobrança" }, { key: "payer", label: "Pagador" }, { key: "frequency", label: "Frequência qualitativa" }, situationField, caveatsField];
const costFields = [{ ...titleField, label: "Categoria" }, descriptionField, modelsField, { key: "nature", label: "Natureza qualitativa" }, { ...caveatsField, label: "Situação ou ressalvas" }];
const findingFields = [{ ...titleField, label: "Título" }, descriptionField];
const extraFields: Field[] = [{ ...titleField, label: "Título" }, { key: "kind", label: "Formato", kind: "format" }, descriptionField,
  { key: "rows", label: "Linhas e colunas do quadro ou etapas do diagrama", kind: "rows" }];
const canvasLayout = ["partners", "activities", "proposition", "relationships", "segments", "resources", "channels", "costs", "revenue"] as const;
const canvasIcons: Record<CanvasKey, RotevoIconName | RotevoContentIconName> = {
  segments: "users-group", proposition: "gift", channels: "affiliate", relationships: "message-circle",
  revenue: "wallet", resources: "layers", activities: "settings", partners: "heart-handshake", costs: "receipt",
};
const emptyAnalysis: BusinessAnalysis = { analysis: "", findings: [], conclusion: "" };

function TextField({ label, value, change, required }: { label: string; value: string; change: (value: string) => void; required?: boolean }) {
  return <label className={styles.field}>{label}<input value={value} required={required} maxLength={240} onChange={event => change(event.target.value)} /></label>;
}

function LongField({ label, value, change }: { label: string; value: BusinessText; change: (value: BusinessText) => void }) {
  return <CompanyAnalysisRichEditor advanced label={label} value={typeof value === "string" ? companyTextFromPlain(value) : value} onChange={change} />;
}

function LongText({ value }: { value: BusinessText }) {
  if (!hasBusinessText(value)) return null;
  return typeof value === "string" ? <p>{value}</p> : <RichText value={value} />;
}

function SituationField({ value, change }: { value: Situation; change: (value: Situation) => void }) {
  return <label className={styles.field}>Situação atual<select value={value} onChange={event => change(event.target.value as Situation)}>
    <option value="">Não informada</option>
    {Object.entries(situationLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
  </select></label>;
}

function Entries<T extends Row>({ title, addLabel, rows, fields, change, models = [], limit = 60 }: {
  title: string; addLabel: string; rows: T[]; fields: Field[]; change: (rows: T[]) => void; models?: BusinessModel[]; limit?: number;
}) {
  function move(index: number, step: number) {
    const next = [...rows];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    change(next);
  }
  function add() {
    const record = { id: crypto.randomUUID(), ...Object.fromEntries(fields.map(field => [field.key,
      field.kind === "models" || field.kind === "rows" ? [] : field.kind === "format" ? "text" : ""])) } as T;
    change([...rows, record]);
  }
  return <section className={styles.group}>
    <h4>{title}</h4>
    {rows.map((row, index) => <fieldset className={styles.card} key={row.id}>
      <legend>{row.title || `Item ${index + 1}`}</legend>
      {fields.map(field => {
        const current = row[field.key as keyof T];
        const replace = (value: BusinessText | string[] | string[][]) => change(rows.map(item => item.id === row.id ? { ...row, [field.key]: value } : item));
        if (field.kind === "situation") return <SituationField key={field.key} value={current as Situation} change={replace} />;
        if (field.kind === "long") return <LongField key={field.key} label={field.label} value={(current as BusinessText | undefined) ?? ""} change={replace} />;
        if (field.kind === "models") {
          const selected = current as string[];
          return <fieldset className={styles.links} key={field.key}><legend>{field.label}</legend>
            {models.map((model, index) => <label key={model.id}>
              <input type="checkbox" checked={selected.includes(model.id)} onChange={event => replace(event.target.checked ? [...selected, model.id] : selected.filter(id => id !== model.id))} /> {modelName(model, index)}
            </label>)}
            {!models.length && <p>Adicione um modelo para associá-lo a esta ficha.</p>}
          </fieldset>;
        }
        if (field.kind === "model" || field.kind === "format") return <label key={field.key} className={styles.field}>{field.label}
          <select value={String(current)} onChange={event => replace(event.target.value)}>
            {field.kind === "format" ? <><option value="text">Texto</option><option value="table">Tabela comparativa</option><option value="flow">Diagrama sequencial</option></>
              : <><option value="">Selecione um modelo</option>{models.map((model, index) => <option value={model.id} key={model.id}>{modelName(model, index)}</option>)}</>}
          </select>
        </label>;
        if (field.kind === "rows") {
          const kind = (row as Row & { kind?: string }).kind;
          return kind !== "text" && <label key={field.key} className={styles.field}>{field.label}
            <span>Use uma linha por registro. Em tabelas, separe as colunas com tabulação e use a primeira linha para o cabeçalho.</span>
            <textarea rows={4} value={(current as string[][]).map(line => line.join("\t")).join("\n")} onChange={event => replace(event.target.value.split("\n").map(line => line.split("\t")))} />
          </label>;
        }
        return <TextField key={field.key} label={field.label} value={String(current ?? "")} change={replace} />;
      })}
      <div className={styles.actions}>
        <button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Subir</button>
        <button type="button" disabled={index === rows.length - 1} onClick={() => move(index, 1)}>Descer</button>
        <button type="button" onClick={() => { if (window.confirm("Remover este item do rascunho?")) change(rows.filter(item => item.id !== row.id)); }}>Remover</button>
      </div>
    </fieldset>)}
    <button type="button" disabled={rows.length >= limit} onClick={add}>{addLabel}</button>
  </section>;
}

function canvasTitle(model: BusinessModel) {
  return model.name.trim() ? `Business Model Canvas | ${model.name.trim()}` : "Business Model Canvas";
}

function modelName(model: BusinessModel, index: number) {
  return `MN-${String(index + 1).padStart(2, "0")} | ${model.name.trim() || "Sem denominação"}`;
}

function ValueIcon({ name }: { name: keyof typeof valueFields }) {
  return <span className={styles.valueIcon} aria-hidden="true">
    <RotevoTablerIcon name={name === "creation" ? "bulb" : name === "delivery" ? "package" : "wallet"} size={24} stroke={1.8} />
    {name === "delivery" && <RotevoTablerIcon name="check" size={15} stroke={2.6} className={styles.iconCheck} />}
  </span>;
}

function BusinessModelForm({ model, change }: { model: BusinessModel; change: (change: Partial<BusinessModel>) => void }) {
  return <>
    <section className={styles.group}>
      <h3>Caracterização individual</h3>
      <TextField label="Denominação" value={model.name} change={name => change({ name })} required />
      <SituationField value={model.situation ?? ""} change={situation => change({ situation })} />
      <LongField label="Descrição individual" value={model.description} change={description => change({ description })} />
    </section>
    <section className={styles.group}>
      <h3>Criação, entrega e captura de valor</h3>
      <div className={styles.valueGrid}>{valueKeys.map(key => <div className={styles.card} key={key}><ValueIcon name={key} />
        <LongField label={valueFields[key]} value={model[key]} change={value => change({ [key]: value })} />
      </div>)}</div>
    </section>
    <section className={styles.group}>
      <h3>{canvasTitle(model)}</h3>
      <p>Use uma linha por item, na ordem em que deve aparecer.</p>
      <div className={styles.grid}>{canvasKeys.map(key => <div key={key} className={styles.card}><label className={styles.field}><span className={styles.iconTitle}><RotevoTablerIcon name={canvasIcons[key]} size={18} />{canvasLabels[key]}</span>
        <textarea value={model.canvas[key].join("\n")} rows={4} onChange={event => change({ canvas: { ...model.canvas, [key]: event.target.value.split("\n") } })} />
      </label><details><summary>Contextualização complementar</summary><LongField label={`Contextualização: ${canvasLabels[key]}`} value={model.canvasContext?.[key] ?? ""}
        change={value => change({ canvasContext: { ...model.canvasContext, [key]: value } })} /></details></div>)}</div>
    </section>
    {hasAnalysis(model) && <details><summary>Análise individual</summary><AnalysisForm value={model} change={change} /></details>}
  </>;
}

function hasAnalysis(value: BusinessAnalysis) {
  return hasBusinessText(value.analysis) || value.findings.length > 0 || hasBusinessText(value.conclusion) ||
    hasBusinessText(value.relations ?? "") || hasBusinessText(value.comparison ?? "");
}

function AnalysisForm({ value, change }: { value: BusinessAnalysis; change: (change: Partial<BusinessAnalysis>) => void }) {
  return <div className={styles.group}>
    <LongField label="Análise interpretativa" value={value.analysis} change={analysis => change({ analysis })} />
    <Entries title="Características" addLabel="Adicionar característica" rows={value.findings} fields={findingFields} change={findings => change({ findings })} />
    <LongField label="Relações entre os modelos" value={value.relations ?? ""} change={relations => change({ relations })} />
    <LongField label="Contextualização comparativa" value={value.comparison ?? ""} change={comparison => change({ comparison })} />
    <LongField label="Síntese conclusiva" value={value.conclusion} change={conclusion => change({ conclusion })} />
  </div>;
}

function Cards({ rows, models = [], icon }: { rows: (Row & { situation?: Situation; monetization?: string; payer?: string;
  modelIds?: string[]; modelId?: string; notes?: BusinessText; frequency?: string; caveats?: BusinessText; nature?: string })[];
  models?: BusinessModel[]; icon?: RotevoIconName | RotevoContentIconName;
}) {
  return <div className={styles.grid}>{rows.map(row => <article className={styles.card} key={row.id}>
    <h4 className={styles.iconTitle}>{icon && <RotevoTablerIcon name={icon} size={19} />}{row.title}</h4><LongText value={row.description} />
    {row.notes && <LongText value={row.notes} />}
    {row.payer && <p><strong>Pagador</strong> {row.payer}</p>}
    {row.frequency && <p><strong>Frequência</strong> {row.frequency}</p>}
    {row.nature && <p><strong>Natureza</strong> {row.nature}</p>}
    {row.caveats && hasBusinessText(row.caveats) && <div><strong>Ressalvas</strong><LongText value={row.caveats} /></div>}
    <div className={styles.actions}>{row.monetization && <span className={styles.badge}>{row.monetization}</span>}
      {row.situation && <span className={styles.badge}>{situationLabels[row.situation]}</span>}
      {models.flatMap((model, index) => (row.modelIds?.includes(model.id) || row.modelId === model.id)
        ? <span key={model.id} className={styles.badge}>{modelName(model, index)}</span> : [])}</div>
  </article>)}</div>;
}

function Presentation({ model, legacyDate }: { model: BusinessModel; legacyDate: boolean }) {
  const [year, month, day] = (legacyDate ? model.referenceDate : "").split("-");
  return <article className={styles.group}>
    {day && <p>Data de referência <time dateTime={model.referenceDate}>{day}/{month}/{year}</time></p>}
    <section className={styles.group}>
      <h3>Caracterização do modelo atual</h3><h4>{model.name}</h4>
      {model.situation && <p><span className={styles.badge}>{situationLabels[model.situation]}</span></p>}
      <LongText value={model.description} />
    </section>
    <section className={styles.group}><h3>Criação, entrega e captura de valor</h3>
      <div className={styles.valueGrid}>{valueKeys.map((key, index) => <div className={`${styles.card} ${styles.valueCard}`} key={key}>
        <ValueIcon name={key} />
        {index < valueKeys.length - 1 && <RotevoTablerIcon name="arrow-right" size={18} className={styles.valueArrow} />}
        <h4>{valueFields[key]}</h4><LongText value={model[key]} />
      </div>)}</div>
    </section>
    <section className={styles.group}><h3>{canvasTitle(model)}</h3>
      <div className={styles.canvas}>{canvasLayout.map(key => {
        const items = model.canvas[key].filter(item => item.trim());
        return <details key={key} data-cell={key} className={styles.card} open>
          <summary><span className={styles.iconTitle}><RotevoTablerIcon name={canvasIcons[key]} size={18} />{canvasLabels[key]}</span></summary>
          {items.length > 0 ? <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : !hasBusinessText(model.canvasContext?.[key] ?? "") && <p>Não informado</p>}
          <LongText value={model.canvasContext?.[key] ?? ""} />
        </details>;
      })}</div>
      <small>Business Model Canvas de Alexander Osterwalder, Yves Pigneur e <a href="https://www.strategyzer.com/library/the-business-model-canvas" target="_blank" rel="noopener noreferrer">Strategyzer</a>.</small>
    </section>
  </article>;
}

function AnalysisContent({ value }: { value: BusinessAnalysis }) {
  return <>
    <LongText value={value.analysis} />
    {!!value.findings.length && <Cards rows={value.findings.filter(item => item.title.trim())} icon="bulb" />}
    {hasBusinessText(value.relations ?? "") && <div><h4>Relações entre os modelos</h4><LongText value={value.relations ?? ""} /></div>}
    {hasBusinessText(value.comparison ?? "") && <div><h4>Contextualização comparativa</h4><LongText value={value.comparison ?? ""} /></div>}
    {hasBusinessText(value.conclusion) && <div className={`${styles.card} ${styles.conclusion}`}><h4>Síntese conclusiva</h4><LongText value={value.conclusion} /></div>}
  </>;
}

function OverviewForm({ overview, models, change }: { overview: BusinessOverview; models: BusinessModel[]; change: (change: Partial<BusinessOverview>) => void }) {
  return <section className={styles.group} aria-label="Caracterização geral da empresa">
    <h3>Caracterização geral da empresa</h3>
    <div className={styles.grid}>
      <label className={styles.field}>Data de referência<input type="date" value={overview.referenceDate} onChange={event => change({ referenceDate: event.target.value })} /></label>
      <TextField label="Denominação geral" value={overview.name} change={name => change({ name })} />
      <SituationField value={overview.situation} change={situation => change({ situation })} />
    </div>
    <LongField label="Descrição geral" value={overview.description} change={description => change({ description })} />
    <LongField label="Contextualização complementar" value={overview.context} change={context => change({ context })} />
    <Entries title="Frentes empresariais" addLabel="Adicionar frente" rows={overview.fronts} fields={frontFields} models={models} limit={1200} change={fronts => change({ fronts })} />
  </section>;
}

function OverviewPresentation({ overview, models }: { overview: BusinessOverview; models: BusinessModel[] }) {
  const [year, month, day] = overview.referenceDate.split("-");
  return <section className={`${styles.group} ${styles.overview}`} aria-label="Caracterização geral da empresa">
    <h3>Caracterização geral da empresa</h3>
    {day && <p>Data de referência <time dateTime={overview.referenceDate}>{day}/{month}/{year}</time></p>}
    {overview.name && <h4>{overview.name}</h4>}
    {overview.situation && <p><span className={styles.badge}>{situationLabels[overview.situation]}</span></p>}
    <LongText value={overview.description} /><LongText value={overview.context} />
    {overview.fronts.length > 0 && <><h4>Frentes empresariais</h4><Cards rows={overview.fronts.filter(row => row.title.trim())} icon="layers" models={models} /></>}
  </section>;
}

function FinancesPresentation({ overview, models }: { overview: BusinessOverview; models: BusinessModel[] }) {
  const mechanisms = businessMonetization(overview.revenues);
  if (!overview.revenues.length && !overview.costs.length && !hasBusinessText(overview.monetizationContext)) return null;
  return <section className={styles.group} aria-label="Receitas e estrutura de custos">
    <h3>Receitas e estrutura de custos</h3>
    {overview.revenues.length > 0 && <><h4>Fontes de receita</h4><Cards rows={overview.revenues.filter(row => row.title.trim())} icon="wallet" models={models} /></>}
    {(mechanisms.length > 0 || hasBusinessText(overview.monetizationContext)) && <div className={styles.group}>
      <h4>Mecanismos de monetização</h4>
      <div className={styles.actions}>{mechanisms.map(item => <span className={styles.badge} key={`${item.name}:${item.situation}`}>
        {item.name} · {item.situation ? situationLabels[item.situation] : "Situação não informada"}
      </span>)}</div>
      <LongText value={overview.monetizationContext} />
    </div>}
    {overview.costs.length > 0 && <><h4>Estrutura de custos compartilhados e individuais</h4><Cards rows={overview.costs.filter(row => row.title.trim())} icon="receipt" models={models} /></>}
  </section>;
}

function ExtrasPresentation({ overview }: { overview: BusinessOverview }) {
  if (!overview.extras.length) return null;
  return <section className={styles.group}><h3>Quadros e contextualizações complementares</h3>
    {overview.extras.filter(item => item.title.trim()).map(item => <article key={item.id} className={styles.card}>
      <h4>{item.title}</h4><LongText value={item.description} />
      {item.kind === "table" && item.rows.length > 0 && <div className={styles.table} role="region" aria-label={item.title} tabIndex={0}>
        <table><caption>{item.title}</caption><thead><tr>{item.rows[0].map((cell, index) => <th scope="col" key={index}>{cell}</th>)}</tr></thead>
          <tbody>{item.rows.slice(1).map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>}
      {item.kind === "flow" && item.rows.length > 0 && <ol className={styles.diagram}>
        {item.rows.map((row, index) => <li key={index}>{row.join(" ")}</li>)}
      </ol>}
    </article>)}
  </section>;
}

export default function BusinessModel0202({ value, published, preview, onSave, onPublish }: Props) {
  const [draft, setDraft] = useState<BusinessModelDraft>(() => readBusinessModelDraft(value) ?? { models: [], status: "draft" });
  const [baseline, setBaseline] = useState(draft);
  const [active, setActive] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);
  const dirty = !!onSave && !sameCompanyData(draft, baseline);
  useUnsavedChanges(dirty);

  const source = onSave ? draft : published ?? { models: [] };
  const models = source.models;
  const overview = businessOverview(source);
  const analysis = source.integratedAnalysis ?? emptyAnalysis;
  const model = models.find(item => item.id === active) ?? models[0];
  const modelIndex = model ? models.indexOf(model) : -1;
  const editing = !!onSave && !preview;
  const ready = businessModelReady(draft);
  const supported = value == null || !!readBusinessModelDraft(value);

  function changeModels(next: BusinessModel[]) { setDraft(previous => ({ ...previous, overview: businessOverview(previous), models: next, status: "draft" })); }
  function changeOverview(changes: Partial<BusinessOverview>) {
    setDraft(previous => ({ ...previous, status: "draft", overview: { ...businessOverview(previous), ...changes } }));
  }
  function removeModel() {
    if (!model) return;
    const related = businessModelRelations(overview, model.id);
    if (related.length) {
      setFailed(true);
      setMessage(`Este modelo está vinculado a ${related.length} ficha(s). Atualize os vínculos de frentes, receitas e custos antes de removê-lo.`);
      return;
    }
    if (window.confirm(`Remover ${model.name.trim() || "este modelo"} e seu Canvas do rascunho?`)) {
      changeModels(models.filter(item => item.id !== model.id));
      setActive("");
      setMessage("");
    }
  }
  function moveModel(step: number) {
    if (!model || !models[modelIndex + step]) return;
    const next = [...models];
    [next[modelIndex], next[modelIndex + step]] = [next[modelIndex + step], next[modelIndex]];
    changeModels(next);
    setActive(model.id);
  }
  async function perform(action: () => Promise<void>, success: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setFailed(false); setMessage("");
    try { await action(); setMessage(success); }
    catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : "Não foi possível concluir a operação."); }
    finally { lock.current = false; setBusy(false); }
  }
  function save(status: BusinessModelDraft["status"], success: string) {
    if (!onSave) return;
    const data = { ...draft, status };
    if (!readBusinessModelDraft(data)) {
      setFailed(true); setMessage("Confira os vínculos e os limites de conteúdo. Cada bloco do Canvas aceita até 250 itens de até 12.000 caracteres.");
      return;
    }
    void perform(async () => { await onSave(data); setDraft(data); setBaseline(data); }, success);
  }

  const selector = (editing ? models.length > 0 : models.length > 1) && <div role="group" aria-label="Selecionar modelo de negócio" className={`${styles.actions} ${styles.models}`}>
    {models.map((item, index) => <button key={item.id} type="button" aria-pressed={item.id === model?.id} onClick={() => setActive(item.id)}>
      {modelName(item, index)}
    </button>)}
  </div>;

  return <div className={styles.root}>
    <header><h2><RotevoTablerIcon name="briefcase" size={26} stroke={1.8} />Modelo de Negócio Atual</h2></header>
    {editing && !supported && <p role="alert">O registro existente usa um formato incompatível. Ele foi preservado.</p>}
    {editing && supported && <>
      <p>{({ draft: "Rascunho", review: "Em revisão", approved: "Aprovado" })[draft.status]}{dirty && " · alterações por salvar"}{published && " · versão disponibilizada ao cliente"}</p>
      <div className={styles.actions}>
        <button disabled={busy || !dirty} type="button" onClick={() => save("draft", "Rascunho salvo.")}>Salvar rascunho</button>
        {draft.status === "draft" && <button disabled={busy || dirty || !ready} type="button" onClick={() => save("review", "Versão enviada para revisão.")}>Enviar para revisão</button>}
        {draft.status === "review" && <button disabled={busy || dirty} type="button" onClick={() => save("approved", "Versão aprovada.")}>Aprovar</button>}
        {draft.status !== "draft" && <button disabled={busy} type="button" onClick={() => save("draft", "Rascunho reaberto.")}>Reabrir rascunho</button>}
        {draft.status === "approved" && onPublish && <button disabled={busy || dirty} type="button" onClick={() => {
          if (window.confirm("Disponibilizar a versão aprovada ao cliente?")) void perform(onPublish, "Versão disponibilizada ao cliente.");
        }}>Publicar para o cliente</button>}
      </div>
      {models.length > 0 && !ready && <p>Para revisar, preencha a caracterização geral, as denominações dos modelos e das fichas, e vincule cada receita a um modelo.</p>}
      {message && <p role={failed ? "alert" : "status"}>{message}</p>}
    </>}
    {editing && supported ? <fieldset disabled={busy} inert={busy} className={styles.editor}>
      <OverviewForm overview={overview} models={models} change={changeOverview} />
      <section className={styles.group}>
      <h3>Modelos de negócio individualizados</h3>
      <div className={styles.actions}>
        <button type="button" disabled={models.length >= 20} onClick={() => {
          const item = newBusinessModel(crypto.randomUUID()); changeModels([...models, item]); setActive(item.id);
        }}>+ Adicionar modelo de negócio</button>
        {model && <>
          <button type="button" disabled={modelIndex === 0} onClick={() => moveModel(-1)}>Subir modelo</button>
          <button type="button" disabled={modelIndex === models.length - 1} onClick={() => moveModel(1)}>Descer modelo</button>
          <button type="button" onClick={removeModel}>Remover modelo</button>
        </>}
      </div>
      {selector}
      {model && <BusinessModelForm key={model.id} model={model} change={change => changeModels(models.map(item => item.id === model.id ? { ...item, ...change } : item))} />}
      {!model && <p>Adicione o primeiro modelo para começar.</p>}
      <LongField label="Contextualização integrada da geração de valor" value={overview.valueContext} change={valueContext => changeOverview({ valueContext })} />
      </section>
      <section className={styles.group}><h3>Receitas e estrutura de custos</h3>
        <Entries title="Fontes de receita" addLabel="Adicionar fonte de receita" rows={overview.revenues} fields={revenueFields} models={models} limit={1200} change={revenues => changeOverview({ revenues })} />
        <LongField label="Contextualização dos mecanismos de monetização" value={overview.monetizationContext} change={monetizationContext => changeOverview({ monetizationContext })} />
        <Entries title="Estrutura de custos" addLabel="Adicionar categoria de custo" rows={overview.costs} fields={costFields} models={models} limit={1200} change={costs => changeOverview({ costs })} />
      </section>
      <section className={styles.group}><h3>Análise geral integrada dos modelos</h3>
        <AnalysisForm value={analysis} change={change => setDraft(previous => ({ ...previous, status: "draft", integratedAnalysis: { ...analysis, ...change } }))} />
        <details><summary>Quadros e contextualizações complementares</summary>
          <Entries title="Complementos da apresentação" addLabel="Adicionar complemento" rows={overview.extras} fields={extraFields} change={extras => changeOverview({ extras })} />
        </details>
      </section>
    </fieldset> : !editing && (model ? <>
      <OverviewPresentation overview={overview} models={models} />
      {selector}
      <Presentation key={model.id} model={model} legacyDate={model.referenceDate !== overview.referenceDate} />
      {hasBusinessText(overview.valueContext) && <section className={styles.group}><h3>Visão integrada da geração de valor</h3><LongText value={overview.valueContext} /></section>}
      <FinancesPresentation overview={overview} models={models} />
      <ExtrasPresentation overview={overview} />
      {(hasAnalysis(analysis) || models.some(hasAnalysis)) && <section className={styles.group}>
        <h3>Análise geral integrada dos modelos</h3>
        <AnalysisContent value={analysis} />
        {models.filter(hasAnalysis).map(item => <section key={item.id} className={styles.group} aria-label={`Análise individual de ${item.name}`}>
          <h4>{item.name}</h4><AnalysisContent value={item} />
        </section>)}
      </section>}
    </> : <p>Página ainda não disponibilizada.</p>)}
  </div>;
}
