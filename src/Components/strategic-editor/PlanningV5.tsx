"use client";

import { useState, type ReactNode } from "react";
import CompanyAnalysis0201 from "./CompanyAnalysis0201";
import BusinessModel0202 from "./BusinessModel0202";
import type {BusinessModelDraft, BusinessModelSnapshot} from "@/lib/planning/businessModel";
import type {CompanyAnalysis} from "@/lib/planning/companyAnalysis";
import ProjectTimeline, { type ExecutionItem } from "@/Components/cliente/ProjectTimeline";
import { RotevoTablerIcon } from "@/Components/RotevoTablerIcon";
import { planningV5Stages, V5_TIMELINE_PAGE } from "@/lib/planning/v5";
import { confirmDiscardChanges } from "@/hooks/useUnsavedChanges";
import styles from "./PlanningV5.module.css";

export type PlanningV5Timeline = {
  executionTimeline?: ExecutionItem[];
};

type Props = {
  project: { id: string; title: string };
  timeline?: PlanningV5Timeline | null;
  companyAnalysis?: CompanyAnalysis | null;
  publishedCompanyAnalysis?:CompanyAnalysis | null;
  onPublishCompanyAnalysis?:()=>Promise<void>;
  onSaveCompanyAnalysis?: (value:CompanyAnalysis)=>Promise<void>;
  businessModel?: BusinessModelDraft | null;
  publishedBusinessModel?: BusinessModelSnapshot | null;
  onSaveBusinessModel?: (value:BusinessModelDraft)=>Promise<void>;
  onPublishBusinessModel?: ()=>Promise<void>;
  editingTimeline?: ReactNode;
  preview?: boolean;
  onPreviewChange?: (value: boolean) => void;
  showModeSwitcher?: boolean;
  presentation?: boolean;
};


export default function PlanningV5({
  project, timeline, editingTimeline, companyAnalysis, publishedCompanyAnalysis, onSaveCompanyAnalysis, onPublishCompanyAnalysis, preview = true, onPreviewChange, showModeSwitcher = true, presentation = false,
  businessModel, publishedBusinessModel, onSaveBusinessModel, onPublishBusinessModel,
}: Props) {
  const [editNavigationOpen, setEditNavigationOpen] = useState(true);
  const [presentationNavigationOpen, setPresentationNavigationOpen] = useState(false);
  const navigationOpen = presentation ? presentationNavigationOpen : editNavigationOpen;
  const toggleNavigation = presentation ? setPresentationNavigationOpen : setEditNavigationOpen;
  const [selection, setSelection] = useState<string>("02.01");
  const [expanded, setExpanded] = useState<string | null>(selection.slice(0, 2));
  const stages = planningV5Stages;
  const expandedStage = expanded;
  const stage = stages.find(item => item.pages.some(page => page.code === selection));
  const page = stage?.pages.find(item => item.code === selection);
  const activeTimeline = page?.code === V5_TIMELINE_PAGE;
  const showCompanyAnalysis = page?.code === "02.01" && (!!onPreviewChange || !!companyAnalysis);
  const showBusinessModel = page?.code === "02.02" && (!!onSaveBusinessModel || !!publishedBusinessModel);

  return <section className={`rv-ui3 ${styles.workspace}`} aria-label="Planejamento Rotevo V5">
    {onPreviewChange && showModeSwitcher && <div className={styles.modes} role="group" aria-label="Modo do planejamento">
      <button type="button" aria-pressed={!preview} onClick={() => onPreviewChange(false)}>Editar</button>
      <button type="button" aria-pressed={preview} onClick={() => onPreviewChange(true)}>Visualizar</button>
    </div>}
    <div className={`${styles.columns} ${navigationOpen ? "" : styles.columnsCollapsed}`}>
      <nav className={onPreviewChange ? styles.navigation + " " + styles.adminNavigation : styles.navigation} aria-label="Etapas do planejamento">
        {onPreviewChange && <button className={styles.navigationToggle} type="button" aria-expanded={navigationOpen} onClick={() => toggleNavigation(open => !open)}>
          <RotevoTablerIcon name={navigationOpen?"chevron-left":"chevron-right"} size={17}/><span>Documentos</span>
        </button>}
        <div hidden={!navigationOpen}>
        {stages.map(item => <div className={styles.stage} key={item.code}>
          <button type="button" className={styles.stageButton} aria-expanded={expandedStage === item.code}
            onClick={() => setExpanded(expandedStage === item.code ? null : item.code)}>
            <span className={styles.stageLabel}><RotevoTablerIcon name={item.icon} size={18} stroke={1.9}/>{item.title}</span>
            <RotevoTablerIcon name={expandedStage === item.code ? "chevron-up" : "chevron-down"} size={16}/>
          </button>
          {expandedStage === item.code && <ul className={styles.pages}>
            {item.pages.map(candidate => <li key={candidate.code}>
              <button type="button" aria-current={candidate.code === selection ? "page" : undefined}
                onClick={() => {
                  if (selection === "02.01" && candidate.code !== selection && onSaveCompanyAnalysis && !confirmDiscardChanges()) return;
                  if (selection === "02.02" && candidate.code !== selection && onSaveBusinessModel && !confirmDiscardChanges()) return;
                  setSelection(candidate.code);
                }}>
                <RotevoTablerIcon name={candidate.icon} size={17} stroke={1.8}/><span>{candidate.title}</span>
              </button>
            </li>)}
          </ul>}
        </div>)}
        </div>
      </nav>
      <div className={styles.panel}>
        {page && !showCompanyAnalysis && !showBusinessModel && <header className={styles.heading}>
          <p className={styles.headingLabel}>{stage && <RotevoTablerIcon name={stage.icon} size={15} stroke={1.8}/>} {stage?.title}</p>
          <h2 className={styles.pageTitle}><RotevoTablerIcon name={page.icon} size={26} stroke={1.8}/><span>{page.title}</span></h2>
        </header>}
        {showCompanyAnalysis
          ? <CompanyAnalysis0201 icon={page.icon} key={project.id+"-02.01"} value={companyAnalysis} published={!!publishedCompanyAnalysis} preview={preview} onSave={onSaveCompanyAnalysis} onPublish={onPublishCompanyAnalysis}/>
          : page?.code === "02.01" && <div className={styles.placeholder}>Página ainda não disponibilizada.</div>}
        {showBusinessModel && <BusinessModel0202 key={project.id+"-02.02"} value={businessModel} published={publishedBusinessModel}
          preview={preview} onSave={onSaveBusinessModel} onPublish={onPublishBusinessModel}/>}
        {editingTimeline && <div hidden={preview || !activeTimeline}>{editingTimeline}</div>}
        {activeTimeline && preview && timeline
          ? <ProjectTimeline projects={[{ ...project, data: timeline }]}/>
          : (page?.code !== "02.01" && !showBusinessModel && (!activeTimeline || preview || !editingTimeline)) && <div className={styles.placeholder}>
              {!page ? "Selecione uma página da apresentação."
                : preview ? "Página ainda não disponível." : "Área reservada para preenchimento."}
            </div>}
      </div>
    </div>
  </section>;
}
