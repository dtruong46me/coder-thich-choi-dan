"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteBreadcrumb() {
  const pathname = usePathname();
  if (pathname === "/") return null;
  const segments = pathname.split("/").filter(Boolean);

  return (
    <nav aria-label="Breadcrumb" className="container site-crumbs crumbs">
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
  );
}
