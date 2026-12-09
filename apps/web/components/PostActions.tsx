"use client";

import { useState } from "react";
import { Icon } from "@ctcd/ui/Icon";

/** Like button: POST /api/posts/[slug]/like toggles the like for this visitor. */
export function LikeButton({ slug, count, liked: initialLiked, enabled }: { slug: string; count: number; liked: boolean; enabled: boolean }) {
  const [liked, setLiked] = useState(initialLiked);
  const [n, setN] = useState(count);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    // optimistic update, rolled back if the request fails
    setLiked(!liked);
    setN(n + (liked ? -1 : 1));
    try {
      const res = await fetch(`/api/posts/${slug}/like`, { method: "POST" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { liked: boolean; count: number };
      setLiked(data.liked);
      setN(data.count);
    } catch {
      setLiked(liked);
      setN(n);
    } finally {
      setBusy(false);
    }
  };

  if (!enabled) return <span />;
  return (
    <button type="button" className="like-btn" aria-pressed={liked} aria-label={liked ? "Unlike this post" : "Like this post"} onClick={toggle} disabled={busy}>
      <Icon name="heart" size={17} filled={liked} />
      <span>{n}</span>
    </button>
  );
}

export function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href.split("#")[0]);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {}
      }}
    >
      <Icon name={copied ? "check" : "link"} />
      {copied ? "Link copied" : "Copy link"}
    </button>
  );
}
