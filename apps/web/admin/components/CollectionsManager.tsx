"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { slugify } from "@ctcd/core/format";
import { COLLECTION_ICONS, type AdminCollection, type CollectionIcon } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";

type Form = {
  name: string;
  slug: string;
  description: string;
  icon: CollectionIcon;
  visibility: "public" | "private";
  titlesPublic: boolean;
};

const blank: Form = { name: "", slug: "", description: "", icon: "folder", visibility: "public", titlesPublic: false };
const toForm = (c: AdminCollection): Form => ({
  name: c.name,
  slug: c.slug,
  description: c.description,
  icon: c.icon,
  visibility: c.visibility,
  titlesPublic: c.titlesPublic,
});

export function CollectionsManager({ collections }: { collections: AdminCollection[] }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [selected, setSelected] = useState<number | "new" | null>(null);
  const current = collections.find((collection) => collection.id === selected);
  const [form, setForm] = useState<Form>(blank);
  const [slugTouched, setSlugTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [dragTarget, setDragTarget] = useState<{ id: number; side: "before" | "after" } | null>(null);
  const dragging = useRef<number | null>(null);
  const busy = pending || refreshing;

  const openForm = (collection?: AdminCollection) => {
    setSelected(collection?.id ?? "new");
    setForm(collection ? toForm(collection) : blank);
    setSlugTouched(!!collection);
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => ({ ...f, [k]: v, ...(k === "name" && !slugTouched ? { slug: slugify(String(v)) } : {}) }));

  const commit = async (work: () => Promise<void>) => {
    setPending(true);
    try {
      await work();
      startRefresh(() => router.refresh());
    } catch (error) {
      toast((error as Error).message, "bad");
    } finally {
      setPending(false);
    }
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    void commit(async () => {
      if (current) {
        await api(`/collections/${current.id}`, "PATCH", form);
        toast("Collection saved");
      } else {
        await api("/collections", "POST", form);
        toast("Collection created");
      }
      setSelected(null);
    });
  };

  const remove = async (collection: AdminCollection) => {
    const body = collection.posts === 0 ? undefined : "Its posts will stay in Posts without a collection.";
    const ok = await confirm({
      title: `Delete “${collection.name}”?`,
      body,
      confirmLabel: "Delete collection",
      danger: true,
    });
    if (!ok) return;
    await commit(async () => {
      await api(`/collections/${collection.id}`, "DELETE");
      toast("Collection deleted");
      setSelected((id) => id === collection.id ? null : id);
    });
  };

  const move = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= collections.length) return;
    const ids = collections.map(({ id }) => id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    void commit(async () => {
      await api("/collections", "PATCH", { ids });
      toast("Collection order saved");
    });
  };

  const stopDrag = () => {
    dragging.current = null;
    setDragTarget(null);
  };

  const editForm = selected === null ? null : (
    <form className="panel collection-form" onSubmit={save}>
      <h3>{current ? `Edit “${current.name}”` : "New collection"}</h3>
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
      <details className="field">
        <summary>URL and icon</summary>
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
            Private<small>Only you can read posts in this collection.</small>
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
      <div className="row collection-form__actions">
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => setSelected(null)}>Cancel</button>
        <button type="submit" className="btn btn--sm btn--primary" disabled={busy}>
          {current ? "Save" : "Create collection"}
        </button>
      </div>
    </form>
  );

  return (
    <section className="card collection-workspace">
      <div className="panel__head collection-workspace__head">
        <h2>Collections</h2>
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => openForm()}>
          <Icon name="plus" size={14} /> New collection
        </button>
      </div>
      {selected === "new" && editForm}
      <ul className="collection-list">
        {collections.map((collection, index) => (
          <li key={collection.id}>
            <div
              className="collection-row"
              data-editing={selected === collection.id || undefined}
              data-drop={dragTarget?.id === collection.id ? dragTarget.side : undefined}
              onDragOver={(event) => {
                if (busy || dragging.current === null || dragging.current === index) {
                  setDragTarget(null);
                  return;
                }
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDragTarget({ id: collection.id, side: dragging.current < index ? "after" : "before" });
              }}
              onDrop={(event) => {
                if (dragging.current === null || busy) return;
                event.preventDefault();
                move(dragging.current, index);
                stopDrag();
              }}
            >
              <button
                type="button"
                className="icon-btn icon-btn--ghost collection-row__grip"
                aria-label={`Reorder ${collection.name}`}
                aria-keyshortcuts="ArrowUp ArrowDown"
                title="Drag to reorder or use the arrow keys"
                draggable={!busy && collections.length > 1}
                disabled={busy || collections.length < 2}
                onDragStart={(event) => {
                  dragging.current = index;
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", String(collection.id));
                  const row = event.currentTarget.closest(".collection-row");
                  if (row) event.dataTransfer.setDragImage(row, 20, 20);
                }}
                onDragEnd={stopDrag}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  event.preventDefault();
                  move(index, index + (event.key === "ArrowUp" ? -1 : 1));
                }}
              >
                <Icon name="grip" size={17} />
              </button>
              <Icon name={collection.icon} className="collection-row__icon" />
              <div className="collection-row__name">
                <b>{collection.name}</b>
                <small>
                  {collection.posts} {collection.posts === 1 ? "post" : "posts"} ·{" "}
                  {collection.visibility === "public" ? "Public" : collection.titlesPublic ? "Private, titles visible" : "Private"}
                </small>
              </div>
              <div className="row collection-row__actions">
                <button type="button" className="btn btn--sm" disabled={busy} aria-expanded={selected === collection.id} aria-label={`Edit ${collection.name}`} onClick={() => openForm(collection)}>
                  <Icon name="pencil" size={14} /> Edit
                </button>
                <button type="button" className="icon-btn icon-btn--ghost collection-row__delete" disabled={busy} aria-label={`Delete ${collection.name}`} title="Delete collection" onClick={() => void remove(collection)}>
                  <Icon name="trash" size={16} />
                </button>
              </div>
            </div>
            {selected === collection.id && editForm}
          </li>
        ))}
        {collections.length === 0 && selected !== "new" && <li className="empty">No collections yet.</li>}
      </ul>
    </section>
  );
}
