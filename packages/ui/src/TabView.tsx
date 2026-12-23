"use client";

import { useId, useState, type ReactNode } from "react";

/** Tab strip. Every panel stays in the page, so hidden tabs are still searchable by crawlers. */
export function TabView({ tabs, className = "" }: { tabs: { title: string; content: ReactNode }[]; className?: string }) {
  const [active, setActive] = useState(0);
  const id = useId();
  const current = Math.min(active, tabs.length - 1);
  return (
    <div className={`tabview ${className}`}>
      <div role="tablist" className="tabview__list" onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const next = (current + step + tabs.length) % tabs.length;
        setActive(next);
        e.currentTarget.querySelectorAll("button")[next]?.focus();
      }}>
        {tabs.map((tab, i) => (
          <button key={i} type="button" role="tab" id={`${id}-t${i}`} aria-controls={`${id}-p${i}`} aria-selected={i === current}
            tabIndex={i === current ? 0 : -1} onClick={() => setActive(i)}>
            {tab.title || `Tab ${i + 1}`}
          </button>
        ))}
      </div>
      {tabs.map((tab, i) => (
        <div key={i} role="tabpanel" id={`${id}-p${i}`} aria-labelledby={`${id}-t${i}`} hidden={i !== current}>{tab.content}</div>
      ))}
    </div>
  );
}
