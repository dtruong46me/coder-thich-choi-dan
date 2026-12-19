"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteBreadcrumb() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  return (
    <nav aria-label="Breadcrumb" className="container site-crumbs crumbs">
      {segments.length ? <Link href="/" aria-label="Home">~</Link> : <span aria-hidden="true">~</span>}
      {segments.length ? segments.map((segment, index) => {
        const current = index === segments.length - 1;
        const href = "/" + segments.slice(0, index + 1).join("/");
        return (
          <span className="crumbs__item" key={href}>
            <span className="crumbs__sep" aria-hidden="true">/</span>
            {current ? <span aria-current="page">{segment}</span> : <Link href={href}>{segment}</Link>}
          </span>
        );
      }) : (
        <span className="crumbs__item">
          <span className="crumbs__sep" aria-hidden="true">/</span>
          <span aria-current="page">home</span>
        </span>
      )}
    </nav>
  );
}
