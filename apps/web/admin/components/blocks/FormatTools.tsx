"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { useState } from "react";
import { HIGHLIGHTS, safeUrl, TEXT_COLORS } from "@ctcd/core/inline";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { rubyTarget, setRuby } from "./commands";

const MARKS: { mark: string; label: string; icon: IconName }[] = [
  { mark: "bold", label: "Bold (Ctrl+B)", icon: "bold" },
  { mark: "italic", label: "Italic (Ctrl+I)", icon: "italic" },
  { mark: "underline", label: "Underline (Ctrl+U)", icon: "underline" },
  { mark: "strike", label: "Strikethrough", icon: "strike" },
  { mark: "code", label: "Inline code", icon: "code" },
];

/** Inline formatting. The same buttons serve the toolbar and the bubble over selected text. */
export function FormatTools({ editor, disabled = false }: { editor: Editor; disabled?: boolean }) {
  const [panel, setPanel] = useState<"highlight" | "color" | "link" | "ruby" | null>(null);
  const [value, setValue] = useState("");
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      active: MARKS.filter((m) => e.isActive(m.mark)).map((m) => m.mark).join(),
      highlight: (e.getAttributes("highlight").color as string | undefined) ?? "",
      color: (e.getAttributes("textColor").color as string | undefined) ?? "",
      href: (e.getAttributes("link").href as string | undefined) ?? "",
      empty: e.state.selection.empty,
      ruby: rubyTarget(e)?.base ?? "",
    }),
  });

  const apply = () => {
    if (panel === "ruby") {
      const target = rubyTarget(editor);
      if (target) setRuby(editor, target.base, value);
    } else {
      const raw = value.trim();
      const url = raw && safeUrl(/^([a-z]+:|[/#])/i.test(raw) ? raw : `https://${raw}`);
      const chain = editor.chain().focus().extendMarkRange("link");
      if (url && url !== "#") chain.setLink({ href: url }).run();
      else chain.unsetLink().run();
    }
    setPanel(null);
  };
  const open = (next: "link" | "ruby") => {
    setValue(next === "link" ? state.href : rubyTarget(editor)?.reading ?? "");
    setPanel(next);
  };
  const back = <button type="button" aria-label="Back" onClick={() => { setPanel(null); editor.commands.focus(); }}><Icon name="chevronLeft" size={16} /></button>;

  if (panel === "link" || panel === "ruby") {
    return (
      <div className="format-tools format-tools--form">
        {back}
        {panel === "ruby" && <b lang="ja">{state.ruby}</b>}
        <input autoFocus value={value} aria-label={panel === "ruby" ? "Furigana" : "Link address"}
          placeholder={panel === "ruby" ? "Furigana, e.g. かんじ or かん|じ" : "https://…"} onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") { e.preventDefault(); apply(); }
            if (e.key === "Escape") { setPanel(null); editor.commands.focus(); }
          }} />
        <button type="button" aria-label="Apply" onClick={apply}><Icon name="check" size={16} /></button>
      </div>
    );
  }
  if (panel) {
    const mark = panel === "highlight" ? "highlight" : "textColor";
    const current = panel === "highlight" ? state.highlight : state.color;
    const pick = (color: string) => {
      if (color && color !== current) editor.chain().focus().setMark(mark, { color }).run();
      else editor.chain().focus().unsetMark(mark, { extendEmptyMarkRange: true }).run();
      setPanel(null);
    };
    return (
      <div className="format-tools" onMouseDown={(e) => e.preventDefault()}>
        {back}
        {(panel === "highlight" ? HIGHLIGHTS : TEXT_COLORS).map((color) => (
          <button key={color} type="button" aria-label={`${panel === "highlight" ? "Highlight" : "Text"} ${color}`} title={color} aria-pressed={current === color} onClick={() => pick(color)}>
            <span className={panel === "highlight" ? `hl hl--${color}` : `tx tx--${color}`}>Aa</span>
          </button>
        ))}
        <button type="button" onClick={() => pick("")} aria-label={panel === "highlight" ? "No highlight" : "Default colour"} title="None"><Icon name="x" size={15} /></button>
      </div>
    );
  }
  return (
    <div className="format-tools" onMouseDown={(e) => e.preventDefault()}>
      {MARKS.map(({ mark, label, icon }) => (
        <button key={mark} type="button" aria-label={label} title={label} aria-pressed={state.active.split(",").includes(mark)} disabled={disabled}
          onClick={() => editor.chain().focus().toggleMark(mark).run()}><Icon name={icon} size={15} /></button>
      ))}
      <button type="button" aria-label="Highlight" title="Highlight (Ctrl+Shift+H for yellow)" aria-pressed={!!state.highlight} disabled={disabled} onClick={() => setPanel("highlight")}>
        <Icon name="highlighter" size={15} />
      </button>
      <button type="button" aria-label="Text colour" title="Text colour" aria-pressed={!!state.color} disabled={disabled} onClick={() => setPanel("color")}>
        <Icon name="textColor" size={15} />
      </button>
      <button type="button" aria-label="Link" title="Link" aria-pressed={!!state.href} disabled={disabled || (state.empty && !state.href)} onClick={() => open("link")}>
        <Icon name="link" size={15} />
      </button>
      <button type="button" aria-label="Furigana" title={state.ruby ? "Furigana" : "Furigana: select a Japanese word first"} disabled={disabled || !state.ruby} onClick={() => open("ruby")}>
        <ruby lang="ja">字<rt>じ</rt></ruby>
      </button>
    </div>
  );
}
