"use client";

import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useId, useRef, useState } from "react";
import { embedFrame } from "@ctcd/core/embed";
import type { ImageAlign, ImageWidth } from "@ctcd/core/image-markdown";
import { TONES, type Block, type Tone } from "@ctcd/core/markdown";
import { PANEL_ICONS, type PanelField, PANEL_COLORS, PANELS, type Panel, type PanelGroup, type PanelRow } from "@ctcd/core/panels";
import { Icon } from "@ctcd/ui/Icon";
import { useFeedback } from "@ctcd/ui/feedback";
import { BlockView, CALLOUT_ICON, pictureWidth } from "@ctcd/ui/Prose";
import { uploadImage } from "@/admin/lib/upload";
import { MERMAID_SAMPLES } from "./catalog";
import { Field } from "./Field";
import { Popover } from "./Popover";

const titleOf = (tone: string) => tone[0].toUpperCase() + tone.slice(1);
const LANGUAGES = ["text", "bash", "c", "cpp", "css", "go", "html", "java", "javascript", "json", "python", "rust", "sql", "typescript", "tsx", "yaml"];

export function CodeView({ node, updateAttributes }: NodeViewProps) {
  const list = useId();
  return (
    <NodeViewWrapper className="codeblock">
      <div className="codeblock__bar bk-bar" contentEditable={false}>
        <Field value={node.attrs.file ?? ""} placeholder="File name" aria-label="File name" onValue={(file) => updateAttributes({ file })} />
        <Field value={node.attrs.highlight ?? ""} placeholder="Lines 1,3-5" aria-label="Highlighted lines" className="bk-short"
          onValue={(v) => updateAttributes({ highlight: v.replace(/[^\d,-]/g, "") })} />
        <Field value={node.attrs.language ?? "text"} list={list} placeholder="Language" aria-label="Language" className="bk-short" onValue={(language) => updateAttributes({ language })} />
        <datalist id={list}>{LANGUAGES.map((l) => <option key={l} value={l} />)}</datalist>
      </div>
      <pre><NodeViewContent<"code"> as="code" /></pre>
    </NodeViewWrapper>
  );
}

