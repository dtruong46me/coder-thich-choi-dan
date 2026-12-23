"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Loads the Japanese serif font once a page shows Japanese text, or right away with `always`. */
export function JapaneseFont({ always = false }: { always?: boolean }) {
  const pathname = usePathname();
  useEffect(() => {
    if (!always && !JAPANESE.test(document.body.textContent ?? "")) return;
    import("@/lib/fonts-ja").then(({ japaneseClass }) => document.documentElement.classList.add(japaneseClass), () => {});
  }, [always, pathname]);
  return null;
}
