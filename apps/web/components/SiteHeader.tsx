"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@ctcd/ui/Brand";
import { Icon } from "@ctcd/ui/Icon";
import { ThemeToggle } from "@ctcd/ui/Theme";
import { LangMenu } from "./LangMenu";
import { SearchDialog } from "./SearchDialog";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/blog", label: "Blog" },
  { href: "/collections", label: "Collections" },
  { href: "/diary", label: "Diary" },
  { href: "/about", label: "About" },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export function SiteHeader({ siteName }: { siteName: string }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  // ⌘K / Ctrl+K anywhere, or "/" when not typing, opens search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nav = LINKS.map((l) => (
    <Link key={l.href} href={l.href} aria-current={isActive(pathname, l.href) ? "page" : undefined}>
      {l.label}
    </Link>
  ));

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Brand name={siteName} />
        <nav aria-label="Main" className="nav">
          {nav}
        </nav>
        <div className="header-tools">
          <button type="button" className="search-btn" aria-label="Search posts" onClick={() => setSearchOpen(true)}>
            <Icon name="search" />
            <span>Search…</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
          <LangMenu />
          <ThemeToggle />
          <button
            type="button"
            className="icon-btn menu-toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Icon name={menuOpen ? "x" : "menu"} size={18} />
          </button>
        </div>
      </div>
      <nav id="mobile-nav" aria-label="Main" className="mobile-nav" data-open={menuOpen}>
        {nav}
      </nav>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
