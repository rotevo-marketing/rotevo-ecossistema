"use client";

import { useRef, useState } from "react";
import { RotevoTablerIcon } from "@/Components/RotevoTablerIcon";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { sameCompanyData } from "@/lib/planning/companyAnalysis";
import {
  businessModelReady, canvasKeys, canvasLabels, newBusinessModel, readBusinessModelDraft, situationLabels,
  type BusinessModel, type BusinessModelDraft, type BusinessModelSnapshot,
} from "@/lib/planning/businessModel";
import styles from "./BusinessModel0202.module.css";

type Props = {
  value?: BusinessModelDraft | null;
  published?: BusinessModelSnapshot | null;
  preview: boolean;
  onSave?: (value: BusinessModelDraft) => Promise<void>;
  onPublish?: () => Promise<void>;
};
type Row = { id: string; title: string; description: string };
type Field = { key: string; label: string; kind?: "long" | "situation" };

const valueFields = { creation: "Criação de valor", delivery: "Entrega de valor", capture: "Captura de valor" } as const;
const valueKeys = Object.keys(valueFields) as (keyof typeof valueFields)[];
const situationField = { key: "situation", label: "Situação", kind: "situation" } as const;
const titleField = { key: "title", label: "Nome" };
const descriptionField = { key: "description", label: "Descrição", kind: "long" } as const;
const frontFields = [titleField, descriptionField, situationField];
const revenueFields = [titleField, { ...descriptionField, label: "Origem da receita" },
  { key: "monetization", label: "Forma de monetização" }, { key: "payer", label: "Quem paga" }, situationField];
const costFields = [{ ...titleField, label: "Categoria" }, descriptionField];
const findingFields = [{ ...titleField, label: "Título" }, descriptionField];
const canvasLayout = ["partners", "activities", "proposition", "relationships", "segments", "resources", "channels", "costs", "revenue"] as const;

function TextField({ label, value, change, long = false }: { label: string; value: string; change: (value: string) => void; long?: boolean }) {
  return <label className={styles.field}>{label}{long
    ? <textarea value={value} rows={3} maxLength={12000} onChange={event => change(event.target.value)} />
    : <input value={value} maxLength={240} onChange={event => change(event.target.value)} />}
  </label>;
}

