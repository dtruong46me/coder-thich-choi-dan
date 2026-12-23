"use client";

import { useEffect, useRef, useState } from "react";
import type { ImageFields } from "@ctcd/core/image-markdown";
import { Icon } from "@ctcd/ui/Icon";
import { uploadImage } from "@/admin/lib/upload";
import { LibraryDialog } from "./LibraryDialog";

export type ImageRequest = {
  target: "body" | "cover";
  start: number;
  end: number;
  file?: File;
  link?: string;
  existing?: ImageFields;
  /** Set by the block editor, which places the image itself. */
  apply?: (fields: ImageFields) => void;
};

function imageUrl(value: string) {
  const raw = value.trim();
  try {
    const url = new URL(raw, location.origin);
    if (url.username || url.password || raw.includes("\\")) return "";
    if (/^\/(?!\/)/.test(raw)) return url.pathname + url.search + url.hash;
    return /^https:\/\//i.test(raw) ? url.href : "";
  } catch {
    return "";
  }
}

export function ImageDialog({ request, onClose, onInsert }: {
  request: ImageRequest;
  onClose: () => void;
  onInsert: (fields: ImageFields) => void;
}) {
  const { existing, target } = request;
  const [mode, setMode] = useState<"upload" | "link">(request.file || !(request.link || existing) ? "upload" : "link");
  const [link, setLink] = useState(request.link ?? existing?.url ?? "");
  const [file, setFile] = useState(request.file);
  const [localUrl, setLocalUrl] = useState("");
  const [alt, setAlt] = useState(existing?.alt ?? "");
  const [caption, setCaption] = useState(existing?.caption ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState("");
  const [failed, setFailed] = useState("");
  const [dragging, setDragging] = useState(false);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const upload = mode === "upload";
  const src = upload ? localUrl : imageUrl(link);
  const ready = !!src && loaded === src && failed !== src;
  const message = error || (src && failed === src ? "Could not load this image. Check the file or use a direct image URL."
    : !upload && link.trim() && !src ? "Use an HTTPS image URL or a local /images/ path." : "");

  useEffect(() => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 25_000_000) {
      setError("Choose a JPEG, PNG or WebP file up to 25 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!upload) input.current?.focus();
    else chooseButton.current?.focus();
  }, [upload]);

  function choose(next: File) {
    if (busy) return;
    setMode("upload");
    setError("");
    setLocalUrl("");
    setFile(next);
  }

  async function insert() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      const url = upload && file ? await uploadImage(file) : src;
      onInsert({ url, alt: alt.trim(), caption: caption.trim() });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <LibraryDialog title={target === "cover" ? "Cover image" : existing ? "Edit image" : "Insert image"}
      submit={busy ? "Uploading…" : target === "cover" ? "Set cover" : existing ? "Update image" : "Insert image"}
      busy={busy} disabled={!ready} error={message} onClose={onClose}
      onSubmit={e => { e.preventDefault(); void insert(); }}>
      <fieldset className="image-picker" disabled={busy}
        onPaste={e => {
          const pasted = e.clipboardData.files[0];
          if (pasted) { e.preventDefault(); choose(pasted); }
        }}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
        onDrop={e => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer.files[0];
          if (dropped) choose(dropped);
        }} data-dragging={dragging}>
        <div className="segmented" role="group" aria-label="Image source">
          <button type="button" aria-pressed={upload} onClick={() => { setMode("upload"); setError(""); }}>
            <Icon name="upload" size={15} /> Upload
          </button>
          <button type="button" aria-pressed={!upload} onClick={() => { setMode("link"); setError(""); }}>
            <Icon name="link" size={15} /> Paste link
          </button>
        </div>
        <input ref={picker} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
          const next = e.target.files?.[0];
          e.target.value = "";
          if (next) choose(next);
        }} />
        {upload ? (
          <button type="button" ref={chooseButton} className="image-choose" onClick={() => picker.current?.click()}>
            <Icon name="image" size={24} />
            <b>{file ? "Choose another image" : "Choose an image"}</b>
            <span>Drop or paste a file · JPEG, PNG, WebP · 25 MB max</span>
          </button>
        ) : (
          <label className="field">
            <span className="label">Image URL</span>
            <input ref={input} className="input" inputMode="url" autoComplete="off" placeholder="https://example.com/photo.jpg"
              value={link} onChange={e => { setLink(e.target.value); setError(""); }} />
          </label>
        )}
        {src && <img key={src} className="image-sample" alt="Image preview" src={src} referrerPolicy="no-referrer"
          hidden={!ready} onLoad={() => { setLoaded(src); setFailed(""); }} onError={() => setFailed(src)} />}
        {src && !ready && failed !== src && <span role="status" className="hint">Loading preview…</span>}
        {upload && <p className="hint">Uploads are public to anyone with the link, including images in drafts and private posts.</p>}
        <label className="field">
          <span className="label">Alt text</span>
          <input className="input" maxLength={300} placeholder="Describe the image for screen readers" value={alt} onChange={e => setAlt(e.target.value)} />
        </label>
        <label className="field">
          <span className="label">Caption</span>
          <input className="input" maxLength={300} placeholder="Optional text below the image" value={caption} onChange={e => setCaption(e.target.value)} />
        </label>
      </fieldset>
    </LibraryDialog>
  );
}
