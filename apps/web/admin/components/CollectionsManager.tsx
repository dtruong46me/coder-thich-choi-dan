"use client";

import { useRouter } from "next/navigation";
import { CollectionDialog } from "./CollectionDialog";
import { PageHeader } from "./PageHeader";
import { useRef, useState, useTransition } from "react";
import type { AdminCollection } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";

export function CollectionsManager({ collections, children }: { collections: AdminCollection[]; children: React.ReactNode }) {
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const [selected, setSelected] = useState<number | "new" | null>(null);
  const current = collections.find((collection) => collection.id === selected);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [dragTarget, setDragTarget] = useState<{ id: number; side: "before" | "after" } | null>(null);
  const dragging = useRef<number | null>(null);
  const busy = pending || refreshing;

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

  return (
    <div className="library-page">
      <PageHeader title="Collections & tags" description="Group posts into collections, and label them with tags and types."
        actions={<button type="button" className="btn btn--primary" aria-haspopup="dialog" disabled={busy} onClick={() => setSelected("new")}>
          <Icon name="plus" size={17} /> New collection
        </button>} />
      {selected !== null && <CollectionDialog collection={current} onClose={() => setSelected(null)}
        onSaved={() => { setSelected(null); startRefresh(() => router.refresh()); }} />}
      <div className="collections-tags-layout">
        <section className="card collection-workspace">
          <div className="library-heading">
            <h2>Collections</h2>
            <span>{collections.length} {collections.length === 1 ? "collection" : "collections"}</span>
          </div>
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
                    <button type="button" className="btn btn--sm" disabled={busy} aria-haspopup="dialog" aria-label={`Edit ${collection.name}`} onClick={() => setSelected(collection.id)}>
                      <Icon name="pencil" size={14} /> <span>Edit</span>
                    </button>
                    <button type="button" className="icon-btn icon-btn--ghost collection-row__delete" disabled={busy} aria-label={`Delete ${collection.name}`} title="Delete collection" onClick={() => void remove(collection)}>
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
            {collections.length === 0 && <li className="empty">No collections yet.</li>}
          </ul>
        </section>
        <div className="stack">{children}</div>
      </div>
    </div>
  );
}
