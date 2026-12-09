"use client";

// Toasts and confirm dialogs. Wrap the app in <FeedbackProvider>, then:
//   const { toast, confirm } = useFeedback();
//   toast("Saved");  toast("Could not save", "bad");
//   if (await confirm({ title: "Delete post?", body: "…", danger: true })) …
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

type Tone = "default" | "bad";
type ConfirmOptions = { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean };
type Ctx = { toast: (msg: string, tone?: Tone) => void; confirm: (o: ConfirmOptions) => Promise<boolean> };

const FeedbackContext = createContext<Ctx | null>(null);

export function useFeedback(): Ctx {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useFeedback needs <FeedbackProvider> above it.");
  return ctx;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; tone: Tone }[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const nextId = useRef(0);
  const ref = useRef<HTMLDialogElement>(null);

  const toast = useCallback((msg: string, tone: Tone = "default") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-3), { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "bad" ? 6000 : 3000);
  }, []);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setDialog({ ...o, resolve })), []);

  useEffect(() => {
    if (dialog && ref.current && !ref.current.open) ref.current.showModal();
  }, [dialog]);

  const close = (v: boolean) => {
    dialog?.resolve(v);
    ref.current?.close();
    setDialog(null);
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={t.tone === "bad" ? "toast toast--bad" : "toast"}>
            <Icon name={t.tone === "bad" ? "alert" : "check"} size={16} />
            {t.msg}
          </div>
        ))}
      </div>
      <dialog ref={ref} className="dialog" onCancel={() => close(false)} aria-labelledby="confirm-title">
        {dialog && (
          <>
            <div className="dialog__body">
              <h2 id="confirm-title" className="dialog__title">{dialog.title}</h2>
              {dialog.body && <div className="muted" style={{ fontSize: 14 }}>{dialog.body}</div>}
            </div>
            <div className="dialog__foot">
              <button type="button" className="btn btn--sm" onClick={() => close(false)}>
                Cancel
              </button>
              <button
                type="button"
                className={dialog.danger ? "btn btn--sm btn--danger-solid" : "btn btn--sm btn--primary"}
                onClick={() => close(true)}
                autoFocus
              >
                {dialog.confirmLabel ?? "Confirm"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </FeedbackContext.Provider>
  );
}
