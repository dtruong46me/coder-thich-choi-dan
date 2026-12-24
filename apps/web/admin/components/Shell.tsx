"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { canAccess, canCreate, type Access } from "@ctcd/core/auth/roles";
import type { AdminUser } from "@ctcd/core/types";
import { Brand } from "@ctcd/ui/Brand";
import { Icon, type IconName } from "@ctcd/ui/Icon";
import { ThemeToggle } from "@ctcd/ui/Theme";
import { refreshOnArrival } from "@/admin/lib/freshness";
import { AdminLink } from "./AdminLink";

type Props = {
  admin: AdminUser;
  webUrl: string;
  counts: { posts: number; pending: number };
  children: ReactNode;
};

export function Shell({ admin, webUrl, counts, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("admin.sidebar.collapsed") === "true");
    } catch { /* Storage may be disabled. */ }
  }, []);

  function toggleSidebar() {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem("admin.sidebar.collapsed", String(!collapsed));
    } catch { /* Keep the preference in memory. */ }
  }

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => refreshOnArrival(router, pathname), [router, pathname]);

  const items: { href: string; label: string; icon: IconName; access: Access; count?: number; badge?: number }[] = [
    { href: "/admin", label: "Dashboard", icon: "dashboard", access: "dashboard" },
    { href: "/admin/posts", label: "Posts", icon: "file", access: "posts", count: counts.posts },
    { href: "/admin/collections", label: "Collections & tags", icon: "folder", access: "collections" },
    { href: "/admin/comments", label: "Comments", icon: "comment", access: "moderate_comments", badge: counts.pending },
    { href: "/admin/settings", label: "Settings", icon: "gear", access: "member" },
  ];
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  return (
    <div className="shell" data-collapsed={collapsed || undefined}>
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(true)}>
          <Icon name="menu" size={18} />
        </button>
        <Brand name="Coder thich choi dan" href="/admin" small />
        <span className="grow" />
        <ThemeToggle />
      </header>

      {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside id="admin-sidebar" className="sidebar" data-open={open} aria-label="Admin navigation">
        <div className="sidebar__brand between">
          <Brand name="Coder thich choi dan" href="/admin" small />
          <button type="button" className="icon-btn icon-btn--ghost sidebar__toggle"
            aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed}
            aria-controls="admin-sidebar" onClick={toggleSidebar}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <rect x="2" y="4" width="20" height="16" rx="3" />
              <path d="M9 4v16" />
              <path d={collapsed ? "m14 9 3 3-3 3" : "m17 9-3 3 3 3"} />
            </svg>
          </button>
        </div>
        {canCreate(admin) && <AdminLink href="/admin/posts/new" className="btn btn--primary btn--block" title="New post" aria-label="New post">
          <Icon name="plus" /> <span>New post</span>
        </AdminLink>}
        <span className="sidebar__label">Manage</span>
        <nav className="side-nav">
          {items.filter((i) => canAccess(admin, i.access)).map((i) => (
            <AdminLink key={i.href} title={i.label} aria-label={i.badge ? `${i.label}, ${i.badge} waiting` : i.label} href={i.href} aria-current={active(i.href) ? "page" : undefined}>
              <Icon name={i.icon} size={17} />
              <span>{i.label}</span>
              {i.count !== undefined && <span className="side-nav__count">{i.count}</span>}
              {!!i.badge && (
                <span className="side-nav__badge" aria-label={`${i.badge} waiting`}>
                  {i.badge}
                </span>
              )}
            </AdminLink>
          ))}
        </nav>

        <div className="sidebar__foot">
          <nav className="side-nav">
            <a href={webUrl} title="View site" aria-label="View site" target="_blank" rel="noopener">
              <Icon name="external" size={17} /> <span>View site</span>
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
