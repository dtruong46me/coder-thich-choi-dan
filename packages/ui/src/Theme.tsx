"use client";

import { Icon } from "./Icon";

export function setTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch {}
}

export function ThemeToggle({ className = "icon-btn" }: { className?: string }) {
  const toggle = () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
  return (
    <button type="button" className={className} aria-label="Switch between light and dark theme" title="Theme" onClick={toggle}>
      <Icon name="sun" size={17} className="only-dark" />
      <Icon name="moon" size={17} className="only-light" />
    </button>
  );
}
