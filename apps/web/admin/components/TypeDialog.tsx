"use client";

import { useState, type FormEvent } from "react";
import { useFeedback } from "@ctcd/ui/feedback";
import { api } from "@/admin/lib/client";
import { LibraryDialog } from "./LibraryDialog";

/** Adds a post type without leaving the editor. Renaming and deleting are on the Collections & tags page. */
export function TypeDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (name: string) => void }) {
  const { toast } = useFeedback();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { name } = await api<{ name: string }>("/types", "POST", { name: value });
      toast("Type created");
      onSaved(name);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <LibraryDialog title="New type" submit="Create type" busy={busy} error={error} onClose={onClose} onSubmit={save}>
      <label className="field">
        <span className="label">Name</span>
        <input className="input" required maxLength={40} placeholder="Book review" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <p className="hint">Rename or delete types in Collections &amp; tags.</p>
    </LibraryDialog>
  );
}
