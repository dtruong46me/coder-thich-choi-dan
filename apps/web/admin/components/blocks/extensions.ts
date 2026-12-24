import { InputRule, Mark, markInputRule, mergeAttributes, Node, ReactNodeViewRenderer, type AnyExtension, type NodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { Blockquote } from "@tiptap/extension-blockquote";
import { Code } from "@tiptap/extension-code";
import { CodeBlock } from "@tiptap/extension-code-block";
import { ListItem, TaskItem, TaskList } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Placeholder, Selection } from "@tiptap/extensions";
import type { ComponentType } from "react";
import type { ImageFields } from "@ctcd/core/image-markdown";
import { canHaveRuby } from "@ctcd/core/inline";
import { rubyParts } from "@ctcd/ui/Inline";
import { CalloutView, CodeView, ColumnsView, DetailsView, DiagramView, EmbedView, FigureView, PanelEditView, TabsView } from "./views";

/** The list of a <select> is part of the page when we style it: its clicks and keys are not for the editor. */
const renderer = (view: ComponentType<ReactNodeViewProps<HTMLElement>>): NodeViewRenderer => (props) => {
  const nodeView = ReactNodeViewRenderer(view)(props);
  const stop = nodeView.stopEvent?.bind(nodeView);
  nodeView.stopEvent = (event) => (event.target instanceof Element && !!event.target.closest("select")) || !!stop?.(event);
  return nodeView;
};

// The document shape mirrors packages/core/src/editor-doc.ts. Content rules allow only what
// that file can write as Markdown, so nothing typed here can be lost on save.

const LISTS = "paragraph (bulletList | orderedList | taskList)*";

/** An attribute kept as data-* so copy and paste between posts keeps the block. */
const attribute = (name: string, fallback: unknown) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => {
    const raw = el.getAttribute(`data-${name}`);
    if (raw === null) return fallback;
    if (typeof fallback === "string") return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  renderHTML: (attrs: Record<string, unknown>) => ({ [`data-${name}`]: typeof fallback === "string" ? attrs[name] : JSON.stringify(attrs[name]) }),
});

function block(name: string, options: { content?: string; group?: string; attrs?: Record<string, unknown>; view?: ComponentType<ReactNodeViewProps<HTMLElement>> }) {
  const { content, group = "block", attrs = {}, view } = options;
  return Node.create({
    name,
    group,
    content,
    atom: !content,
    selectable: true,
    isolating: !!content,
    defining: !!content,
    addAttributes: () => Object.fromEntries(Object.entries(attrs).map(([key, fallback]) => [key, attribute(key, fallback)])),
    parseHTML: () => [{ tag: `div[data-block="${name}"]` }],
    renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-block": name }), ...(content ? [0] : [])] as never,
    ...(view ? { addNodeView: () => renderer(view) } : {}),
  });
}

const colorMark = (name: string, tag: string, prefix: string, fallback: string) =>
  Mark.create({
    name,
    inclusive: false, // text typed after it is plain again
    keepOnSplit: false,
    addAttributes: () => ({ color: attribute("color", fallback) }),
    parseHTML: () => [{ tag: `${tag}[data-mark="${name}"]` }],
    renderHTML: ({ HTMLAttributes, mark }) => [tag, mergeAttributes(HTMLAttributes, { "data-mark": name, class: `${prefix} ${prefix}--${mark.attrs.color}` }), 0],
  });

const Ruby = Node.create({
  name: "ruby",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ base: attribute("base", ""), reading: attribute("reading", "") }),
  parseHTML: () => [{ tag: "ruby[data-base]" }],
  renderText: ({ node }) => node.attrs.base,
  renderHTML: ({ HTMLAttributes, node }) => [
    "ruby",
    mergeAttributes(HTMLAttributes, { lang: "ja" }),
    ...rubyParts(node.attrs.base, node.attrs.reading).flatMap(([base, over]) => [["span", base], ["rt", over]]),
  ] as never,
  addInputRules() {
    return [
      new InputRule({
        find: /\{([^{}|]+)\|([^{}]+)\}$/,
        handler: ({ state, range, match }) => {
          if (!canHaveRuby(match[1])) return null;
          const marks = state.doc.resolve(range.from).marks();
          state.tr.replaceWith(range.from, range.to, this.type.create({ base: match[1], reading: match[2] }, null, marks));
        },
      }),
    ];
  },
});

export const buildExtensions = (onEditImage: (pos: number, image: ImageFields) => void): AnyExtension[] => [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    code: false,
    codeBlock: false,
    blockquote: false,
    listItem: false,
    link: { openOnClick: false, autolink: false, HTMLAttributes: { rel: null, target: null } },
    dropcursor: { color: "var(--ac)", width: 3 },
  }),
  Code.extend({ excludes: "" }), // code can also be bold, a link or coloured
  Blockquote.extend({ content: "paragraph+" }),
  ListItem.extend({ content: LISTS }),
  CodeBlock.extend({
    addAttributes() {
      return { ...this.parent?.(), file: attribute("file", ""), highlight: attribute("highlight", "") };
    },
    addNodeView: () => renderer(CodeView),
  }).configure({ defaultLanguage: "text", enableTabIndentation: true, tabSize: 2 }),
  colorMark("textColor", "span", "tx", "red"),
  colorMark("highlight", "mark", "hl", "yellow").extend({
    addInputRules() {
      return [markInputRule({ find: /(?:^|\s)(==(?![\s=])([^=]+)==)$/, type: this.type, getAttributes: { color: "yellow" } })];
    },
    addKeyboardShortcuts() {
      return { "Mod-Shift-h": () => this.editor.commands.toggleMark("highlight", { color: "yellow" }) };
    },
  }),
  Ruby,
  TaskList,
  TaskItem.extend({ content: LISTS }).configure({ nested: true }),
  Table.configure({ resizable: false, renderWrapper: true }),
  TableRow,
  TableHeader.extend({ content: "paragraph" }),
  TableCell.extend({ content: "paragraph" }),
  block("callout", { content: "paragraph+", attrs: { tone: "note", title: "Note" }, view: CalloutView }),
  block("details", { content: "block+", attrs: { title: "" }, view: DetailsView }),
  block("tabs", { content: "tab+", view: TabsView }),
  block("tab", { content: "block+", group: "", attrs: { title: "" } }),
  block("columns", { content: "column{2,}", view: ColumnsView }),
  block("column", { content: "block+", group: "" }),
  block("panel", { attrs: { variant: "steps", caption: "", groups: [] }, view: PanelEditView }),
  block("diagram", { attrs: { format: "mermaid", source: "" }, view: DiagramView }),
  block("embed", { attrs: { url: "", title: "" }, view: EmbedView }),
  block("figure", { attrs: { src: "", alt: "", caption: "", width: null, align: null }, view: FigureView }).extend({
    addOptions: () => ({ onEdit: onEditImage }),
    parseHTML: () => [
      { tag: 'div[data-block="figure"]' },
      // Pictures pasted from other pages: only addresses the site can show.
      { tag: "img[src]", getAttrs: (el: HTMLElement) => /^https:\/\//.test(el.getAttribute("src") ?? "") && { src: el.getAttribute("src"), alt: el.getAttribute("alt") ?? "" } },
    ],
  }),
  Selection.configure({ className: "bk-selection" }),
  Placeholder.configure({
    includeChildren: true,
    placeholder: ({ node }) => (node.type.name === "heading" ? "Heading" : node.type.name === "paragraph" ? "Type / to insert a block or paste a link to embed content" : ""),
  }),
];
