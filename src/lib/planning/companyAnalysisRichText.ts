export type CompanyMark =
  | { type: "bold" | "italic" | "underline" | "strike" }
  | { type: "link"; attrs: { href: string } };

export const textAlignments = ["left", "center", "right", "justify"] as const;
export type TextAlignment = typeof textAlignments[number];
export type CompanyRichNode = {
  type: "doc" | "paragraph" | "heading" | "text" | "hardBreak" | "bulletList" | "orderedList" | "listItem";
  content?: CompanyRichNode[];
  text?: string;
  marks?: CompanyMark[];
  attrs?: { start?: number; level?: number; textAlign?: TextAlignment };
};

const children: Record<string, readonly string[]> = {
  doc: ["paragraph", "bulletList", "orderedList"],
  paragraph: ["text", "hardBreak"],
  heading: ["text", "hardBreak"],
  bulletList: ["listItem"],
  orderedList: ["listItem"],
  listItem: ["paragraph", "bulletList", "orderedList"],
};

export function emptyCompanyText(): CompanyRichNode {
  return { type: "doc", content: [{ type: "paragraph" }] };
}

export function companyLink(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || !/^https:\/\//i.test(value) || /[\s\u0000-\u001f\u007f\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function companyRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function readMark(value: unknown, advanced: boolean): CompanyMark | null {
  if (!companyRecord(value)) return null;
  const { type } = value;
  if (type === "bold" || type === "italic" || type === "underline" || (advanced && type === "strike")) return { type };
  if (type !== "link" || !companyRecord(value.attrs)) return null;
  const href = companyLink(value.attrs.href);
  return href ? { type, attrs: { href } } : null;
}

// Allowlisted ProseMirror JSON. Render as React nodes so stored content never becomes executable markup.
export function normalizeCompanyText(value: unknown, advanced = false): CompanyRichNode | null {
  let nodes = 0;
  let textLength = 0;
  function read(node: unknown, allowed: readonly string[], depth: number): CompanyRichNode | null {
    if (depth > 14 || ++nodes > 2500 || !companyRecord(node) || typeof node.type !== "string" || !allowed.includes(node.type)) return null;
    const type = node.type as CompanyRichNode["type"];
    if (type === "text") {
      if (typeof node.text !== "string" || !node.text || node.text.includes("\0") || (textLength += node.text.length) > 48000) return null;
      if (node.marks !== undefined && (!Array.isArray(node.marks) || node.marks.length > (advanced ? 5 : 4))) return null;
      const marks = (Array.isArray(node.marks) ? node.marks : []).map(mark => readMark(mark, advanced));
      if (marks.some(mark => !mark) || new Set(marks.map(mark => mark?.type)).size !== marks.length) return null;
      return { type, text: node.text, ...(marks.length && { marks: marks as CompanyMark[] }) };
    }
    if (type === "hardBreak") return { type };
    if (node.content !== undefined && !Array.isArray(node.content)) return null;
    const raw = Array.isArray(node.content) ? node.content : [];
    const content: CompanyRichNode[] = [];
    const allowedChildren = advanced && (type === "doc" || type === "listItem") ? [...children[type], "heading"] : children[type];
    for (const child of raw) {
      const parsed = read(child, allowedChildren, depth + 1);
      if (!parsed) return null;
      content.push(parsed);
    }
    if (type === "doc" && !content.length) return emptyCompanyText();
    if ((type === "bulletList" || type === "orderedList") && !content.length) return null;
    if (type === "listItem" && content[0]?.type !== "paragraph") return null;
    if (type === "orderedList") {
      const start = companyRecord(node.attrs) ? node.attrs.start ?? 1 : 1;
      if (typeof start !== "number" || !Number.isInteger(start) || start < 1 || start > 1000000) return null;
      return { type, attrs: { start }, content };
    }
    if (advanced && (type === "paragraph" || type === "heading")) {
      const input = companyRecord(node.attrs) ? node.attrs : {};
      const textAlign = textAlignments.find(value => value === input.textAlign);
      const level = type === "heading" ? (input.level === 3 ? 3 : 2) : undefined;
      return { type, ...(content.length && { content }), ...((level || textAlign) && { attrs: { ...(level && { level }), ...(textAlign && { textAlign }) } }) };
    }
    return { type, ...(content.length && { content }) };
  }
  return read(value, ["doc"], 0);
}

export function hasCompanyText(node: CompanyRichNode): boolean {
  return Boolean(node.text?.trim() || node.content?.some(hasCompanyText));
}

export function companyTextFromPlain(text: string): CompanyRichNode {
  return {
    type: "doc",
    content: text.split(/\r?\n/).map(line => line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" }),
  };
}
