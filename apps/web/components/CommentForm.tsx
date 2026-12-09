"use client";

import { useState } from "react";

/** Posts to /api/posts/[slug]/comments. New comments usually wait for approval. */
export function CommentForm({ slug, allowAnonymous }: { slug: string; allowAnonymous: boolean }) {
  const [anon, setAnon] = useState(allowAnonymous);
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" | "error"; msg?: string }>({ kind: "idle" });

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setState({ kind: "sending" });
    try {
      const res = await fetch(`/api/posts/${slug}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: anon ? null : data.get("name"), body: data.get("body") }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? "Could not send your comment.");
      form.reset();
      setState({
        kind: "sent",
        msg: out.status === "approved" ? "Thanks! Your comment is live (refresh to see it)." : "Thanks! Your comment will appear after it is approved.",
      });
    } catch (err) {
      setState({ kind: "error", msg: (err as Error).message });
    }
  };

  return (
    <form className="card comment-form" onSubmit={onSubmit}>
      <div className="between" style={{ alignItems: "baseline" }}>
        <h3 style={{ fontSize: 15, fontWeight: 600 }}>Leave a comment</h3>
        <span className="hint">
          <span aria-hidden="true" className="req">*</span> required
        </span>
      </div>

      {allowAnonymous && (
        <label className="check">
          <input type="checkbox" checked={anon} onChange={() => setAnon(!anon)} />
          Comment anonymously
        </label>
      )}

      {!anon && (
        <div className="field">
          <label htmlFor="cname" className="label">
            Display name<span aria-hidden="true" className="req">*</span>
          </label>
          <input id="cname" name="name" className="input" required maxLength={64} autoComplete="nickname" />
        </div>
      )}

      <div className="field">
        <label htmlFor="ctext" className="label">
          Comment<span aria-hidden="true" className="req">*</span>
        </label>
        <textarea id="ctext" name="body" rows={4} className="input" required maxLength={3000} placeholder="What do you think?" />
      </div>

      <div className="between">
        <span className={state.kind === "error" ? "error-text" : "hint"} role="status">
          {state.msg ??
            (anon ? 'You will appear as "Anonymous". No account or email needed.' : "Your name will be shown publicly.")}
        </span>
        <button type="submit" className="btn btn--primary" disabled={state.kind === "sending"}>
          {state.kind === "sending" && <span className="spinner" />}
          Post comment
        </button>
      </div>
    </form>
  );
}
