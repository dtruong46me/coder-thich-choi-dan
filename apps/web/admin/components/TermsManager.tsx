"use client";

import { LibraryDialog } from "./LibraryDialog";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { slugify } from "@ctcd/core/format";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";

const KINDS = {
  tag: { one: "tag", many: "tags", path: "/tags", field: "slug", clean: slugify, hint: "Select a tag to rename it across all posts.", deleted: "It is removed from" },
  type: { one: "type", many: "types", path: "/types", field: "name", clean: (value: string) => value.trim(), hint: "What kind of post it is, such as a tutorial. A post has one type, or none.", deleted: "It is cleared from" },
} as const;
const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** The list of tags or of post types: add, rename, delete. */
export function TermsManager({ kind, terms }: { kind: keyof typeof KINDS; terms: { id: number; label: string; posts: number }[] }) {
  const { one, many, path, field, clean, hint, deleted } = KINDS[kind];
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: number; value: string } | null>(null);

  const run = async (label: string, work: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    try {
      await work();
      toast(label);
      router.refresh();
      return true;
    } catch (e) {
      if (editing) setError((e as Error).message);
      else toast((e as Error).message, "bad");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const rename = async () => {
    if (!editing) return;
    const t = terms.find((x) => x.id === editing.id);
    const value = clean(editing.value);
    if (!value) return setError(`Enter a ${one} name.`);
    if (t && value !== t.label && !(await run(`${capital(one)} renamed`, () => api(`${path}/${t.id}`, "PATCH", { [field]: value })))) return;
    setEditing(null);
  };

  return (
    <section className="card tags-workspace">
      <div className="library-heading">
        <h2>{capital(many)}</h2>
        <span>{terms.length} {terms.length === 1 ? one : many}</span>
      </div>
      {editing && <LibraryDialog title={`Rename ${one}`} submit="Save changes" busy={busy} error={error}
        onClose={() => setEditing(null)} onSubmit={event => { event.preventDefault(); void rename(); }}>
        <label className="field">
          <span className="label">{capital(one)} name</span>
          <input className="input" value={editing.value} required maxLength={40}
            onChange={e => setEditing({ ...editing, value: e.target.value })} />
        </label>
        <p className="hint">This updates every post using the {one}.</p>
      </LibraryDialog>}
      <p className="panel__sub">{hint}</p>
      <form
        className="row tags-workspace__add"
        onSubmit={(e) => {
          e.preventDefault();
          if (clean(name)) run(`${capital(one)} added`, () => api(path, "POST", { [field]: name })).then(ok => { if (ok) setName(""); });
        }}
      >
        <label htmlFor={`new-${one}`} className="sr-only">
          New {one}
        </label>
        <input id={`new-${one}`} disabled={busy} maxLength={40} className="input" placeholder={`New ${one}`} value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" disabled={busy || !clean(name)} className="btn btn--sm">
          <Icon name="plus" size={14} /> Add
        </button>
      </form>
      <div className="tags" style={{ gap: 8 }}>
        {terms.map((t) => (
          <span key={t.id} className="tag-pill">
            <button type="button" className="tag-rename" disabled={busy} aria-haspopup="dialog"
              aria-label={`Rename ${one} ${t.label}`} onClick={() => { setError(""); setEditing({ id: t.id, value: t.label }); }}>
              {kind === "tag" && <span className="tag__hash">#</span>}{t.label}
            </button>
            <span className="tag-pill__n">{t.posts}</span>
            <button
              type="button"
              className="icon-btn icon-btn--ghost"
              disabled={busy}
              aria-label={`Delete ${one} ${t.label}`}
              onClick={async () => {
                if (await confirm({ title: `Delete ${one} “${t.label}”?`, body: t.posts ? `${deleted} ${t.posts} ${t.posts === 1 ? "post" : "posts"}. The posts stay.` : undefined, confirmLabel: "Delete", danger: true })) {
                  await run(`${capital(one)} deleted`, () => api(`${path}/${t.id}`, "DELETE"));
                }
              }}
            >
              <Icon name="x" size={11} stroke={2.6} />
            </button>
          </span>
        ))}
        {terms.length === 0 && <span className="muted small">No {many} yet.</span>}
      </div>
    </section>
  );
}
