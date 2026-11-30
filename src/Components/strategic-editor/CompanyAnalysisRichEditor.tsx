"use client";

import { useId, useState, type FormEvent } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { companyLink, normalizeCompanyText, textAlignments, type CompanyRichNode, type TextAlignment } from "@/lib/planning/companyAnalysisRichText";
import { RotevoTablerIcon, type RotevoContentIconName, type RotevoIconName } from "@/Components/RotevoTablerIcon";
import styles from "./CompanyAnalysis0201.module.css";

const ContentLimits = Extension.create({
  name: "companyAnalysisContentLimits",
  addProseMirrorPlugins() {
    return [new Plugin({ filterTransaction: transaction => !transaction.docChanged || !!normalizeCompanyText(transaction.doc.toJSON()) })];
  },
});

const extensions = [StarterKit.configure({
  heading: false,
  code: false,
  codeBlock: false,
  blockquote: false,
  horizontalRule: false,
  strike: false,
  link: {
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    isAllowedUri: value => !!companyLink(value),
  },
}), ContentLimits];

const alignment = Extension.create({
  name: "rotevoTextAlignment",
  addGlobalAttributes() {
    return [{ types: ["paragraph", "heading"], attributes: {
      textAlign: {
        default: null,
        parseHTML: (element: HTMLElement) => textAlignments.find(value => value === (element.style.textAlign || element.getAttribute("align"))) ?? null,
        renderHTML: (attrs: Record<string, unknown>) => textAlignments.some(value => value === attrs.textAlign) ? { style: `text-align: ${attrs.textAlign}` } : {},
      },
    } }];
  },
});

const advancedExtensions = [StarterKit.configure({
  heading: { levels: [2, 3] }, code: false, codeBlock: false, blockquote: false, horizontalRule: false,
  link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: value => !!companyLink(value) },
}), alignment, Extension.create({
  name: "rotevoRichTextLimits",
  addProseMirrorPlugins() {
    return [new Plugin({ filterTransaction: transaction => !transaction.docChanged || !!normalizeCompanyText(transaction.doc.toJSON(), true) })];
  },
})];

function normalizePastedHeadings(html: string) {
  const document = new DOMParser().parseFromString(html, "text/html");
  for (const source of document.body.querySelectorAll("h1, h4, h5, h6")) {
    const target = document.createElement(source.tagName === "H1" ? "h2" : "h3");
    target.style.textAlign = source instanceof HTMLElement ? source.style.textAlign : "";
    target.append(...source.childNodes);
    source.replaceWith(target);
  }
  return document.body.innerHTML;
}

