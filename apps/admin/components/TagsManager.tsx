"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { slugify } from "@ctcd/core/format";
import type { AdminTag } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/lib/client";

export function TagsManager({ tags }: { tags: AdminTag[] }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: number; value: string } | null>(null);

  const run = async (label: string, work: () => Promise<unknown>) => {
    try {
      await work();
      toast(label);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  const rename = async () => {
    if (!editing) return;
    const t = tags.find((x) => x.id === editing.id);
    const value = slugify(editing.value);
    setEditing(null);
    if (t && value && value !== t.slug) await run("Tag renamed", () => api(`/tags/${t.id}`, "PATCH", { slug: value }));
  };

  return (
    <section className="card panel" style={{ marginTop: 16 }}>
      <div className="panel__head" style={{ flexWrap: "wrap" }}>
        <div>
          <h2>Tags</h2>
          <p className="panel__sub">Click a tag to rename it. Deleting a tag removes it from its posts.</p>
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (slugify(name)) run("Tag added", () => api("/tags", "POST", { slug: name })).then(() => setName(""));
          }}
        >
          <label htmlFor="new-tag" className="sr-only">
            New tag
          </label>
          <input id="new-tag" className="input" style={{ width: 180, minHeight: 34, height: 34 }} placeholder="new-tag" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn btn--sm">
            <Icon name="plus" size={14} /> Add
          </button>
        </form>
      </div>
      <div className="tags" style={{ gap: 8 }}>
        {tags.map((t) => (
          <span key={t.id} className="tag-pill">
            {editing?.id === t.id ? (
              <input
                autoFocus
                aria-label={`Rename ${t.slug}`}
                value={editing.value}
                onChange={(e) => setEditing({ id: t.id, value: e.target.value })}
                onBlur={rename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") rename();
                  if (e.key === "Escape") setEditing(null);
                }}
              />
            ) : (
              <button type="button" style={{ border: 0, background: "none", padding: 0, color: "inherit", font: "inherit" }} onClick={() => setEditing({ id: t.id, value: t.slug })} title="Rename">
                <span className="tag__hash">#</span>
                {t.slug}
              </button>
            )}
            <span className="tag-pill__n">{t.posts}</span>
            <button
              type="button"
              className="icon-btn icon-btn--ghost"
              style={{ width: 24, height: 24, borderRadius: 999 }}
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
