"use client";

import { LibraryDialog } from "./LibraryDialog";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { slugify } from "@ctcd/core/format";
import type { AdminTag } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";

export function TagsManager({ tags }: { tags: AdminTag[] }) {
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
    const t = tags.find((x) => x.id === editing.id);
    const value = slugify(editing.value);
    if (!value) return setError("Enter a tag name.");
    if (t && value !== t.slug && !(await run("Tag renamed", () => api(`/tags/${t.id}`, "PATCH", { slug: value })))) return;
    setEditing(null);
  };

  return (
    <section className="card tags-workspace">
      <div className="library-heading">
        <h2>Tags</h2>
        <span>{tags.length} {tags.length === 1 ? "tag" : "tags"}</span>
      </div>
      {editing && <LibraryDialog title="Rename tag" submit="Save changes" busy={busy} error={error}
        onClose={() => setEditing(null)} onSubmit={event => { event.preventDefault(); void rename(); }}>
        <label className="field">
          <span className="label">Tag name</span>
          <input className="input" value={editing.value} required maxLength={40}
            onChange={e => setEditing({ ...editing, value: e.target.value })} />
        </label>
        <p className="hint">This updates every post using the tag.</p>
      </LibraryDialog>}
      <p className="panel__sub">Select a tag to rename it across all posts.</p>
      <form
        className="row tags-workspace__add"
        onSubmit={(e) => {
          e.preventDefault();
          if (slugify(name)) run("Tag added", () => api("/tags", "POST", { slug: name })).then(ok => { if (ok) setName(""); });
        }}
      >
        <label htmlFor="new-tag" className="sr-only">
          New tag
        </label>
        <input id="new-tag" disabled={busy} maxLength={40} className="input" placeholder="New tag" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" disabled={busy || !slugify(name)} className="btn btn--sm">
          <Icon name="plus" size={14} /> Add
        </button>
      </form>
      <div className="tags" style={{ gap: 8 }}>
        {tags.map((t) => (
          <span key={t.id} className="tag-pill">
            <button type="button" className="tag-rename" disabled={busy} aria-haspopup="dialog"
              aria-label={`Rename #${t.slug}`} onClick={() => { setError(""); setEditing({ id: t.id, value: t.slug }); }}>
              <span className="tag__hash">#</span>{t.slug}
            </button>
            <span className="tag-pill__n">{t.posts}</span>
            <button
              type="button"
              className="icon-btn icon-btn--ghost"
              disabled={busy}
              aria-label={`Delete tag ${t.slug}`}
              onClick={async () => {
                if (await confirm({ title: `Delete #${t.slug}?`, body: t.posts ? `It is removed from ${t.posts} posts.` : undefined, confirmLabel: "Delete", danger: true })) {
                  await run("Tag deleted", () => api(`/tags/${t.id}`, "DELETE"));
                }
              }}
            >
              <Icon name="x" size={11} stroke={2.6} />
            </button>
          </span>
        ))}
        {tags.length === 0 && <span className="muted small">No tags yet.</span>}
      </div>
    </section>
  );
}
