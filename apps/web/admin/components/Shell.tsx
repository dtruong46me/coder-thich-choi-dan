"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { canAccess, canCreate, type Access } from "@ctcd/core/auth/roles";
import type { AdminUser } from "@ctcd/core/types";
import { Brand } from "@ctcd/ui/Brand";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { ThemeToggle } from "@ctcd/ui/Theme";

type Props = {
  admin: AdminUser;
  webUrl: string;
  counts: { posts: number; pending: number };
  children: ReactNode;
};

export function Shell({ admin, webUrl, counts, children }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const items: { href: string; label: string; icon: IconName; access: Access; count?: number; badge?: number }[] = [
    { href: "/admin", label: "Dashboard", icon: "dashboard", access: "dashboard" },
    { href: "/admin/posts", label: "Posts", icon: "file", access: "posts", count: counts.posts },
    { href: "/admin/collections", label: "Collections & tags", icon: "folder", access: "collections" },
    { href: "/admin/comments", label: "Comments", icon: "comment", access: "moderate_comments", badge: counts.pending },
    { href: "/admin/settings", label: "Settings", icon: "gear", access: "member" },
  ];
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  return (
    <div className="shell">
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(true)}>
          <Icon name="menu" size={18} />
        </button>
        <Brand name="Admin" href="/admin" small />
        <span className="grow" />
        <ThemeToggle />
      </header>

      {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside className="sidebar" data-open={open} aria-label="Admin navigation">
        <div className="sidebar__brand between">
          <Brand name="Coder thích chơi đàn" href="/admin" small />
        </div>
        {canCreate(admin) && <Link href="/admin/posts/new" className="btn btn--primary btn--block">
          <Icon name="plus" /> New post
        </Link>}
        <span className="sidebar__label">Manage</span>
        <nav className="side-nav">
          {items.filter((i) => canAccess(admin, i.access)).map((i) => (
            <Link key={i.href} href={i.href} aria-current={active(i.href) ? "page" : undefined}>
              <Icon name={i.icon} size={17} />
              <span>{i.label}</span>
              {i.count !== undefined && <span className="side-nav__count">{i.count}</span>}
              {!!i.badge && (
                <span className="side-nav__badge" aria-label={`${i.badge} waiting`}>
                  {i.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="sidebar__foot">
          <nav className="side-nav">
            <a href={webUrl} target="_blank" rel="noopener">
              <Icon name="external" size={17} /> View site
            </a>
          </nav>
          <div className="user-chip">
            <span className="avatar avatar--accent" aria-hidden="true">
              {admin.picture ? <img src={admin.picture} alt="" referrerPolicy="no-referrer" /> : (admin.name || admin.email)[0].toUpperCase()}
            </span>
            <span className="grow">
              <b>{admin.name || admin.roleName}</b>
              <small>{admin.email}</small>
            </span>
            <ThemeToggle className="icon-btn icon-btn--ghost" />
            <form method="post" action="/api/admin/auth/logout">
              <button type="submit" className="icon-btn icon-btn--ghost" aria-label="Sign out" title="Sign out">
                <Icon name="logout" size={16} />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main className="main">{children}</main>
    </div>
  );
}
