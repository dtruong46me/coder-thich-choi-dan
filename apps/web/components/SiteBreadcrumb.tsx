"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@ctcd/ui/Icon";

/** Pages that list other pages: where "back" may lead. */
const LISTS: Record<string, string> = { "/": "Home", "/blog": "Blog", "/collections": "Collections", "/diary": "Diary" };

/** The list the reader came from, otherwise the parent page. */
function backTo(pathname: string, previous: string | null) {
  if (pathname.split("/").length === 2) return "/";
  if (previous && (previous in LISTS || previous.startsWith("/collections/"))) return previous;
  return pathname.slice(0, pathname.lastIndexOf("/")) || "/";
}

export function SiteBreadcrumb() {
  const pathname = usePathname();
  const last = useRef(pathname);
  const [previous, setPrevious] = useState<string | null>(null);
  useEffect(() => {
    if (last.current === pathname) return;
    setPrevious(last.current);
    last.current = pathname;
  }, [pathname]);

  if (pathname === "/") return null;
  const segments = pathname.split("/").filter(Boolean);
  const back = backTo(pathname, previous === pathname ? null : previous);

  return (
    <div className="container site-crumbs">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link href="/" aria-label="Home">~</Link>
        {segments.map((segment, index) => {
          const current = index === segments.length - 1;
          const href = "/" + segments.slice(0, index + 1).join("/");
          return (
            <span className="crumbs__item" key={href}>
              <span className="crumbs__sep" aria-hidden="true">/</span>
              {current ? <span aria-current="page">{segment}</span> : <Link href={href}>{segment}</Link>}
            </span>
          );
        })}
      </nav>
      <Link href={back} className="back-link"><Icon name="arrowLeft" size={16} /> {LISTS[back] ?? "Collection"}</Link>
    </div>
  );
}
