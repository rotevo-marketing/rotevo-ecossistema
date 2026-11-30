"use client";

import { useRef, useState } from "react";
import { RotevoTablerIcon, type RotevoIconName } from "@/Components/RotevoTablerIcon";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import {
  companyAnalysisForEditing, companyAnalysisForPresentation, companyAnalysisHasContent, companyAnalysisReviewReady,
  companyAreaStatuses, sameCompanyData, validCompanyAnalysis, type AreaStatus, type CompanyAnalysis,
  type CompanyAnalysisDraft, type CompanyAnalysisReview, type CompanyArea,
} from "@/lib/planning/companyAnalysis";
import { emptyCompanyText } from "@/lib/planning/companyAnalysisRichText";
import CompanyAnalysisRichEditor from "./CompanyAnalysisRichEditor";
import CompanyAnalysis0201Presentation from "./CompanyAnalysis0201Presentation";
import styles from "./CompanyAnalysis0201.module.css";

type Props = {
  icon?: RotevoIconName;
  value?: CompanyAnalysis | null;
  published?: boolean;
  preview: boolean;
  onSave?: (value: CompanyAnalysisDraft) => Promise<void>;
  onPublish?: () => Promise<void>;
};

const statuses: Record<CompanyAnalysisReview, string> = { draft: "Rascunho", review: "Em revisão", approved: "Aprovada" };

