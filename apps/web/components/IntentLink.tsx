"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/** Fetch the full dynamic route only when the reader points at the link. `prefetch` is
 *  what to do before that (nothing by default). */
export function IntentLink({ prefetch = false, ...rest }: Omit<ComponentProps<typeof Link>, "onMouseEnter" | "onFocus" | "onTouchStart">) {
  const [intent, setIntent] = useState(false);
  const onIntent = () => setIntent(true);
  return <Link {...rest} prefetch={intent || prefetch} onMouseEnter={onIntent} onFocus={onIntent} onTouchStart={onIntent} />;
}
