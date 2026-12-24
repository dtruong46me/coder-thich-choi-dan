"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toDoc, toMarkdown, type DocNode } from "@ctcd/core/editor-doc";
import { embedFrame } from "@ctcd/core/embed";
import type { ImageFields } from "@ctcd/core/image-markdown";
import { parseMarkdown } from "@ctcd/core/markdown";
import { Icon } from "@ctcd/ui/Icon";
import { JapaneseFont } from "@/components/JapaneseFont";
import { BlockIcon, BlockMenu, TOUCH, type MenuKeys } from "./BlockMenu";
import { BLOCKS, type BlockItem } from "./catalog";
import { alignColumn, insertBlock, markdownSlice, moveBlock } from "./commands";
import { buildExtensions } from "./extensions";
import { FormatTools } from "./FormatTools";
import { Popover, type Anchor } from "./Popover";

type ImageAsk = (request: { file?: File; link?: string; existing?: ImageFields }, apply: (image: ImageFields) => void) => void;
type Current = { pos: number; top: number; empty: boolean };
type Open = { anchor: Anchor; from: number; to: number; query?: string };

const read = (markdown: string) => toDoc(parseMarkdown(markdown));
const write = (editor: Editor) => toMarkdown(editor.getJSON() as DocNode);
const figure = ({ url, alt, caption }: ImageFields): DocNode => ({ type: "figure", attrs: { src: url, alt, caption } }) // size and alignment keep their value when replacing;
const IMAGE_URL = /^https:\/\/\S+\.(?:png|jpe?g|webp|gif|avif)(?:[?#]\S*)?$/i;
const TURN = BLOCKS.filter((b) => b.turn);
const QUICK = ["image", "code", "bullet"].map((id) => BLOCKS.find((b) => b.id === id)!);

/** "/quote" typed at the start of a line or after a space. */
function slashAt(editor: Editor) {
  const { selection } = editor.state;
  const { $from } = selection;
  if (!selection.empty || $from.parent.type.name !== "paragraph") return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, "\n", "\ufffc");
  const match = /(?:^|\s)\/((?:[\p{L}\d][\p{L}\d &]{0,24})?)$/u.exec(before);
  return match && { query: match[1], from: $from.pos - match[1].length - 1, to: $from.pos };
}

/** Block editor for a post body. Markdown goes in and out; nothing else is stored. */
export default function BlockEditor({ value, onChange, onImage, disabled, tabs, header }: {
  value: string;
  onChange: (markdown: string) => void;
  onImage: ImageAsk;
  disabled: boolean;
  /** View switch shown at the end of the toolbar. */
  tabs: ReactNode;
  /** Title fields shown above the body. */
  header: ReactNode;
}) {
  const [current, setCurrent] = useState<Current | null>(null);
  const [menu, setMenu] = useState<Open | null>(null);
  const [actions, setActions] = useState<{ anchor: Anchor; pos: number } | null>(null);
  const keys = useRef<MenuKeys>(null);
  const area = useRef<HTMLDivElement>(null);
  const dismissed = useRef(-1);
  const pointed = useRef(0);
  // The handlers below are created once, so they read the latest props from here.
  const live = useRef({ onChange, onImage });
  live.current = { onChange, onImage };
  // `outside` is the text the parent holds; `inside` is the same post as this editor writes it.
  const outside = useRef(value);
  const inside = useRef("");

  /** Moves the + and grip to the top-level block that starts at `pos`. */
  const point = useCallback((editor: Editor, pos: number) => {
    const node = editor.state.doc.nodeAt(pos);
    const dom = editor.view.nodeDOM(pos);
    if (!node || !(dom instanceof HTMLElement) || !area.current) return;
    pointed.current = pos;
    const box = dom.getBoundingClientRect();
    const line = node.isTextblock ? parseFloat(getComputedStyle(dom).lineHeight) || 28 : 32;
    const next = { pos, top: box.top - area.current.getBoundingClientRect().top + (Math.min(line, box.height || line) - 28) / 2, empty: node.type.name === "paragraph" && !node.content.size };
    setCurrent((old) => (old && old.pos === next.pos && old.top === next.top && old.empty === next.empty ? old : next));
  }, []);

  const [extensions] = useState(() => buildExtensions((pos, existing) =>
    live.current.onImage({ existing }, (image) => {
      const node = figure(image);
      editorRef.current?.chain().setNodeSelection(pos).updateAttributes("figure", node.attrs!).focus().run();
    })));
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: read(value),
    editorProps: {
      attributes: { class: "prose bk", "aria-label": "Post body" },
      handleKeyDown: (_view, event) => !event.isComposing && !!keys.current?.key(event),
      transformPastedHTML: (html) => html.replace(/<(\/?)h1\b/gi, "<$1h2").replace(/<(\/?)h[56]\b/gi, "<$1h4"),
      handlePaste: (view, event) => {
        const e = editorRef.current;
        const data = event.clipboardData;
        if (!e || !data || view.state.selection.$from.parent.type.spec.code) return false;
        const text = data.getData("text/plain").trim();
        const file = data.files[0];
        const askImage = (request: { file?: File; link?: string }) => live.current.onImage(request, (image) => insertBlock(e, figure(image)));
        if (file?.type.startsWith("image/") && !text) return askImage({ file }), true;
        const { empty, $from } = view.state.selection;
        if (empty && IMAGE_URL.test(text)) return askImage({ link: text }), true;
        if (empty && !$from.parent.content.size && embedFrame(text)) return insertBlock(e, { type: "embed", attrs: { url: text, title: "" } }), true;
        const slice = data.getData("text/html") ? null : markdownSlice(e, text);
        if (!slice) return false;
        const { from, to } = view.state.selection;
        view.dispatch(view.state.tr.replaceRange(from, to, slice).scrollIntoView());
        return true;
      },
      handleDrop: (view, event) => {
        const file = event.dataTransfer?.files[0];
        const e = editorRef.current;
        if (!file || !e) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (at) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at.pos))));
        live.current.onImage({ file }, (image) => insertBlock(e, figure(image)));
        return true;
      },
    },
    onCreate: ({ editor: e }) => {
      inside.current = write(e);
      e.view.dispatch(e.state.tr); // lets TrailingNode add the empty last line
      // Without a mouse nothing else shows the + and grip until the cursor moves.
      requestAnimationFrame(() => { if (!e.isDestroyed) point(e, 0); });
    },
    onUpdate: ({ editor: e }) => {
      const markdown = write(e);
      if (markdown === inside.current) return;
      inside.current = outside.current = markdown;
      live.current.onChange(markdown);
    },
    onTransaction: ({ editor: e, transaction }) => {
      if (!transaction.docChanged && !transaction.selectionSet) return;
      const { $from } = e.state.selection;
      const pos = $from.depth ? $from.before(1) : $from.pos;
      requestAnimationFrame(() => { if (!e.isDestroyed) point(e, pos); });
      const slash = slashAt(e);
      if (!slash) dismissed.current = -1;
      setMenu((old) => {
        if (old && old.query === undefined) return transaction.docChanged ? null : old;
        if (!slash || slash.from === dismissed.current || (!old && !transaction.docChanged)) return null;
        return { ...slash, anchor: () => e.view.coordsAtPos(Math.min(slash.from, e.state.doc.content.size)) };
      });
    },
  });
  editorRef.current = editor;

  useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);

  // The post changed somewhere else: Markdown view, or a newer version from the server.
  useEffect(() => {
    if (!editor || value === outside.current) return;
    outside.current = value;
    editor.chain().setMeta("addToHistory", false).setContent(read(value), { emitUpdate: false }).run();
    inside.current = write(editor);
  }, [editor, value]);

  // Images and fonts that load late move the blocks: keep the + and grip on their line.
  useEffect(() => {
    if (!editor || !area.current) return;
    const watch = new ResizeObserver(() => { if (!editor.isDestroyed && pointed.current < editor.state.doc.content.size) point(editor, pointed.current); });
    watch.observe(area.current);
    return () => watch.disconnect();
  }, [editor, point]);

  const closeMenu = useCallback(() => setMenu((old) => {
    if (old?.query !== undefined) dismissed.current = old.from;
    return null;
  }), []);

  if (!editor) return <div className="md-toolbar"><span className="spinner" />{tabs}</div>;

  const put = (item: BlockItem) => {
    if (item.node) insertBlock(editor, item.node);
    else onImage({}, (image) => insertBlock(editor, figure(image)));
  };
  const pick = (item: BlockItem) => {
    if (!menu) return;
    setMenu(null);
    if (menu.query !== undefined) editor.view.dispatch(editor.state.tr.delete(menu.from, menu.to));
    else focusBlock(menu.from);
    put(item);
  };
  /** Cursor at the end of a top-level block, so an insert lands right after it. */
  const focusBlock = (pos: number) => {
    const node = editor.state.doc.nodeAt(pos);
    if (!node) return;
    const { tr, doc } = editor.state;
    tr.setSelection(node.isTextblock ? TextSelection.create(doc, pos + node.nodeSize - 1) : NodeSelection.create(doc, pos));
    editor.view.dispatch(tr);
  };
  const openAt = (button: HTMLElement, pos: number) => {
    setMenu({ anchor: () => button.getBoundingClientRect(), from: pos, to: pos });
  };
  const hover = (y: number) => {
    let found = -1;
    editor.state.doc.forEach((_node, offset) => {
      const dom = editor.view.nodeDOM(offset);
      if (dom instanceof HTMLElement && dom.getBoundingClientRect().top - 9 <= y) found = offset;
    });
    if (found >= 0) point(editor, found);
  };
  const block = current && editor.state.doc.nodeAt(current.pos);
  const target = actions && editor.state.doc.nodeAt(actions.pos);

  return (
    <>
      <JapaneseFont always />
      <div role="toolbar" aria-label="Formatting" className="md-toolbar bk-toolbar">
        <div className="tool-strip">
          <div className="format-tools">
            <button type="button" className="bk-insert" disabled={disabled} aria-label="Insert a block" title="Insert a block" aria-haspopup="listbox" onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => { const { $to } = editor.state.selection; openAt(e.currentTarget, $to.depth ? $to.before(1) : $to.pos); }}>
              <Icon name="plus" size={17} />
            </button>
            <button type="button" className="bk-options" disabled={disabled || !current} aria-label="Block options" title="Move or change this block" aria-haspopup="menu"
              onMouseDown={(e) => e.preventDefault()} onClick={(e) => { const button = e.currentTarget; if (current) setActions({ anchor: () => button.getBoundingClientRect(), pos: current.pos }); }}>
              <Icon name="grip" size={16} />
            </button>
            <History editor={editor} disabled={disabled} />
          </div>
          <FormatTools editor={editor} disabled={disabled} />
        </div>
        {tabs}
        <TableTools editor={editor} disabled={disabled} />
      </div>
      <div className="bk-page" inert={disabled}>
        {header}
        <div ref={area} className="bk-area" onPointerMove={(e) => {
          if (e.pointerType === "mouse" && !e.buttons && !(e.target as Element).closest(".bk-gutter")) hover(e.clientY);
        }}>
          {current && block && (
            <div className="bk-gutter" style={{ top: current.top }}>
              <button type="button" aria-label="Insert block below" title="Insert a block" onMouseDown={(e) => e.preventDefault()} onClick={(e) => openAt(e.currentTarget, current.pos)}><Icon name="plus" size={16} /></button>
              <button type="button" draggable aria-label="Move or change block" title="Drag to move, click for options" aria-haspopup="menu" aria-expanded={!!actions}
                onClick={(e) => { const button = e.currentTarget; setActions({ anchor: () => button.getBoundingClientRect(), pos: current.pos }); }}
                onDragStart={(e) => {
                  const { view } = editor;
                  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, current.pos)));
                  const selection = view.state.selection as NodeSelection;
                  const slice = selection.content();
                  e.dataTransfer.clearData();
                  e.dataTransfer.setData("text/html", view.serializeForClipboard(slice).dom.innerHTML);
                  e.dataTransfer.effectAllowed = "move";
                  const dom = view.nodeDOM(current.pos);
                  if (dom instanceof HTMLElement) e.dataTransfer.setDragImage(dom, 0, 0);
                  view.dragging = { slice, move: true, node: selection } as typeof view.dragging;
                }}
                onDragEnd={() => { editor.view.dragging = null; }}><Icon name="grip" size={16} /></button>
            </div>
          )}
          {current?.empty && (
            <div className="bk-quick" style={{ top: current.top }} onMouseDown={(e) => e.preventDefault()}>
              {QUICK.map((item) => (
                <button key={item.id} type="button" aria-label={item.label} title={item.label} onClick={() => { focusBlock(current.pos); put(item); }}><BlockIcon icon={item.icon} /></button>
              ))}
            </div>
          )}
          <EditorContent editor={editor} />
        </div>
      </div>
      <BubbleMenu editor={editor} className="bk-bubble" options={TOUCH ? { placement: "bottom", offset: 26 } : { placement: "top", offset: 8 }} shouldShow={({ editor: e, state }) => {
        const { selection } = state;
        if (!e.isEditable) return false;
        if (selection instanceof NodeSelection) return selection.node.type.name === "ruby";
        return selection instanceof TextSelection && !selection.empty && !selection.$from.parent.type.spec.code && !!state.doc.textBetween(selection.from, selection.to, "", "x").trim();
      }}>
        <FormatTools editor={editor} />
      </BubbleMenu>
      {actions && target && !disabled && (
        <Popover className="bk-actions" role="menu" anchor={actions.anchor} onClose={() => setActions(null)}>
          {["paragraph", "heading", "bulletList", "orderedList", "taskList", "blockquote", "callout"].includes(target.type.name) && <>
            <p className="bk-menu__section">Turn into</p>
            {TURN.map((item) => (
              <button key={item.id} type="button" className="menu-item" onClick={() => {
                setActions(null);
                const chain = editor.chain().focus().setTextSelection({ from: actions.pos + 1, to: actions.pos + target.nodeSize - 1 }).clearNodes();
                item.turn!(chain).run();
              }}><BlockIcon icon={item.icon} /> {item.label}</button>
            ))}
            <hr />
          </>}
          <button type="button" className="menu-item" onClick={() => { setActions(null); editor.view.dispatch(editor.state.tr.insert(actions.pos + target.nodeSize, target)); }}><Icon name="copy" /> Duplicate</button>
          <button type="button" className="menu-item" onClick={() => { setActions(null); moveBlock(editor, actions.pos, -1); }}><Icon name="chevronUp" /> Move up</button>
          <button type="button" className="menu-item" onClick={() => { setActions(null); moveBlock(editor, actions.pos, 1); }}><Icon name="chevronDown" /> Move down</button>
          <button type="button" className="menu-item menu-item--danger" onClick={() => { setActions(null); editor.chain().focus().deleteRange({ from: actions.pos, to: actions.pos + target.nodeSize }).run(); }}><Icon name="trash" /> Delete</button>
        </Popover>
      )}
      {menu && !disabled && <BlockMenu ref={menu.query === undefined ? undefined : keys} anchor={menu.anchor} query={menu.query} onPick={pick} onClose={closeMenu} />}
    </>
  );
}

