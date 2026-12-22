"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

/** Fetch the full dynamic route only when the reader points at a specific post. */
export function ArticleLink({ href, className, children }: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  const [intent, setIntent] = useState(false);
  return (
    <Link
      href={href}
      className={className}
      prefetch={intent}
      onMouseEnter={() => setIntent(true)}
      onFocus={() => setIntent(true)}
    >
      {children}
    </Link>
  );
}
