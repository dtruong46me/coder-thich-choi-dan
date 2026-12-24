"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@ctcd/ui/Icon";

type Items = { id: string; text: string }[];

/** Links to the sections, with the one being read marked. */
function Sections({ items, onPick }: { items: Items; onPick?: () => void }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  return (
    <>
      <h2 className="section-label">In this post</h2>
      <ol>
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} aria-current={active === i.id ? "true" : undefined} onClick={onPick}>
              {i.text}
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}

/** "In this post" beside the article, on wide screens. */
export const Toc = ({ items }: { items: Items }) => <aside aria-label="On this page" className="toc"><Sections items={items} /></aside>;

/** The same list on small screens: a button level with the date, which then stays under the header while reading. */
export function TocMenu({ items }: { items: Items }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <aside aria-label="On this page" className="toc-menu" ref={root}>
      <button ref={button} type="button" className="icon-btn" aria-label="In this post" title="In this post" aria-expanded={open} aria-controls="toc-list" onClick={() => setOpen(!open)}>
        <Icon name="list" size={19} />
      </button>
      <div id="toc-list" className="toc toc-menu__panel" hidden={!open}>
        <Sections items={items} onPick={() => setOpen(false)} />
      </div>
    </aside>
  );
}

/**
 * Thin bar at the top of the window showing how far through the article you are.
 * CSS ties it to the scroll position (site.css), so it moves with the finger even when scripts are busy.
 * Scripts only say how much of the page comes after the article, and move the bar in browsers without that CSS.
 */
export function ReadingProgress({ targetId }: { targetId: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const article = document.getElementById(targetId);
    const element = bar.current;
    if (!article || !element) return;
    const page = document.documentElement;
    const inCss = CSS.supports("animation-timeline: scroll()");
    let end = 0;
    let frame = 0;
    const move = () => {
      frame = 0;
      element.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / end))})`;
    };
    const onScroll = () => { frame ||= requestAnimationFrame(move); };
    // Measured when sizes change, never while scrolling. clientHeight ignores the phone's collapsing address bar.
    const measure = () => {
      const bottom = article.getBoundingClientRect().bottom + window.scrollY;
      end = bottom - page.clientHeight;
      element.hidden = end <= 0; // the whole article fits on the screen
      element.style.setProperty("--after", `${Math.max(0, Math.round(page.scrollHeight - bottom))}px`);
      if (!inCss) onScroll();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(article);
    observer.observe(document.body);
    if (!inCss) window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [targetId]);
  return <div ref={bar} className="reading-progress" aria-hidden="true" hidden />;
}
