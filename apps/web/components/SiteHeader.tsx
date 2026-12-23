"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@ctcd/ui/Brand";
import { Icon } from "@ctcd/ui/Icon";
import { ThemeToggle } from "@ctcd/ui/Theme";
import { CommandPalette } from "./CommandPalette";
import { IntentLink } from "./IntentLink";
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
        const localSearch = e.key === "/" && !document.querySelector("dialog[open]") && document.getElementById("blog-search");
        if (localSearch) localSearch.focus();
        else setDialog("posts");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nav = LINKS.map((l) => (
    <IntentLink
      key={l.href}
      href={l.href}
      prefetch={pathname === "/" && (l.href === "/blog" || l.href === "/diary") ? true : null}
      aria-current={isActive(pathname, l.href) ? "page" : undefined}
    >
      {l.label}
    </IntentLink>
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
            <Icon name="search" size={19} />
          </button>
          <button type="button" className="icon-btn command-trigger" aria-label="Open site shortcuts" aria-keyshortcuts=":" title="Site shortcuts (:)" onClick={() => setDialog("shortcuts")}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <rect x="2" y="5" width="20" height="14" rx="3" />
              <path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M9 15h6" />
            </svg>
          </button>
          <LangMenu />
          <ThemeToggle />
          {signInHref && <a className="btn btn--sm header-sign-in" href={signInHref} aria-label="Sign in">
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
        {signInHref && <a className="mobile-sign-in" href={signInHref}>Sign in</a>}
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
