"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Dropdown menu. `trigger` receives the props for the toggle button; children receive
 * `close` so items can shut the menu after acting.
 *
 * The menu is positioned against the window (position: fixed), so it is never clipped
 * by a scrolling table, and opens upward when there is no room below.
 */
export function Menu({
  trigger,
  children,
}: {
  trigger: (props: { onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "menu" }) => ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({});
  const anchor = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !anchor.current) return;
    const r = anchor.current.getBoundingClientRect();
    const h = menu.current?.offsetHeight ?? 280;
    const below = window.innerHeight - r.bottom;
    const width = menu.current?.offsetWidth ?? 0;
    const right = Math.max(8, window.innerWidth - Math.max(r.right, width + 8));
    setStyle(
      below < h + 12 && r.top > below
        ? { position: "fixed", right, bottom: window.innerHeight - r.top + 6, top: "auto" }
        : { position: "fixed", right, top: r.bottom + 6 },
    );
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!anchor.current?.contains(t) && !menu.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <div className="menu-anchor" ref={anchor}>
      {trigger({ onClick: () => setOpen(!open), "aria-expanded": open, "aria-haspopup": "menu" })}
      {open && (
        <div role="menu" className="menu" ref={menu} style={style}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