function History({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const can = useEditorState({ editor, selector: ({ editor: e }) => ({ undo: e.can().undo(), redo: e.can().redo() }) });
  return <>
    <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={disabled || !can.undo} onClick={() => editor.chain().focus().undo().run()}><Icon name="undo" size={15} /></button>
    <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={disabled || !can.redo} onClick={() => editor.chain().focus().redo().run()}><Icon name="redo" size={15} /></button>
  </>;
}

function TableTools({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const inTable = useEditorState({ editor, selector: ({ editor: e }) => e.isActive("table") });
  if (!inTable) return null;
  const run = (work: (c: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => () => work(editor.chain().focus()).run();
  const tools: [string, () => void][] = [
    ["+ Row", run((c) => c.addRowAfter())],
    ["+ Column", run((c) => c.addColumnAfter())],
    ["Align left", () => alignColumn(editor, null)],
    ["Centre", () => alignColumn(editor, "center")],
    ["Right", () => alignColumn(editor, "right")],
    ["Delete row", run((c) => c.deleteRow())],
    ["Delete column", run((c) => c.deleteColumn())],
    ["Delete table", run((c) => c.deleteTable())],
  ];
  return (
    <div className="bk-table-tools" role="group" aria-label="Table" onMouseDown={(e) => e.preventDefault()}>
      {tools.map(([label, onClick]) => <button key={label} type="button" disabled={disabled} onClick={onClick}>{label}</button>)}
    </div>
  );
}
