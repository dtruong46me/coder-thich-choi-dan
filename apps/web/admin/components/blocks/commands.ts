import type { Editor } from "@tiptap/react";
import { Fragment, Slice, type Node as PmNode, type ResolvedPos } from "@tiptap/pm/model";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import { toDoc, type DocNode } from "@ctcd/core/editor-doc";
import { canHaveRuby } from "@ctcd/core/inline";
import { parseMarkdown } from "@ctcd/core/markdown";

/**
 * Puts a block at `at`: in place of an empty paragraph, otherwise after the nearest
 * surrounding block that may be followed by it. Then selects it, ready to edit.
 */
export function insertBlock(editor: Editor, json: DocNode, at: ResolvedPos = editor.state.selection.$to) {
  const node = editor.schema.nodeFromJSON(json);
  const { tr } = editor.state;
  let from = editor.state.doc.content.size;
  let to = from;
  for (let d = at.depth; d > 0; d--) {
    const parent = at.node(d - 1);
    const index = at.index(d - 1);
    const block = at.node(d);
    if (block.type.name === "paragraph" && !block.content.size && parent.canReplaceWith(index, index + 1, node.type)) {
      [from, to] = [at.before(d), at.after(d)];
      break;
    }
    if (parent.canReplaceWith(index + 1, index + 1, node.type)) {
      from = to = at.after(d);
      break;
    }
  }
  tr.replaceWith(from, to, node);
  const end = from + node.nodeSize;
  if (node.type.name === "horizontalRule") {
    if (!tr.doc.nodeAt(end)?.isTextblock) tr.insert(end, editor.schema.nodes.paragraph.create());
    tr.setSelection(Selection.near(tr.doc.resolve(end + 1)));
  } else {
    tr.setSelection(node.isAtom ? NodeSelection.create(tr.doc, from) : Selection.near(tr.doc.resolve(from + 1)));
  }
  editor.view.dispatch(tr.scrollIntoView());
  if (!node.isAtom || node.type.name === "figure") editor.view.focus();
}

export function moveBlock(editor: Editor, pos: number, step: -1 | 1) {
  const { doc, tr } = editor.state;
  const node = doc.nodeAt(pos);
  const index = doc.resolve(pos).index();
  if (!node || index + step < 0 || index + step >= doc.childCount) return;
  const other = doc.child(index + step);
  const target = step < 0 ? pos - other.nodeSize : pos + other.nodeSize;
  tr.delete(pos, pos + node.nodeSize).insert(target, node);
  tr.setSelection(NodeSelection.create(tr.doc, target));
  editor.view.dispatch(tr.scrollIntoView());
}

/** Column alignment: Markdown tables align whole columns, so every row changes. */
export function alignColumn(editor: Editor, align: "left" | "center" | "right" | null) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name !== "table") continue;
    const column = $from.index(d + 1);
    const tr = editor.state.tr;
    $from.node(d).forEach((row, rowOffset) => {
      row.forEach((_cell, cellOffset, index) => {
        if (index === column) tr.setNodeAttribute($from.start(d) + rowOffset + 1 + cellOffset, "align", align);
      });
    });
    editor.view.dispatch(tr);
    return;
  }
}

/** The Japanese word that furigana would go over: the selected text, or a word that already has it. */
export function rubyTarget(editor: Editor): { base: string; reading: string } | null {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection) {
    return selection.node.type.name === "ruby" ? { base: selection.node.attrs.base, reading: selection.node.attrs.reading } : null;
  }
  if (selection.empty || !selection.$from.sameParent(selection.$to)) return null;
  const base = editor.state.doc.textBetween(selection.from, selection.to, "\n", "\n");
  return base.length <= 40 && canHaveRuby(base) ? { base, reading: "" } : null;
}

export function setRuby(editor: Editor, base: string, reading: string) {
  const { schema, selection, tr } = editor.state;
  const node = selection instanceof NodeSelection ? selection.node : null;
  const marks = node?.marks ?? selection.$from.marksAcross(selection.$to) ?? [];
  const text = reading.trim() ? schema.nodes.ruby.create({ base, reading: reading.trim() }, null, marks) : schema.text(base, marks);
  editor.view.dispatch(tr.replaceWith(selection.from, selection.to, text));
  editor.view.focus();
}

const LOOKS_LIKE_MARKDOWN = /^(#{1,4} |[-*] |\d+\. |> |`{3}|:{3}|\$\$|\||!\[|@\[)|\*\*\S|==\S|\]\(|\]\{|\{[^{}|\n]+\|[^{}\n]+\}|`[^`\n]+`/m;

/** Plain text that is written in Markdown, as blocks. */
export function markdownSlice(editor: Editor, text: string): Slice | null {
  if (!LOOKS_LIKE_MARKDOWN.test(text)) return null;
  const doc: PmNode = editor.schema.nodeFromJSON(toDoc(parseMarkdown(text.replace(/\r\n?/g, "\n"))));
  return Slice.maxOpen(Fragment.from(doc.content));
}