function downloadOriginal(value: Record<string, unknown>) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "analise-da-empresa-versao-anterior.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CompanyAnalysis0201({ icon = "refresh", value, published = false, preview, onSave, onPublish }: Props) {
  const [draft, setDraft] = useState(() => companyAnalysisForEditing(value));
  const [baseline, setBaseline] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error?: boolean } | null>(null);
  const lock = useRef(false);
  const pending = !sameCompanyData(draft, baseline);
  const needsFirstSave = !!value && !("formatVersion" in value && value.formatVersion === 3 && "reviewStatus" in value);
  useUnsavedChanges(!!onSave && pending);

  function update(change: Partial<CompanyAnalysisDraft>) {
    setDraft(previous => ({ ...previous, ...change, reviewStatus: "draft" }));
  }

  function changeArea(id: string, change: Partial<CompanyArea>) {
    update({ areas: draft.areas.map(area => area.id === id ? { ...area, ...change } : area) });
  }

  function moveArea(index: number, offset: number) {
    const areas = [...draft.areas];
    const [area] = areas.splice(index, 1);
    areas.splice(index + offset, 0, area);
    update({ areas });
  }

  async function perform(action: () => Promise<void>, message: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice({ message });
    } catch (cause) {
      setNotice({ error: true, message: cause instanceof Error ? cause.message : "Não foi possível concluir. Tente novamente." });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function persist(reviewStatus: CompanyAnalysisReview, message: string) {
    if (!onSave) return;
    const next = { ...draft, reviewStatus };
    if (!validCompanyAnalysis(next)) {
      setNotice({ error: true, message: "Confira o tamanho e os campos da análise antes de salvar." });
      return;
    }
    void perform(async () => {
      await onSave(next);
      setBaseline(next);
      setDraft(next);
    }, message);
  }

  const visible = onSave ? draft : companyAnalysisForPresentation(value);
  const ready = companyAnalysisReviewReady(draft);
  return <div className={styles.root}>
    <header className={styles.intro}>
      <h2 className={styles.pageTitle}><RotevoTablerIcon name={icon} size={26} stroke={1.8} /><span>Análise da Empresa</span></h2>
      <p>Compreenda a realidade atual do negócio e os fatores que influenciam seu funcionamento.</p>
    </header>
    {onSave && <div className={styles.editorial}>
      <div>
        <strong>{statuses[draft.reviewStatus]}</strong>
        {pending && <p>Alterações não salvas.</p>}
        {published && <p>Existe uma versão disponibilizada ao cliente.</p>}
      </div>
      {!preview && <div className={styles.actions}>
        <button type="button" className={styles.primaryButton} disabled={busy || (!pending && !needsFirstSave)} onClick={() => persist("draft", "Rascunho salvo.")}>Salvar rascunho</button>
        {draft.reviewStatus === "draft" && <button type="button" disabled={busy || pending || !ready || !value || needsFirstSave} onClick={() => persist("review", "Análise enviada para revisão.")}>Enviar para revisão</button>}
        {draft.reviewStatus === "review" && <button type="button" disabled={busy || pending || !ready} onClick={() => persist("approved", "Análise aprovada.")}>Aprovar análise</button>}
        {draft.reviewStatus !== "draft" && <button type="button" disabled={busy || pending} onClick={() => persist("draft", "Rascunho reaberto.")}>Reabrir rascunho</button>}
        {onPublish && draft.reviewStatus === "approved" && <button type="button" disabled={busy || pending || !ready} onClick={() => {
          if (window.confirm("Disponibilizar a versão aprovada da Análise da Empresa?")) void perform(onPublish, "Página disponibilizada conforme o acesso configurado para o planejamento.");
        }}>Disponibilizar página</button>}
      </div>}
    </div>}
    {notice && <p className={styles.notice} role={notice.error ? "alert" : "status"}>{notice.message}</p>}
    <div className={styles.overview}>
      <h3>Visão geral da empresa</h3>
      {preview ? <>
        <CompanyAnalysis0201Presentation value={visible} />
        {!companyAnalysisHasContent(visible) && <p className={styles.hint}>A análise ainda não foi preenchida.</p>}
      </> : <div className={styles.fields} inert={busy}>
        <section className={styles.block} aria-label="Sobre a empresa">
          <CompanyAnalysisRichEditor label="Sobre a empresa" value={draft.about} onChange={about => update({ about })} />
        </section>
        <section className={styles.block} aria-label="Áreas de atuação">
          <div className={styles.blockHeader}>
            <h4>Áreas de atuação</h4>
            <button type="button" disabled={draft.areas.length >= 500} onClick={() => update({ areas: [...draft.areas, { id: crypto.randomUUID(), name: "", description: emptyCompanyText(), status: "" }] })}>Adicionar área</button>
          </div>
          {draft.areas.map((area, index) => <fieldset className={styles.areaFields} key={area.id}>
            <legend>{area.name.trim() || `Área ${index + 1}`}</legend>
            <div className={styles.areaMetadata}>
              <label className={styles.field}>Nome da área<input value={area.name} maxLength={160} onChange={event => changeArea(area.id, { name: event.target.value })} /></label>
              <label className={styles.field}>Situação atual<select value={area.status} onChange={event => changeArea(area.id, { status: event.target.value as AreaStatus })}>
                {Object.entries(companyAreaStatuses).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
              </select></label>
            </div>
            <CompanyAnalysisRichEditor label="Descrição da área" value={area.description} onChange={description => changeArea(area.id, { description })} />
            <div className={styles.actions}>
              <button type="button" aria-label={`Subir área ${index + 1}`} disabled={index === 0} onClick={() => moveArea(index, -1)}>Subir</button>
              <button type="button" aria-label={`Descer área ${index + 1}`} disabled={index + 1 === draft.areas.length} onClick={() => moveArea(index, 1)}>Descer</button>
              <button type="button" aria-label={`Excluir área ${index + 1}`} onClick={() => {
                if (window.confirm("Excluir esta área do rascunho?")) update({ areas: draft.areas.filter(item => item.id !== area.id) });
              }}>Excluir</button>
            </div>
          </fieldset>)}
          {!draft.areas.length && <p className={styles.hint}>Nenhuma área cadastrada.</p>}
          {!ready && draft.areas.some(area => !area.name.trim()) && <p className={styles.hint}>Preencha o nome das áreas com descrição antes de enviar para revisão.</p>}
        </section>
        <section className={styles.block} aria-label="Contexto empresarial atual">
          <CompanyAnalysisRichEditor label="Contexto empresarial atual" value={draft.context} onChange={context => update({ context })} />
        </section>
        <section className={styles.block} aria-label="Análise geral da empresa">
          <CompanyAnalysisRichEditor label="Análise geral da empresa" value={draft.conclusion} onChange={conclusion => update({ conclusion })} />
        </section>
      </div>}
    </div>
    {!preview && draft.legacySnapshot && <div className={styles.archive}>
      <button type="button" onClick={() => { if (draft.legacySnapshot) downloadOriginal(draft.legacySnapshot); }}>Baixar dados da versão anterior</button>
    </div>}
  </div>;
}