export default function CompanyAnalysisRichEditor({ label, value, onChange, advanced = false }: {
  label: string;
  value: CompanyRichNode;
  onChange: (value: CompanyRichNode) => void;
  advanced?: boolean;
}) {
  const labelId = useId();
  const [linkInput, setLinkInput] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const editor = useEditor({
    extensions: advanced ? advancedExtensions : extensions,
    content: value,
    immediatelyRender: false,
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-labelledby": labelId },
      ...(advanced && { transformPastedHTML: normalizePastedHeadings }) },
    onUpdate: ({ editor }) => {
      const doc = normalizeCompanyText(editor.getJSON(), advanced);
      if (doc) onChange(doc);
    },
  });
  const active = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive("bold"), italic: editor?.isActive("italic"), underline: editor?.isActive("underline"),
    bulletList: editor?.isActive("bulletList"), orderedList: editor?.isActive("orderedList"), link: editor?.isActive("link"),
    strike: editor?.isActive("strike"), heading: editor?.isActive("heading", { level: 2 }) ? "2" : editor?.isActive("heading", { level: 3 }) ? "3" : "p",
    alignment: textAlignments.find(textAlign => editor?.isActive({ textAlign })) ?? "left",
    undo: editor?.can().undo(), redo: editor?.can().redo(),
  }) });

  function applyLink(event: FormEvent) {
    event.preventDefault();
    if (!editor || linkInput === null) return;
    const href = companyLink(linkInput.trim());
    if (!href) { setLinkError(true); return; }
    const chain = editor.chain().focus();
    if (editor.isActive("link")) chain.extendMarkRange("link").setLink({ href }).run();
    else if (editor.state.selection.empty) chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    else chain.setLink({ href }).run();
    setLinkInput(null);
  }

  function align(textAlign: TextAlignment) {
    if (!editor) return;
    const node = editor.isActive("heading") ? "heading" : "paragraph";
    editor.chain().focus().updateAttributes(node, { textAlign }).run();
  }

  const action = (label: string, icon: RotevoIconName | RotevoContentIconName, run: () => unknown, pressed?: boolean, disabled?: boolean) =>
    <button key={label} type="button" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled}
      onMouseDown={event => event.preventDefault()} onClick={run}><RotevoTablerIcon name={icon} size={17} stroke={1.8} /></button>;

  return <div className={styles.richField}>
    <span id={labelId} className={styles.fieldLabel}>{label}</span>
    <div className={styles.editor}>
      {advanced ? <div className={styles.toolbar} role="group" aria-label={`Formatação de ${label}`}>
        <select aria-label="Estilo de parágrafo" title="Estilo de parágrafo" value={active?.heading ?? "p"} onChange={event => {
          const style = event.target.value;
          if (style === "p") editor?.chain().focus().setParagraph().run();
          else editor?.chain().focus().setHeading({ level: style === "2" ? 2 : 3 }).run();
        }}><option value="p">Parágrafo</option><option value="2">Subtítulo</option><option value="3">Subtítulo secundário</option></select>
        {action("Negrito", "bold", () => editor?.chain().focus().toggleBold().run(), !!active?.bold)}
        {action("Itálico", "italic", () => editor?.chain().focus().toggleItalic().run(), !!active?.italic)}
        {action("Sublinhado", "underline", () => editor?.chain().focus().toggleUnderline().run(), !!active?.underline)}
        {action("Tachado", "strikethrough", () => editor?.chain().focus().toggleStrike().run(), !!active?.strike)}
        {action("Alinhar à esquerda", "align-left", () => align("left"), active?.alignment === "left")}
        {action("Centralizar", "align-center", () => align("center"), active?.alignment === "center")}
        {action("Alinhar à direita", "align-right", () => align("right"), active?.alignment === "right")}
        {action("Justificar", "align-justify", () => align("justify"), active?.alignment === "justify")}
        {action("Lista com marcadores", "list", () => editor?.chain().focus().toggleBulletList().run(), !!active?.bulletList)}
        {action("Lista numerada", "list-numbers", () => editor?.chain().focus().toggleOrderedList().run(), !!active?.orderedList)}
        {action("Inserir ou editar link", "link", () => { setLinkError(false); setLinkInput(linkInput === null ? editor?.getAttributes("link").href ?? "" : null); }, linkInput !== null)}
        {action("Remover link", "unlink", () => { setLinkInput(null); editor?.chain().focus().extendMarkRange("link").unsetLink().run(); }, undefined, !active?.link)}
        {action("Desfazer", "arrow-back-up", () => editor?.chain().focus().undo().run(), undefined, !active?.undo)}
        {action("Refazer", "arrow-forward-up", () => editor?.chain().focus().redo().run(), undefined, !active?.redo)}
        {action("Limpar formatação", "clear-formatting", () => {
          setLinkInput(null); editor?.chain().focus().clearNodes().resetAttributes("paragraph", "textAlign").unsetAllMarks().run();
        })}
      </div> : <div className={styles.toolbar} role="group" aria-label={`Formatação de ${label}`}>
        <button type="button" title="Negrito" aria-label="Negrito" aria-pressed={!!active?.bold} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleBold().run()}><b>B</b></button>
        <button type="button" title="Itálico" aria-label="Itálico" aria-pressed={!!active?.italic} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleItalic().run()}><i>I</i></button>
        <button type="button" title="Sublinhado" aria-label="Sublinhado" aria-pressed={!!active?.underline} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleUnderline().run()}><u>U</u></button>
        <button type="button" title="Lista com marcadores" aria-label="Lista com marcadores" aria-pressed={!!active?.bulletList} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleBulletList().run()}>• Lista</button>
        <button type="button" title="Lista numerada" aria-label="Lista numerada" aria-pressed={!!active?.orderedList} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>1. Lista</button>
        <button type="button" aria-label="Inserir ou editar link" aria-expanded={linkInput !== null} onMouseDown={e => e.preventDefault()} onClick={() => { setLinkError(false); setLinkInput(linkInput === null ? editor?.getAttributes("link").href ?? "" : null); }}>Link</button>
        <button type="button" disabled={!active?.link} onMouseDown={e => e.preventDefault()} onClick={() => { setLinkInput(null); editor?.chain().focus().extendMarkRange("link").unsetLink().run(); }}>Remover link</button>
        <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setLinkInput(null); editor?.chain().focus().clearNodes().unsetAllMarks().run(); }}>Limpar formatação</button>
      </div>}
      {linkInput !== null && <form className={styles.linkForm} onSubmit={applyLink} noValidate>
        <label className={styles.field}>Endereço do link<input autoFocus type="url" value={linkInput} maxLength={2048} aria-invalid={linkError} placeholder="https://" onChange={event => { setLinkInput(event.target.value); setLinkError(false); }} /></label>
        <button type="submit">Aplicar link</button>
        <button type="button" onClick={() => { setLinkInput(null); editor?.commands.focus(); }}>Cancelar</button>
        {linkError && <p role="alert">Informe um endereço HTTPS válido, sem credenciais.</p>}
      </form>}
      <EditorContent editor={editor} className={styles.editorContent} />
    </div>
  </div>;
}
