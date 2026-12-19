"use client";

import { useEffect, useId, useRef, type ReactNode, type FormEvent } from "react";
import { Icon } from "@ctcd/ui/Icon";

export function LibraryDialog({ title, submit, busy, disabled, error, onClose, onSubmit, children }: {
  title: string;
  submit: string;
  busy: boolean;
  disabled?: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector("input")?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className="dialog library-dialog" aria-labelledby={id}
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <form onSubmit={onSubmit}>
        <header>
          <h2 id={id} className="dialog__title">{title}</h2>
          <button className="icon-btn icon-btn--ghost" type="button" aria-label="Close" disabled={busy} onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="dialog__body">{children}</div>
        {error && <p role="alert" className="notice notice--bad">{error}</p>}
        <footer className="dialog__foot">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn--primary" disabled={busy || disabled}>
            {busy && <span className="spinner" />}{submit}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
