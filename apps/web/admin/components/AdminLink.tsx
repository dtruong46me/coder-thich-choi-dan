"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { isPrefetched, refreshBeforeLeaving } from "@/admin/lib/freshness";

/** Link between admin pages: lists open from a prefetch, slow pages show a progress bar. */
export function AdminLink({ href, children, ...rest }: Omit<ComponentProps<typeof Link>, "href" | "prefetch" | "onNavigate"> & { href: string }) {
  const router = useRouter();
  return (
    <Link href={href} prefetch={isPrefetched(href) ? true : null} onNavigate={() => refreshBeforeLeaving(router)} {...rest}>
      {children}
      <PendingBar />
    </Link>
  );
}

function PendingBar() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-pending" aria-hidden="true" /> : null;
}
