"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@ctcd/ui/Brand";
import { Icon } from "@ctcd/ui/Icon";
import { ThemeToggle } from "@ctcd/ui/Theme";
import { CommandPalette } from "./CommandPalette";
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

export function SiteHeader({ siteName, signInHref }: { siteName: string; signInHref?: string }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<"posts" | "shortcuts" | null>(null);
  const [searchShortcut, setSearchShortcut] = useState("Ctrl + K");

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    if (/Macintosh|Mac OS X/.test(navigator.userAgent)) setSearchShortcut("⌘ + K");
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const target = e.target;
      const typing = target instanceof HTMLElement && (target.isContentEditable || !!target.closest("input, textarea, select"));
      const emptyTerminal = target instanceof HTMLInputElement && target.dataset.siteTerminal !== undefined && !target.value;
      if (e.key === ":" && !e.metaKey && !e.ctrlKey && !e.altKey && (!typing || emptyTerminal)) {
        if (target instanceof HTMLElement && target.closest("dialog[open]")) return;
        e.preventDefault();
        setDialog("shortcuts");
      } else if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setDialog("posts");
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
          <button
            type="button"
            className="search-btn"
            aria-label="Search blog posts"
            aria-keyshortcuts="Control+K Meta+K"
            title={`${searchShortcut} to search blog posts`}
            onClick={() => setDialog("posts")}
          >
            <Icon name="search" />
            <span>Search blog posts</span>
            <kbd className="kbd">{searchShortcut}</kbd>
          </button>
          <button type="button" className="icon-btn command-trigger" aria-label="Open site shortcuts" aria-keyshortcuts=":" title="Site shortcuts (:)" onClick={() => setDialog("shortcuts")}>
            <span aria-hidden="true">:</span>
          </button>
          <LangMenu />
          <ThemeToggle />
          {signInHref && <a className="btn btn--sm header-sign-in" href={signInHref} aria-label="Sign in">
            <Icon name="user" size={15} />
            <span>Sign in</span>
          </a>}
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
        <button type="button" className="mobile-command-trigger" onClick={() => {
          setMenuOpen(false);
          setDialog("shortcuts");
        }}>Site shortcuts <kbd className="kbd">:</kbd></button>
      </nav>
      <SearchDialog open={dialog === "posts"} onClose={() => setDialog((current) => current === "posts" ? null : current)} />
      <CommandPalette open={dialog === "shortcuts"} onClose={() => setDialog((current) => current === "shortcuts" ? null : current)} />
    </header>
  );
}
