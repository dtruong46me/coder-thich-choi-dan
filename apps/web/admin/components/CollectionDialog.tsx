"use client";

import { useState, type FormEvent } from "react";
import { slugify } from "@ctcd/core/format";
import { COLLECTION_ICONS, type AdminCollection, type CollectionIcon } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";
import { LibraryDialog } from "./LibraryDialog";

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

/** Creates a collection, or edits the one given. */
export function CollectionDialog({ collection, onClose, onSaved }: {
  collection?: AdminCollection;
  onClose: () => void;
  onSaved: (saved: { id: number; name: string; private: boolean }) => void;
}) {
  const { toast, confirm } = useFeedback();
  const [form, setForm] = useState<Form>(collection ? toForm(collection) : blank);
  const [slugTouched, setSlugTouched] = useState(!!collection);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => ({ ...f, [k]: v, ...(k === "name" && !slugTouched ? { slug: slugify(String(v)) } : {}) }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const { posts = 0, visibility } = collection ?? {};
    if (posts > 0 && visibility === "public" && form.visibility === "private" && !(await confirm({
      title: "Make this collection private?",
      body: `Its ${posts === 1 ? "post becomes" : `${posts} posts become`} private too, and will stay private if you make the collection public again.`,
      confirmLabel: "Make private",
    }))) return;
    setBusy(true);
    setError("");
    try {
      const { id } = collection ? (await api(`/collections/${collection.id}`, "PATCH", form), collection)
        : await api<{ id: number }>("/collections", "POST", form);
      toast(collection ? "Collection saved" : "Collection created");
      onSaved({ id, name: form.name.trim(), private: form.visibility === "private" });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <LibraryDialog title={collection ? "Edit collection" : "New collection"}
      submit={collection ? "Save changes" : "Create collection"} busy={busy} error={error} onClose={onClose} onSubmit={save}>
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
      <div className="field">
        <label htmlFor="cs" className="label">URL slug</label>
        <input id="cs" className="input input--mono" value={form.slug}
          onChange={event => { setSlugTouched(true); set("slug", slugify(event.target.value)); }} />
      </div>
      <fieldset className="library-icons">
        <legend className="label">Icon</legend>
        {COLLECTION_ICONS.map(icon => (
          <label key={icon} title={icon}>
            <input type="radio" className="sr-only" name="icon" aria-label={icon}
              checked={form.icon === icon} onChange={() => set("icon", icon)} />
            <Icon name={icon} size={19} />
          </label>
        ))}
      </fieldset>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <legend className="label" style={{ marginBottom: 10 }}>
          Who can read its posts
        </legend>
        <label className="check">
          <input type="radio" name="vis" checked={form.visibility === "public"} onChange={() => set("visibility", "public")} />
          <span>
            Public<small>{collection?.visibility === "private" ? "Its posts stay private until you change them one by one." : "Each post keeps its own visibility."}</small>
          </span>
        </label>
        <label className="check">
          <input type="radio" name="vis" checked={form.visibility === "private"} onChange={() => set("visibility", "private")} />
          <span>
            Private<small>Every post in it is private. Only members with access can read them.</small>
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
    </LibraryDialog>
  );
}