function Entries<T extends Row>({ title, addLabel, rows, fields, change }: {
  title: string; addLabel: string; rows: T[]; fields: Field[]; change: (rows: T[]) => void;
}) {
  function move(index: number, step: number) {
    const next = [...rows];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    change(next);
  }
  function add() {
    const record = { id: crypto.randomUUID(), ...Object.fromEntries(fields.map(field => [field.key, ""])) } as T;
    change([...rows, record]);
  }
  return <section className={styles.group}>
    <h4>{title}</h4>
    {rows.map((row, index) => <fieldset className={styles.card} key={row.id}>
      <legend>{row.title || `Item ${index + 1}`}</legend>
      {fields.map(field => {
        const current = String(row[field.key as keyof T] ?? "");
        const replace = (value: string) => change(rows.map(item => item.id === row.id ? { ...row, [field.key]: value } : item));
        return field.kind === "situation" ? <label className={styles.field} key={field.key}>{field.label}
          <select value={current} onChange={event => replace(event.target.value)}>
            <option value="">Não informada</option>
            {Object.entries(situationLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label> : <TextField key={field.key} label={field.label} value={current} change={replace} long={field.kind === "long"} />;
      })}
      <div className={styles.actions}>
        <button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Subir</button>
        <button type="button" disabled={index === rows.length - 1} onClick={() => move(index, 1)}>Descer</button>
        <button type="button" onClick={() => { if (window.confirm("Remover este item do rascunho?")) change(rows.filter(item => item.id !== row.id)); }}>Remover</button>
      </div>
    </fieldset>)}
    <button type="button" disabled={rows.length >= 60} onClick={add}>{addLabel}</button>
  </section>;
}

function BusinessModelForm({ model, change }: { model: BusinessModel; change: (change: Partial<BusinessModel>) => void }) {
  return <>
    <section className={styles.group}>
      <h3>Caracterização do modelo</h3>
      <label className={styles.field}>Data de referência<input type="date" value={model.referenceDate} onChange={event => change({ referenceDate: event.target.value })} /></label>
      <TextField label="Denominação" value={model.name} change={name => change({ name })} />
      <TextField label="Caracterização geral" value={model.description} change={description => change({ description })} long />
      <Entries title="Frentes do negócio" addLabel="Adicionar frente" rows={model.fronts} fields={frontFields} change={fronts => change({ fronts })} />
    </section>
    <section className={styles.group}>
      <h3>Criação, entrega e captura de valor</h3>
      <div className={styles.grid}>{valueKeys.map(key => <TextField key={key} label={valueFields[key]} value={model[key]} change={value => change({ [key]: value })} long />)}</div>
    </section>
    <section className={styles.group}>
      <h3>Business Model Canvas atual</h3>
      <p>Use uma linha por item, na ordem em que deve aparecer.</p>
      <div className={styles.grid}>{canvasKeys.map(key => <label key={key} className={styles.field}>{canvasLabels[key]}
        <textarea value={model.canvas[key].join("\n")} rows={4} onChange={event => change({ canvas: { ...model.canvas, [key]: event.target.value.split("\n") } })} />
      </label>)}</div>
    </section>
    <section className={styles.group}>
      <h3>Receitas e estrutura de custos</h3>
      <div className={styles.pair}>
        <Entries title="Fontes de receita" addLabel="Adicionar fonte de receita" rows={model.revenues} fields={revenueFields} change={revenues => change({ revenues })} />
        <Entries title="Estrutura de custos" addLabel="Adicionar categoria de custo" rows={model.costs} fields={costFields} change={costs => change({ costs })} />
      </div>
    </section>
    <section className={styles.group}>
      <h3>Análise geral do modelo</h3>
      <TextField label="Análise interpretativa" value={model.analysis} change={analysis => change({ analysis })} long />
      <Entries title="Características" addLabel="Adicionar característica" rows={model.findings} fields={findingFields} change={findings => change({ findings })} />
      <TextField label="Síntese conclusiva" value={model.conclusion} change={conclusion => change({ conclusion })} long />
    </section>
  </>;
}

function Cards({ rows }: { rows: (Row & { situation?: keyof typeof situationLabels | ""; monetization?: string; payer?: string })[] }) {
  return <div className={styles.grid}>{rows.map(row => <article className={styles.card} key={row.id}>
    <h4>{row.title}</h4><p>{row.description}</p>
    {row.payer && <p><strong>Pagador</strong> {row.payer}</p>}
    <div className={styles.actions}>{row.monetization && <span className={styles.badge}>{row.monetization}</span>}{row.situation && <span className={styles.badge}>{situationLabels[row.situation]}</span>}</div>
  </article>)}</div>;
}

function Presentation({ model }: { model: BusinessModel }) {
  const [year, month, day] = model.referenceDate.split("-");
  return <article className={styles.group}>
    {day && <p>Data de referência <time dateTime={model.referenceDate}>{day}/{month}/{year}</time></p>}
    <section className={styles.group}>
      <h3>Caracterização do modelo atual</h3><h4>{model.name}</h4><p>{model.description}</p>
      {(["operating", "implementing", "intended", ""] as const).map(status => {
        const fronts = model.fronts.filter(front => front.situation === status && front.title.trim());
        return fronts.length > 0 && <section key={status} className={styles.group}>
          <h4>{status ? situationLabels[status] : "Frentes com situação não informada"}</h4><Cards rows={fronts} />
        </section>;
      })}
    </section>
    <section className={styles.group}><h3>Criação, entrega e captura de valor</h3>
      <div className={styles.grid}>{valueKeys.map(key => <div className={styles.card} key={key}><h4>{valueFields[key]}</h4>{model[key].trim() && <p>{model[key]}</p>}</div>)}</div>
    </section>
    <section className={styles.group}><h3>Business Model Canvas atual</h3>
      <div className={styles.canvas}>{canvasLayout.map(key => {
        const items = model.canvas[key].filter(item => item.trim());
        return <details key={key} data-cell={key} className={styles.card} open>
          <summary>{canvasLabels[key]}</summary>
          {items.length > 0 ? <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : <p>Não informado</p>}
        </details>;
      })}</div>
      <small>Adaptado do Business Model Canvas de Osterwalder e Pigneur / Strategyzer.</small>
    </section>
    {(model.revenues.length > 0 || model.costs.length > 0) && <section className={styles.group}>
      <h3>Receitas e estrutura de custos</h3>
      {!!model.revenues.length && <><h4>Fontes de receita</h4><Cards rows={model.revenues.filter(item => item.title.trim())} /></>}
      {!!model.costs.length && <><h4>Estrutura de custos</h4><dl className={styles.costs}>{model.costs.filter(item => item.title.trim()).map(item => <div key={item.id}><dt>{item.title}</dt><dd>{item.description}</dd></div>)}</dl></>}
    </section>}
    {(model.analysis || model.findings.length > 0 || model.conclusion) && <section className={styles.group}>
      <h3>Análise geral do modelo atual</h3><p>{model.analysis}</p>
      {!!model.findings.length && <Cards rows={model.findings.filter(item => item.title.trim())} />}
      {!!model.conclusion.trim() && <div className={styles.card}><h4>Síntese conclusiva</h4><p>{model.conclusion}</p></div>}
    </section>}
  </article>;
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

  const models = onSave ? draft.models : published?.models ?? [];
  const model = models.find(item => item.id === active) ?? models[0];
  const editing = !!onSave && !preview;
  const ready = businessModelReady(draft);
  const supported = value == null || !!readBusinessModelDraft(value);

  function changeModels(next: BusinessModel[]) { setDraft({ models: next, status: "draft" }); }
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
      setFailed(true); setMessage("Confira o tamanho dos campos. O Canvas aceita até 100 linhas de até 240 caracteres por bloco.");
      return;
    }
    void perform(async () => { await onSave(data); setDraft(data); setBaseline(data); }, success);
  }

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
      {models.length > 0 && !ready && <p>Preencha a data, a denominação e a caracterização de cada modelo, além do título das fichas adicionadas, para enviar à revisão.</p>}
      {message && <p role={failed ? "alert" : "status"}>{message}</p>}
    </>}
    {models.length > 1 && <label className={styles.field}>Modelo de negócio<select value={model?.id} onChange={event => setActive(event.target.value)}>
      {models.map((item, index) => <option key={item.id} value={item.id}>{item.name || `Modelo ${index + 1}`}</option>)}
    </select></label>}
    {editing && supported ? <fieldset disabled={busy} className={styles.editor}>
      <div className={styles.actions}>
        <button type="button" disabled={models.length >= 20} onClick={() => {
          const item = newBusinessModel(crypto.randomUUID()); changeModels([...models, item]); setActive(item.id);
        }}>Adicionar modelo</button>
        {model && <button type="button" onClick={() => {
          if (window.confirm("Remover este modelo e suas fichas do rascunho?")) changeModels(models.filter(item => item.id !== model.id));
        }}>Remover modelo</button>}
      </div>
      {model && <BusinessModelForm model={model} change={change => changeModels(models.map(item => item.id === model.id ? { ...item, ...change } : item))} />}
      {!model && <p>Adicione o primeiro modelo para começar.</p>}
    </fieldset> : !editing && (model ? <Presentation model={model} /> : <p>Página ainda não disponibilizada.</p>)}
  </div>;
}
