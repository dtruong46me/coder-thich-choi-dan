"use client";

import { useState } from "react";
import { Icon } from "@ctcd/ui/Icon";

export function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="icon-btn copy-link"
      aria-label={copied ? "Link copied" : "Copy link"}
      title="Copy link"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href.split("#")[0]);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {}
      }}
    >
      <Icon name={copied ? "check" : "link"} size={17} />
      <span role="status">{copied ? "Copied" : ""}</span>
    </button>
  );
}
