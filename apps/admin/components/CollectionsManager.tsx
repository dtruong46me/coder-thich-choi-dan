"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { slugify } from "@ctcd/core/format";
import { COLLECTION_ICONS, type AdminCollection, type CollectionIcon } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/lib/client";

type Form = {
  name: string;
  slug: string;
  description: string;
  icon: CollectionIcon;
  parentId: number | null;
  visibility: "public" | "private";
  titlesPublic: boolean;
};

const blank: Form = { name: "", slug: "", description: "", icon: "folder", parentId: null, visibility: "public", titlesPublic: false };
const toForm = (c: AdminCollection): Form => ({
  name: c.name,
  slug: c.slug,
  description: c.description,
  icon: c.icon,
  parentId: c.parentId,
  visibility: c.visibility,
  titlesPublic: c.titlesPublic,
});

export function CollectionsManager({ collections }: { collections: AdminCollection[] }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [selected, setSelected] = useState<number | "new" | null>(null);
  const current = selected === "new" ? null : collections.find((c) => c.id === selected) ?? null;
  const [form, setForm] = useState<Form>(current ? toForm(current) : blank);
  const [slugTouched, setSlugTouched] = useState(!!current);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm(current ? toForm(current) : blank);
    setSlugTouched(!!current);
  }, [selected]); // reset the form only when the selection changes

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => ({ ...f, [k]: v, ...(k === "name" && !slugTouched ? { slug: slugify(String(v)) } : {}) }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (current) {
        await api(`/collections/${current.id}`, "PATCH", form);
        toast("Collection saved");
      } else {
        const { id } = await api<{ id: number }>("/collections", "POST", form);
        toast("Collection created");
        setSelected(id);
      }
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!current) return;
    if (!(await confirm({ title: `Delete “${current.name}”?`, body: "Posts and subcollections must be moved out first.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await api(`/collections/${current.id}`, "DELETE");
      toast("Collection deleted");
      setSelected(collections.find((c) => c.id !== current.id)?.id ?? "new");
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "bad");
    }
  };

  /** Moves a collection up or down among its siblings and renumbers their positions. */
  const move = async (c: AdminCollection, dir: -1 | 1) => {
    const siblings = collections.filter((x) => x.parentId === c.parentId);
    const i = siblings.findIndex((x) => x.id === c.id);
    const j = i + dir;
    if (j < 0 || j >= siblings.length) return;
    const order = [...siblings];
    [order[i], order[j]] = [order[j], order[i]];
    try {
      await Promise.all(order.map((x, n) => (x.position !== n + 1 ? api(`/collections/${x.id}`, "PATCH", { position: n + 1 }) : null)));
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "bad");
    }
  };

  // a collection cannot move under itself or its own children
  const descendants = new Set<number>();
  if (current) {
    descendants.add(current.id);
    for (const c of collections) if (c.parentId !== null && descendants.has(c.parentId)) descendants.add(c.id);
  }

  return (
    <div className="collection-workspace">
      <section className="card" style={{ overflow: "hidden" }}>
        <div className="panel__head" style={{ padding: "14px 16px" }}>
          <h2 style={{ fontSize: 15, fontWeight: 600 }}>Collections</h2>
          <button type="button" className="btn btn--sm" onClick={() => setSelected("new")}>
            <Icon name="plus" size={14} /> New collection
          </button>
        </div>
        <ul className="tree" style={{ borderTop: "1px solid var(--ln)" }}>
          {collections.map((c) => {
            const siblings = collections.filter((x) => x.parentId === c.parentId);
            const idx = siblings.findIndex((x) => x.id === c.id);
            return (
              <li key={c.id}>
                <div className="tree__row" aria-current={c.id === selected}>
                  <button type="button" className="tree__select" onClick={() => setSelected(c.id)}>
                    <span style={{ width: Math.min(c.depth, 4) * 14, flexShrink: 0 }} />
                    <Icon name={c.icon} style={{ color: "var(--ac)" }} />
                    <span className="tree__name">
                      <b>{c.name}</b>
                      <small>{c.posts} {c.posts === 1 ? "post" : "posts"} · {c.visibility === "public" ? "Public" : c.titlesPublic ? "Private, titles visible" : "Private"}</small>
                    </span>
                  </button>
                  <span className="row" style={{ gap: 0 }}>
                    <button type="button" className="icon-btn icon-btn--ghost" aria-label={`Move ${c.name} up`} disabled={idx === 0} onClick={() => move(c, -1)}>
                      <Icon name="chevronUp" size={15} />
                    </button>
                    <button type="button" className="icon-btn icon-btn--ghost" aria-label={`Move ${c.name} down`} disabled={idx === siblings.length - 1} onClick={() => move(c, 1)}>
                      <Icon name="chevronDown" size={15} />
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
          {collections.length === 0 && <li className="empty">No collections yet.</li>}
        </ul>
      </section>

      {selected === null ? <div className="card panel"><h2>Collection details</h2><p className="hint">Select a collection to edit it, or create a new one.</p></div> : <form className="card panel" onSubmit={save}>
        <h2>{current ? `Edit “${current.name}”` : "New collection"}</h2>
        <div className="field">
          <label htmlFor="cn" className="label">
            Name<span className="req">*</span>
          </label>
          <input id="cn" className="input" required maxLength={100} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cd" className="label">Description</label>
          <textarea id="cd" rows={2} className="input" maxLength={500} value={form.description} onChange={(e) => set("description", e.target.value)} />
        </div>
        <details className="field"><summary>URL, icon and parent collection</summary>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="cs" className="label">
              URL slug
            </label>
            <input
              id="cs"
              className="input input--mono"
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", slugify(e.target.value));
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="ci" className="label">
              Icon
            </label>
            <select id="ci" className="input" value={form.icon} onChange={(e) => set("icon", e.target.value as CollectionIcon)}>
              {COLLECTION_ICONS.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="cp" className="label">
            Parent collection
          </label>
          <select id="cp" className="input" value={form.parentId ?? ""} onChange={(e) => set("parentId", e.target.value ? Number(e.target.value) : null)}>
            <option value="">None (top level)</option>
            {collections
              .filter((c) => !descendants.has(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {"— ".repeat(c.depth)}
                  {c.name}
                </option>
              ))}
          </select>
        </div>
        </details>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
          <legend className="label" style={{ marginBottom: 10 }}>
            Who can read its posts
          </legend>
          <label className="check">
            <input type="radio" name="vis" checked={form.visibility === "public"} onChange={() => set("visibility", "public")} />
            <span>
              Public<small>Anyone can read posts that are public themselves.</small>
            </span>
          </label>
          <label className="check">
            <input type="radio" name="vis" checked={form.visibility === "private"} onChange={() => set("visibility", "private")} />
            <span>
              Private<small>Only you. Applies to every collection inside it.</small>
            </span>
          </label>
          {form.visibility === "private" && (
            <label className="check" style={{ marginLeft: 28 }}>
              <input type="checkbox" checked={form.titlesPublic} onChange={(e) => set("titlesPublic", e.target.checked)} />
              <span>
                Still list titles and dates publicly<small>Like the Diary: visitors see the list, not the content.</small>
              </span>
            </label>
          )}
        </fieldset>
        <div className="between" style={{ paddingTop: 14, borderTop: "1px solid var(--ln)" }}>
          {current ? (
            <button type="button" className="btn btn--sm btn--danger" onClick={remove} disabled={current.posts > 0} title={current.posts ? "Move its posts first" : undefined}>
              <Icon name="trash" size={14} /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="row">
            {current && current.posts > 0 && <span className="hint">Has {current.posts} posts</span>}
            <button type="submit" className="btn btn--sm btn--primary" disabled={busy}>
              {current ? "Save" : "Create collection"}
            </button>
          </div>
        </div>
      </form>}
    </div>
  );
}
