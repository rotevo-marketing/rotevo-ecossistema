import { Fragment, type ReactNode } from "react";
import { RotevoTablerIcon } from "@/Components/RotevoTablerIcon";
import { companyLink, hasCompanyText, type CompanyRichNode } from "@/lib/planning/companyAnalysisRichText";
import type { CompanyAnalysisContent } from "@/lib/planning/companyAnalysis";
import styles from "./CompanyAnalysis0201.module.css";

const blockTags = { paragraph: "p", bulletList: "ul", orderedList: "ol", listItem: "li" } as const;

function renderText(node: CompanyRichNode): ReactNode {
  if (node.type === "text") {
    return node.marks?.reduce<ReactNode>((content, mark) => {
      if (mark.type === "bold") return <strong>{content}</strong>;
      if (mark.type === "italic") return <em>{content}</em>;
      if (mark.type === "underline") return <u>{content}</u>;
      if (mark.type === "strike") return <s>{content}</s>;
      const href = "attrs" in mark && companyLink(mark.attrs.href);
      return href ? <a href={href} target="_blank" rel="noopener noreferrer">{content}</a> : content;
    }, node.text) ?? node.text;
  }
  if (node.type === "hardBreak") return <br />;
  const content = node.content?.map((child, index) => <Fragment key={index}>{renderText(child)}</Fragment>);
  if (node.type === "doc") return content;
  const Tag = node.type === "heading" ? (node.attrs?.level === 3 ? "h5" : "h4") : blockTags[node.type];
  return <Tag style={node.attrs?.textAlign ? { textAlign: node.attrs.textAlign } : undefined} {...(Tag === "ol" && { start: node.attrs?.start })}>{content}</Tag>;
}

export function RichText({ value }: { value: CompanyRichNode }) {
  return <div className={styles.richText}>{renderText(value)}</div>;
}

export default function CompanyAnalysis0201Presentation({ value }: { value: CompanyAnalysisContent }) {
  const areas = value.areas.filter(area => area.name.trim());
  return <>
    {hasCompanyText(value.about) && <section className={styles.narrative} aria-label="Sobre a empresa">
      <h4>Sobre a empresa</h4><RichText value={value.about} />
    </section>}
    {areas.length > 0 && <section className={styles.narrative} aria-label="Áreas de atuação">
      <h4>Áreas de atuação</h4>
      <div className={styles.areaGrid}>
        {areas.map(area => <article className={styles.areaCard} key={area.id}>
          <h5><RotevoTablerIcon name="layers" size={20} stroke={1.8} /><span>{area.name}</span></h5>
          {hasCompanyText(area.description) && <RichText value={area.description} />}
        </article>)}
      </div>
    </section>}
    {hasCompanyText(value.context) && <section className={styles.narrative} aria-label="Contexto empresarial atual">
      <h4>Contexto empresarial atual</h4><RichText value={value.context} />
    </section>}
    {hasCompanyText(value.conclusion) && <section className={`${styles.narrative} ${styles.conclusion}`} aria-label="Análise geral da empresa">
      <h4>Análise geral da empresa</h4><RichText value={value.conclusion} />
    </section>}
  </>;
}
