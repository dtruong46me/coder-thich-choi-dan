"use client";

import { Icon } from "./Icon";

export function ThemeToggle({ className = "icon-btn" }: { className?: string }) {
  const toggle = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
  };
  return (
    <button type="button" className={className} aria-label="Switch between light and dark theme" title="Theme" onClick={toggle}>
      <Icon name="sun" size={17} className="only-dark" />
      <Icon name="moon" size={17} className="only-light" />
    </button>
  );
}
