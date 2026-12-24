"use client";

import { useState } from "react";
import { Icon } from "@ctcd/ui/Icon";
import { Menu } from "@ctcd/ui/Menu";

function useCopyLink() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split("#")[0]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      return true;
    } catch {
      return false;
    }
  };
  return { copied, copy };
}

function CopyLinkButton() {
  const { copied, copy } = useCopyLink();
  return (
    <button type="button" className="icon-btn copy-link" aria-label={copied ? "Link copied" : "Copy link"} title="Copy link" onClick={copy}>
      <Icon name={copied ? "check" : "link"} size={17} />
      <span role="status">{copied ? "Copied" : ""}</span>
    </button>
  );
}

/** Buttons beside a post's title. Several of them share one "more" button on phones. */
export function PostActions({ editHref }: { editHref?: string }) {
  const { copied, copy } = useCopyLink();
  if (!editHref) return <CopyLinkButton />;
  return (
    <>
      <div className="post-actions__buttons">
        <a href={editHref} className="icon-btn" aria-label="Edit post" title="Edit post"><Icon name="pencil" size={17} /></a>
        <CopyLinkButton />
      </div>
      <div className="post-actions__more">
        <Menu trigger={(props) => <button type="button" className="icon-btn" aria-label="Post actions" title="Post actions" {...props}><Icon name="moreVertical" size={18} /></button>}>
          {(close) => <>
            <a role="menuitem" className="menu-item" href={editHref}><Icon name="pencil" size={16} /> Edit post</a>
            <button type="button" role="menuitem" className="menu-item" onClick={async () => { if (await copy()) setTimeout(close, 900); }}>
              <Icon name={copied ? "check" : "link"} size={16} /> <span role="status">{copied ? "Copied" : "Copy link"}</span>
            </button>
          </>}
        </Menu>
      </div>
    </>
  );
}
