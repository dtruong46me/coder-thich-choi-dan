"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Loads the Japanese fonts (sans and serif) once a page shows Japanese text, or right away with `always`. */
export function JapaneseFonts({ always = false }: { always?: boolean }) {
  const pathname = usePathname();
  useEffect(() => {
    if (!always && !JAPANESE.test(document.body.textContent ?? "")) return;
    import("@/lib/fonts-ja").then(({ japaneseClasses }) => document.documentElement.classList.add(...japaneseClasses), () => {});
  }, [always, pathname]);
  return null;
}