export function CalloutView({ node, updateAttributes }: NodeViewProps) {
  const tone = node.attrs.tone as Tone;
  return (
    <NodeViewWrapper className={`callout callout--${tone}`}>
      <Icon name={CALLOUT_ICON[tone]} size={18} />
      <div>
        <div className="bk-callout" contentEditable={false}>
          <Field value={node.attrs.title} aria-label="Hint title" className="callout__title" placeholder={titleOf(tone)} onValue={(title) => updateAttributes({ title })} />
          <select value={tone} aria-label="Hint style" onChange={(e) => {
            const next = e.target.value;
            updateAttributes({ tone: next, ...(node.attrs.title === titleOf(tone) || !node.attrs.title ? { title: titleOf(next) } : {}) });
          }}>
            {TONES.map((t) => <option key={t} value={t} className={`callout--${t}`}>{titleOf(t)}</option>)}
          </select>
        </div>
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
}

export function DetailsView({ node, updateAttributes }: NodeViewProps) {
  const [open, setOpen] = useState(true);
  return (
    <NodeViewWrapper className="expand bk-expand" data-open={open}>
      <div className="bk-expand__head" contentEditable={false}>
        <button type="button" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="chevronRight" /></button>
        <Field value={node.attrs.title} placeholder="Title readers click to open" aria-label="Expandable title" onValue={(title) => updateAttributes({ title })} />
      </div>
      <NodeViewContent className="bk-expand__body" hidden={!open} />
    </NodeViewWrapper>
  );
}

export function TabsView({ node, editor, getPos }: NodeViewProps) {
  const id = "tabs" + useId().replace(/\W/g, "");
  const [chosen, setActive] = useState(0);
  const active = Math.min(chosen, node.childCount - 1);
  const childPos = (index: number) => {
    let pos = getPos()! + 1;
    for (let i = 0; i < index; i++) pos += node.child(i).nodeSize;
    return pos;
  };
  const rename = (i: number, title: string) => editor.view.dispatch(editor.state.tr.setNodeAttribute(childPos(i), "title", title));
  const add = () => {
    const { schema, tr } = editor.state;
    editor.view.dispatch(tr.insert(childPos(node.childCount), schema.nodes.tab.create({ title: `Tab ${node.childCount + 1}` }, schema.nodes.paragraph.create())));
    setActive(node.childCount);
  };
  const remove = (i: number) => {
    editor.view.dispatch(editor.state.tr.delete(childPos(i), childPos(i + 1)));
    if (active >= i) setActive(Math.max(0, active - 1));
  };
  return (
    <NodeViewWrapper className="tabview bk-tabs" id={id}>
      {/* Every tab stays in the document; only the chosen one is shown. */}
      <style>{`#${id} > [data-node-view-content] > * > :not(:nth-child(${active + 1})) { display: none; }`}</style>
      <div className="tabview__list" contentEditable={false}>
        {Array.from({ length: node.childCount }, (_, i) => (
          <span key={i} className="bk-tab" data-active={i === active || undefined} onClick={() => setActive(i)}>
            <Field value={node.child(i).attrs.title} aria-label={`Tab ${i + 1} title`} placeholder={`Tab ${i + 1}`} size={Math.max(6, node.child(i).attrs.title.length)}
              onFocus={() => setActive(i)} onValue={(title) => rename(i, title)} />
            {node.childCount > 1 && <button type="button" aria-label={`Remove tab ${i + 1}`} onClick={(e) => { e.stopPropagation(); remove(i); }}><Icon name="x" size={12} /></button>}
          </span>
        ))}
        <button type="button" onClick={add} aria-label="Add tab"><Icon name="plus" size={14} /></button>
      </div>
      <NodeViewContent />
    </NodeViewWrapper>
  );
}

export function ColumnsView({ node, editor, getPos }: NodeViewProps) {
  const add = () => {
    const { schema, tr } = editor.state;
    editor.view.dispatch(tr.insert(getPos()! + node.nodeSize - 1, schema.nodes.column.create(null, schema.nodes.paragraph.create())));
  };
  const remove = () => editor.view.dispatch(editor.state.tr.delete(getPos()! + node.nodeSize - 1 - node.lastChild!.nodeSize, getPos()! + node.nodeSize - 1));
  return (
    <NodeViewWrapper className="bk-columns">
      <NodeViewContent />
      <div className="bk-inline-tools" contentEditable={false}>
        {node.childCount < 4 && <button type="button" onClick={add}><Icon name="plus" size={13} /> Column</button>}
        {node.childCount > 2 && <button type="button" onClick={remove}><Icon name="x" size={13} /> Last column</button>}
      </div>
    </NodeViewWrapper>
  );
}

/** Blocks edited through a form: the published look on top, the fields below while selected. */
function FormBlock({ props, block, empty, children }: { props: NodeViewProps; block: Block; empty?: string; children: React.ReactNode }) {
  const { selected, editor, getPos } = props;
  const editing = selected && editor.isEditable;
  return (
    <NodeViewWrapper className="bk-form" data-selected={selected || undefined}>
      <div className="bk-form__view" contentEditable={false} onClickCapture={(e) => {
        // Links in the preview must not leave the editor.
        if ((e.target as Element).closest("a")) e.preventDefault();
        if (!selected) editor.commands.setNodeSelection(getPos()!);
      }}>
        {empty ? <p className="bk-empty">{empty}</p> : <BlockView block={block} />}
      </div>
      {editing && <div className="bk-form__fields" contentEditable={false}>{children}</div>}
    </NodeViewWrapper>
  );
}

export function DiagramView(props: NodeViewProps) {
  const { format, source } = props.node.attrs as { format: "mermaid" | "math"; source: string };
  const set = (next: string) => props.updateAttributes({ source: next });
  return (
    <FormBlock props={props} block={{ kind: format, source }} empty={source.trim() ? undefined : "Empty " + (format === "math" ? "formula" : "diagram")}>
      <div className="bk-form__head">
        <b>{format === "math" ? "TeX formula" : "Mermaid"}</b>
        {format === "mermaid" && (
          <select value="" aria-label="Start from an example" onChange={(e) => set(MERMAID_SAMPLES[e.target.value])}>
            <option value="" disabled>Start from an example…</option>
            {Object.keys(MERMAID_SAMPLES).map((name) => <option key={name}>{name}</option>)}
          </select>
        )}
      </div>
      <Field multiline value={source} onValue={set} aria-label={format === "math" ? "TeX source" : "Mermaid source"} className="input input--mono" />
    </FormBlock>
  );
}

export function EmbedView(props: NodeViewProps) {
  const { url, title } = props.node.attrs as { url: string; title: string };
  return (
    <FormBlock props={props} block={{ kind: "embed", url, title }} empty={/^https?:\/\/\S+$/i.test(url) ? undefined : "Paste a link below"}>
      <Field value={url} onValue={(v) => props.updateAttributes({ url: v.trim() })} className="input" inputMode="url" placeholder="https://youtu.be/…" aria-label="Link to embed" autoFocus={!url} />
      <Field value={title} onValue={(v) => props.updateAttributes({ title: v })} className="input" placeholder="Title or caption (optional)" aria-label="Embed title" />
      <p className="hint">{url && !embedFrame(url) ? "Shown as a link card. " : ""}YouTube, Vimeo, Spotify, SoundCloud and CodePen play in the page.</p>
    </FormBlock>
  );
}

function IconPicker({ value, label, onPick }: { value: string; label: string; onPick: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const current = (PANEL_ICONS as readonly string[]).includes(value) ? value as (typeof PANEL_ICONS)[number] : "star";
  const close = () => { setOpen(false); button.current?.focus(); };
  return (
    <>
      <button ref={button} type="button" className="input bk-icon" aria-label={label} title="Choose an icon" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={current} size={19} /><Icon name="chevronDown" size={13} />
      </button>
      {open && (
        <Popover className="bk-icons" role="dialog" aria-label="Icons" anchor={() => button.current!.getBoundingClientRect()} onClose={() => setOpen(false)}>
          {PANEL_ICONS.map((name) => (
            <button key={name} type="button" title={name} aria-label={name} aria-pressed={name === current} autoFocus={name === current} onClick={() => { onPick(name); close(); }}>
              <Icon name={name} size={20} />
            </button>
          ))}
        </Popover>
      )}
    </>
  );
}

export function PanelEditView(props: NodeViewProps) {
  const panel = props.node.attrs as Panel;
  const spec = PANELS[panel.variant];
  const { toast } = useFeedback();
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef<[group: number, row: number, cell: number]>([0, 0, 0]);
  const [uploading, setUploading] = useState(false);
  const latest = useRef(panel);
  latest.current = panel;

  const setGroups = (groups: PanelGroup[]) => props.updateAttributes({ groups });
  const setRows = (g: number, change: (rows: PanelRow[]) => PanelRow[]) =>
    setGroups(latest.current.groups.map((group, i) => (i === g ? { ...group, rows: change(group.rows) } : group)));
  const setCell = (g: number, r: number, c: number, value: string) =>
    setRows(g, (rows) => rows.map((row, i) => (i === r ? { ...row, cells: row.cells.map((cell, j) => (j === c ? value : cell)) } : row)));
  const addRow = (g: number, after: number) =>
    setRows(g, (rows) => rows.toSpliced(after + 1, 0, { depth: rows[after]?.depth ?? 0, cells: spec.fields.map((field: PanelField, c) => (field.kind === "icon" || field.kind === "color" ? rows[after]?.cells[c] ?? "" : "")) }));
  const move = (g: number, r: number, step: -1 | 1) =>
    setRows(g, (rows) => (rows[r + step] ? rows.with(r, rows[r + step]).with(r + step, rows[r]) : rows));

  const upload = async (file: File) => {
    const [g, r, c] = target.current;
    setUploading(true);
    try {
      setCell(g, r, c, await uploadImage(file));
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setUploading(false);
    }
  };

  return (
    <FormBlock props={props} block={{ kind: "panel", ...panel }} empty={panel.groups.some((g) => g.rows.length) ? undefined : `Empty ${spec.label.toLowerCase()}`}>
      <input ref={picker} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void upload(file);
      }} />
      <div className="bk-form__head"><b>{spec.label}</b><span className="hint">**bold**, ==highlight== and {"{漢字|かんじ}"} work here too</span></div>
      {"caption" in spec && <Field value={panel.caption} onValue={(caption) => props.updateAttributes({ caption })} className="input" placeholder={spec.caption} aria-label="Caption" />}
      {panel.groups.map((group, g) => (
        <div key={g} className="bk-group">
          {"tabs" in spec && panel.groups.length > 1 && (
            <div className="row">
              <Field value={group.label} className="input" placeholder={`Tab ${g + 1} name`} aria-label={`Tab ${g + 1} name`}
                onValue={(label) => setGroups(latest.current.groups.map((x, i) => (i === g ? { ...x, label } : x)))} />
              <button type="button" className="icon-btn icon-btn--ghost" aria-label={`Remove tab ${g + 1}`} onClick={() => setGroups(panel.groups.toSpliced(g, 1))}><Icon name="trash" size={15} /></button>
            </div>
          )}
          {group.rows.map((row, r) => (
            <div key={r} className="bk-row" style={{ marginLeft: Math.min(row.depth, 6) * 20 }}>
              <div className="bk-row__cells">
                {spec.fields.map((field, c) => {
                  const kind = "kind" in field ? field.kind : undefined;
                  const label = `${field.label}, row ${r + 1}`;
                  if (kind === "color") {
                    return (
                      <select key={field.key} className="input" aria-label={label} value={row.cells[c] || (panel.variant === "steps" ? "accent" : "blue")} onChange={(e) => setCell(g, r, c, e.target.value)}>
                        {PANEL_COLORS.map((color) => <option key={color}>{color}</option>)}
                      </select>
                    );
                  }
                  if (kind === "icon") return <IconPicker key={field.key} label={label} value={row.cells[c]} onPick={(v) => setCell(g, r, c, v)} />;
                  const input = (
                    <Field key={field.key} value={row.cells[c]} onValue={(v) => setCell(g, r, c, v)} className="input" placeholder={field.label} aria-label={label}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); addRow(g, r); } }} />
                  );
                  return kind === "image" ? (
                    <span key={field.key} className="bk-image">
                      {input}
                      <button type="button" className="icon-btn" aria-label={`Upload image, row ${r + 1}`} disabled={uploading} onClick={() => { target.current = [g, r, c]; picker.current?.click(); }}>
                        {uploading ? <span className="spinner" /> : <Icon name="upload" size={15} />}
                      </button>
                    </span>
                  ) : input;
                })}
              </div>
              <div className="bk-row__tools">
                {panel.variant === "tree" && <>
                  <button type="button" aria-label={`Move row ${r + 1} out`} title="Move out one level" disabled={!row.depth} onClick={() => setRows(g, (rows) => rows.with(r, { ...row, depth: row.depth - 1 }))}><Icon name="chevronLeft" size={15} /></button>
                  <button type="button" aria-label={`Move row ${r + 1} in`} title="Move in one level" disabled={r === 0 || row.depth > group.rows[r - 1].depth} onClick={() => setRows(g, (rows) => rows.with(r, { ...row, depth: row.depth + 1 }))}><Icon name="chevronRight" size={15} /></button>
                </>}
                <button type="button" aria-label={`Move row ${r + 1} up`} disabled={r === 0} onClick={() => move(g, r, -1)}><Icon name="chevronUp" size={15} /></button>
                <button type="button" aria-label={`Move row ${r + 1} down`} disabled={r === group.rows.length - 1} onClick={() => move(g, r, 1)}><Icon name="chevronDown" size={15} /></button>
                <button type="button" aria-label={`Delete row ${r + 1}`} onClick={() => setRows(g, (rows) => rows.toSpliced(r, 1))}><Icon name="x" size={15} /></button>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => addRow(g, group.rows.length - 1)}><Icon name="plus" size={14} /> Add row</button>
        </div>
      ))}
      {"tabs" in spec && (
        <button type="button" className="btn btn--sm btn--ghost" onClick={() => setGroups([
          ...panel.groups.map((g, i) => ({ ...g, label: g.label || `Tab ${i + 1}` })),
          { label: `Tab ${panel.groups.length + 1}`, rows: panel.groups.at(-1)?.rows ?? [] },
        ])}><Icon name="tabs" size={14} /> Add tab</button>
      )}
    </FormBlock>
  );
}

