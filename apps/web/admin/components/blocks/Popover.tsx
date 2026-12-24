"use client";

import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from "react";

/** Where the popover belongs, measured again whenever the page moves. */
export type Anchor = () => { left: number; right: number; top: number; bottom: number };

const MAX_HEIGHT = 380;
const GAP = 8;

/**
 * Floating box next to `anchor`; on a phone, a sheet across the visible part of the screen.
 * Room is measured with visualViewport because the iOS keyboard covers the page without
 * resizing it. Scrolling moves the box and never closes it: iOS scrolls by itself when the
 * keyboard opens. Rendered in <body>, because a container query on an ancestor would become
 * the reference for position: fixed in some browsers.
 */
export function Popover({ anchor, onClose, end = false, className = "", children, ...rest }: { anchor: Anchor; onClose: () => void; /** Line up the right edges. */ end?: boolean } & HTMLAttributes<HTMLDivElement>) {
  const box = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  const close = useEffectEvent(onClose);
  const place = useEffectEvent(() => {
    const el = box.current;
    if (!el) return;
    const view = window.visualViewport;
    const top = (view?.offsetTop ?? 0) + GAP;
    const left = (view?.offsetLeft ?? 0) + GAP;
    const width = (view?.width ?? window.innerWidth) - 2 * GAP;
    const height = (view?.height ?? window.innerHeight) - 2 * GAP;
    const at = anchor();
    const content = el.scrollHeight + 2;
    let next: CSSProperties;
    if (width < 600) {
      const maxHeight = Math.min(MAX_HEIGHT, height * 0.55);
      const low = top + height - Math.min(content, maxHeight);
      // At the bottom, unless that would hide the line being typed on.
      next = { left, width, maxHeight, top: at.bottom > low && at.top - top > top + height - at.bottom ? top : low };
    } else {
      const below = top + height - at.bottom - 6;
      const above = at.top - top - 6;
      const up = below < 260 && above > below;
      const maxHeight = Math.min(MAX_HEIGHT, Math.max(180, up ? above : below));
      next = { left: Math.max(left, Math.min(end ? at.right - el.offsetWidth : at.left, left + width - el.offsetWidth)), maxHeight, top: up ? at.top - Math.min(content, maxHeight) - 6 : at.bottom + 6 };
    }
    setStyle((old) => ((["left", "top", "width", "maxHeight"] as const).every((k) => old[k] === next[k]) ? old : next));
  });

  // After every render: the list gets shorter while searching.
  useLayoutEffect(() => { place(); });
  useEffect(() => {
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) close(); };
    const move = (e: Event) => { if (!(e.target instanceof Node && box.current?.contains(e.target))) place(); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const view = window.visualViewport;
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", move, true);
    window.addEventListener("resize", move);
    view?.addEventListener("scroll", move);
    view?.addEventListener("resize", move);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", move, true);
      window.removeEventListener("resize", move);
      view?.removeEventListener("scroll", move);
      view?.removeEventListener("resize", move);
    };
  }, []);

  return createPortal(<div ref={box} {...rest} className={`bk-menu ${className}`} style={style}>{children}</div>, document.body);
}
