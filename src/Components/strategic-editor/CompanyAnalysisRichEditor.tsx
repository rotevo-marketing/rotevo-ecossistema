"use client";

import { useId, useState, type FormEvent } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { companyLink, normalizeCompanyText, type CompanyRichNode } from "@/lib/planning/companyAnalysisRichText";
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

export default function CompanyAnalysisRichEditor({ label, value, onChange }: {
  label: string;
  value: CompanyRichNode;
  onChange: (value: CompanyRichNode) => void;
}) {
  const labelId = useId();
  const [linkInput, setLinkInput] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const editor = useEditor({
    extensions,
    content: value,
    immediatelyRender: false,
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-labelledby": labelId } },
    onUpdate: ({ editor }) => {
      const doc = normalizeCompanyText(editor.getJSON());
      if (doc) onChange(doc);
    },
  });
  const active = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive("bold"), italic: editor?.isActive("italic"), underline: editor?.isActive("underline"),
    bulletList: editor?.isActive("bulletList"), orderedList: editor?.isActive("orderedList"), link: editor?.isActive("link"),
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

  return <div className={styles.richField}>
    <span id={labelId} className={styles.fieldLabel}>{label}</span>
    <div className={styles.editor}>
      <div className={styles.toolbar} role="group" aria-label={`Formatação de ${label}`}>
        <button type="button" title="Negrito" aria-label="Negrito" aria-pressed={!!active?.bold} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleBold().run()}><b>B</b></button>
        <button type="button" title="Itálico" aria-label="Itálico" aria-pressed={!!active?.italic} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleItalic().run()}><i>I</i></button>
        <button type="button" title="Sublinhado" aria-label="Sublinhado" aria-pressed={!!active?.underline} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleUnderline().run()}><u>U</u></button>
        <button type="button" title="Lista com marcadores" aria-label="Lista com marcadores" aria-pressed={!!active?.bulletList} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleBulletList().run()}>• Lista</button>
        <button type="button" title="Lista numerada" aria-label="Lista numerada" aria-pressed={!!active?.orderedList} onMouseDown={e => e.preventDefault()} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>1. Lista</button>
        <button type="button" aria-label="Inserir ou editar link" aria-expanded={linkInput !== null} onMouseDown={e => e.preventDefault()} onClick={() => { setLinkError(false); setLinkInput(linkInput === null ? editor?.getAttributes("link").href ?? "" : null); }}>Link</button>
        <button type="button" disabled={!active?.link} onMouseDown={e => e.preventDefault()} onClick={() => { setLinkInput(null); editor?.chain().focus().extendMarkRange("link").unsetLink().run(); }}>Remover link</button>
        <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setLinkInput(null); editor?.chain().focus().clearNodes().unsetAllMarks().run(); }}>Limpar formatação</button>
      </div>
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