const SIZES: [ImageWidth | null, string][] = [[25, "Small"], [50, "Medium"], [75, "Large"], [null, "Full width"]];
const ALIGN = [["left", "alignLeft", "Align left"], [null, "alignCenter", "Centre"], ["right", "alignRight", "Align right"]] as const;

/** Picture with a pencil in its top right corner. The tools (size, alignment, texts, replace) take its place while open. */
export function FigureView({ node, selected, editor, getPos, extension, updateAttributes, deleteNode }: NodeViewProps) {
  const { src, alt, caption, width, align } = node.attrs as { src: string; alt: string; caption: string; width: ImageWidth | null; align: ImageAlign | null };
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<"alt" | "caption" | null>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); setField(null); };
  const show = () => {
    editor.commands.setNodeSelection(getPos()!);
    setOpen(true);
  };
  /** The popover goes 6px below its anchor: end the anchor there, so the tools start where the pencil was. */
  const corner = () => {
    const { left, right, top } = pencil.current!.getBoundingClientRect();
    return { left, right, top, bottom: top - 6 };
  };
  return (
    <NodeViewWrapper className="bk-figure" data-selected={selected || undefined}>
      <figure className="pic" data-align={align ?? undefined} style={pictureWidth(width)} contentEditable={false} onDoubleClick={() => editor.isEditable && show()}>
        <div className="bk-figure__image">
          <img src={src} alt={alt} draggable={false} />
          {editor.isEditable && (
            <button ref={pencil} type="button" className="bk-pencil" aria-label="Edit image" title="Edit image" aria-expanded={open} onClick={show}>
              <Icon name="pencil" size={17} />
            </button>
          )}
        </div>
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
      {open && editor.isEditable && (
        <Popover end className="bk-image-tools" role="toolbar" aria-label="Image" anchor={corner} onClose={close}>
          <div className="bk-image-tools__bar">
            <select aria-label="Image size" value={width ?? ""} onChange={(e) => updateAttributes({ width: e.target.value ? Number(e.target.value) : null })}>
              {SIZES.map(([value, label]) => <option key={label} value={value ?? ""}>{label}</option>)}
            </select>
            {ALIGN.map(([value, icon, label]) => (
              <button key={icon} type="button" aria-label={label} title={label} aria-pressed={align === value} disabled={!width} onClick={() => updateAttributes({ align: value })}><Icon name={icon} size={17} /></button>
            ))}
            <i aria-hidden="true" />
            <button type="button" aria-label="Alt text" title="Alt text, read out by screen readers" aria-pressed={field === "alt"} onClick={() => setField(field === "alt" ? null : "alt")}>ALT</button>
            <button type="button" aria-label="Caption" title="Caption below the image" aria-pressed={field === "caption"} onClick={() => setField(field === "caption" ? null : "caption")}><Icon name="caption" size={17} /></button>
            <button type="button" aria-label="Replace image" title="Replace image" onClick={() => { close(); extension.options.onEdit(getPos()!, { url: src, alt, caption }); }}><Icon name="replace" size={17} /></button>
            <button type="button" aria-label="Delete image" title="Delete image" onClick={() => { close(); deleteNode(); }}><Icon name="trash" size={17} /></button>
            <button type="button" aria-label="Close" title="Close" onClick={close}><Icon name="x" size={17} /></button>
          </div>
          {field && (
            <Field key={field} autoFocus maxLength={300} className="input" value={field === "alt" ? alt : caption} aria-label={field === "alt" ? "Alt text" : "Caption"}
              placeholder={field === "alt" ? "Describe the image for screen readers" : "Text below the image"} onValue={(value) => updateAttributes({ [field]: value })}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) close(); }} />
          )}
        </Popover>
      )}
    </NodeViewWrapper>
  );
}
